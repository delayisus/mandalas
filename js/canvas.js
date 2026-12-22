// The drawing disc: shows the mandala and turns mouse, pen or finger into pieces.
(function (M) {
  const G = M.geo, NS = 'http://www.w3.org/2000/svg';

  class Canvas {
    // tool() -> current tool settings; onAdd(piece), onErase(id)
    constructor(svg, { history, tool, onAdd, onErase }) {
      Object.assign(this, { svg, history, tool, onAdd, onErase, drag: null, reach: 1, lastLen: 22, cache: new Map() });
      this.layers = {};
      for (const name of ['back', 'art', 'front', 'guides', 'marks']) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('class', 'layer-' + name);
        svg.append(g);
        this.layers[name] = g;
      }
      // Without this, phones treat a quick stroke as a swipe and swallow the next tap on a button.
      svg.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
      svg.addEventListener('pointerdown', e => this.down(e));
      svg.addEventListener('pointermove', e => this.move(e));
      svg.addEventListener('pointerup', e => this.up(e));
      svg.addEventListener('pointercancel', () => this.cancel());
      svg.addEventListener('pointerleave', () => { if (!this.drag) this.clearLive(); });
    }

    // ---- painting ----
    group(el, doc) {
      const g = document.createElementNS(NS, 'g');
      g.dataset.id = el.id;
      for (const p of M.model.piecePaths(el, doc)) {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', G.toD(p.cmds));
        path.setAttribute('fill', p.fill);
        path.setAttribute('stroke-width', p.w);
        g.append(path);
      }
      return g;
    }

    render(doc = this.history.doc) {
      const key = doc.n + (doc.mirror ? 'm' : ''), next = new Map();
      for (const el of doc.items) {
        const hit = this.cache.get(el);
        next.set(el, hit && hit.key === key ? hit : { key, g: this.group(el, doc) });
      }
      this.cache = next;
      this.layers.art.replaceChildren(...[...next.values()].map(v => v.g));
      this.renderGuides(doc);
      this.clearLive();
    }

    renderGuides(doc) {
      let d = '';
      const step = G.TAU / doc.n / (doc.mirror ? 2 : 1), offset = doc.mirror ? 0 : step / 2;
      for (let th = offset; th < G.TAU - 0.001; th += step) d += `M0 0L${G.polar(G.R, th).join(' ')}`;
      for (const r of [19, 38, 57, 76, 95]) d += G.toD(G.circle(0, 0, r));
      this.layers.guides.innerHTML = `<path d="${d}"/>`;
    }

    showLive(el) {
      this.clearLive();
      if (el) this.layers[this.tool().behind ? 'back' : 'front'].replaceChildren(this.group(el, this.history.doc));
    }
    clearLive() {
      this.layers.back.replaceChildren();
      this.layers.front.replaceChildren();
      this.layers.marks.replaceChildren();
      for (const g of this.layers.art.querySelectorAll('.doomed')) g.classList.remove('doomed');
    }
    mark(p) {
      this.layers.marks.innerHTML = p ? `<circle cx="${p[0]}" cy="${p[1]}" r="2.2"/>` : '';
    }

    // ---- pointer ----
    // Fingers are less precise than a mouse, so every "close enough" distance grows.
    setReach(e) { this.reach = e.pointerType === 'touch' ? 1.8 : 1; }

    point(e) {
      const m = this.svg.getScreenCTM();
      let x = (e.clientX - m.e) / m.a, y = (e.clientY - m.f) / m.d;
      const r = Math.hypot(x, y);
      if (r > G.R) { x *= G.R / r; y *= G.R / r; }
      return [x, y];
    }

    // Pulls a stroke end to the centre, another stroke's end, a mirror line or a ring, so zones close.
    snap(p) {
      const doc = this.history.doc, unit = G.TAU / doc.n;
      let r = Math.hypot(...p);
      const a = G.angleOf(...p) / unit;
      if (r < 2.5 * this.reach) return { p: [0, 0], hit: true };
      let best = 2.5 * this.reach, found = null;
      for (const el of doc.items) {
        if (el.t !== 'stroke' || el.closed) continue;
        for (const [er, ea] of [el.pts[0], el.pts[el.pts.length - 1]]) {
          for (const side of doc.mirror ? [1, -1] : [1]) {
            const da = a - ea * side - Math.round(a - ea * side);
            const d = Math.hypot(r - er, r * da * unit);
            if (d < best) { best = d; found = G.polar(er, (a - da) * unit); }
          }
        }
      }
      if (found) return { p: found, hit: true };
      let hit = false, th = a * unit;
      if (doc.mirror) {
        const half = unit / 2, axis = Math.round(th / half) * half;
        if (r * Math.abs(th - axis) < Math.min(2.5 * this.reach, r * half * 0.25)) { th = axis; hit = true; }
      }
      const ring = doc.items.filter(el => el.t === 'ring').sort((x, y) => Math.abs(x.r - r) - Math.abs(y.r - r))[0];
      if (ring && Math.abs(ring.r - r) < 1.8 * this.reach) { r = ring.r; hit = true; }
      return { p: G.polar(r, th), hit };
    }

    down(e) {
      if (this.drag || e.button !== 0) return;
      e.preventDefault();
      if (document.activeElement) document.activeElement.blur(); // hides the phone keyboard
      this.setReach(e);
      const tool = this.tool(), p = this.point(e);
      if (tool.kind === 'erase') {
        const el = this.pieceAt(e);
        if (el) this.onErase(el.id);
        return;
      }
      this.svg.setPointerCapture(e.pointerId);
      const start = tool.kind === 'pen' || tool.kind === 'line' ? this.snap(p).p : p;
      this.drag = { pointer: e.pointerId, start, touched: p, pts: [start] };
      if (tool.kind !== 'pen') this.showLive(this.build(p, false));
    }

    move(e) {
      const tool = this.tool(), p = this.point(e);
      if (!this.drag) {
        if (e.pointerType === 'touch') return;
        this.clearLive();
        if (tool.kind === 'erase') {
          const el = this.pieceAt(e);
          if (el) this.cache.get(el).g.classList.add('doomed');
        } else if (tool.kind === 'pen' || tool.kind === 'line') {
          const s = this.snap(p);
          if (s.hit) this.mark(s.p);
        } else this.showLive(this.build(p, false));
        return;
      }
      if (e.pointerId !== this.drag.pointer) return;
      if (tool.kind === 'pen') {
        const batch = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        for (const ev of batch.length ? batch : [e]) this.drag.pts.push(this.point(ev));
      }
      this.showLive(this.build(p, false));
      if (tool.kind === 'pen' || tool.kind === 'line') {
        const end = this.endPoint(p);
        if (end.hit) this.mark(end.p);
      }
    }

    up(e) {
      if (!this.drag || e.pointerId !== this.drag.pointer) return;
      const el = this.build(this.point(e), true);
      if (el && el.t === 'shape') this.lastLen = el.r1 - el.r0;
      this.cancel();
      if (el) this.onAdd(el, this.tool().behind);
    }
    cancel() { this.drag = null; this.clearLive(); }

    endPoint(p) {
      const { start, touched, pts } = this.drag;
      // The start may have been snapped away from where the finger really landed: either one counts.
      const gap = Math.min(G.dist(p, start), G.dist(p, touched));
      if (this.tool().kind === 'pen' && gap < 4 * this.reach && G.length(pts) > 15) return { p: start, hit: true, closes: true };
      return this.snap(p);
    }

    // Makes the piece for the current gesture (or for hovering, when there is no gesture).
    build(p, final) {
      const tool = this.tool(), doc = this.history.doc, base = { id: M.model.uid(), w: tool.w };
      if (tool.kind === 'pen' || tool.kind === 'line') {
        const end = final ? this.endPoint(p) : { p };
        const raw = tool.kind === 'line' ? [this.drag.start, end.p] : [...this.drag.pts, end.p];
        if (G.length(raw) < 1.5) return null;
        const pts = tool.kind === 'line' ? raw : G.cleanStroke(raw, end.closes);
        return { ...base, t: 'stroke', pts: G.toSectors(pts, doc.n), closed: !!end.closes };
      }
      const r = Math.hypot(...p);
      const snapR = v => Math.round(v * 2) / 2;
      if (tool.kind === 'ring' || tool.kind === 'disc') return { ...base, t: 'ring', r: Math.max(2, snapR(r)), fill: tool.kind === 'disc' };
      const from = this.drag ? this.drag.start : p, rs = Math.hypot(...from);
      let r0, r1;
      if (this.drag && Math.abs(r - rs) > 2.5 * this.reach) { r0 = Math.min(r, rs); r1 = Math.max(r, rs); }
      else {
        const len = tool.shape === 'punto' ? 2.6 : this.lastLen;
        r0 = Math.min(G.R - len, Math.max(0, rs - len / 2)); r1 = r0 + len;
      }
      if (r0 < 2.5 && tool.shape !== 'punto' && tool.shape !== 'circulo') r0 = 0;
      const count = Math.max(3, Math.round(doc.n * tool.mult)), pos = G.angleOf(...from) / G.TAU * count;
      const off = pos - Math.floor(pos);
      return { ...base, t: 'shape', s: tool.shape, r0: snapR(r0), r1: snapR(r1), wf: tool.wf, mult: tool.mult, a: off > 0.25 && off < 0.75 ? 0.5 : 0, echo: tool.echo };
    }

    pieceAt(e) {
      const off = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [7, 7], [-7, 7], [7, -7], [-7, -7]];
      for (const [dx, dy] of off) {
        const t = document.elementFromPoint(e.clientX + dx * this.reach, e.clientY + dy * this.reach);
        const g = t && t.closest('.layer-art [data-id]');
        if (g) return this.history.doc.items.find(el => el.id === g.dataset.id);
      }
      return null;
    }
  }

  M.Canvas = Canvas;
})(window.Mandala);
