// The mandala document, how each piece turns into lines, and undo/redo.
// Pieces: stroke {pts,closed,w} · ring {r,fill,w} · shape {s,r0,r1,wf,mult,a,echo,w}
(function (M) {
  const G = M.geo;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const empty = () => ({ id: null, name: '', n: 8, mirror: true, items: [] });

  // -> [{cmds, fill:'none'|'white'|'black', w}] in paint order. Screen and every export use this.
  function piecePaths(el, doc) {
    if (el.t === 'shape') return M.shapes.shapePaths(el, doc.n);
    if (el.t === 'ring') return [{ cmds: G.circle(0, 0, el.r), fill: el.fill ? 'white' : 'none', w: el.w }];
    const base = G.curve(G.fromSectors(el.pts, doc.n), el.closed), cmds = [];
    for (let k = 0; k < doc.n; k++) {
      cmds.push(...G.transform(base, k * G.TAU / doc.n, false));
      if (doc.mirror) cmds.push(...G.transform(base, k * G.TAU / doc.n, true));
    }
    return [{ cmds, fill: 'none', w: el.w }];
  }

  // Checks a document that comes from a file, so a damaged one cannot break the app.
  function sanitize(d) {
    const ok = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
    if (!d || !Array.isArray(d.items) || !Number.isInteger(d.n) || !ok(d.n, 3, 24)) return null;
    const items = [];
    for (const e of d.items) {
      if (!e || !ok(e.w, 0.05, 5)) continue;
      const base = { id: uid(), t: e.t, w: e.w };
      if (e.t === 'ring' && ok(e.r, 0.5, G.R)) items.push({ ...base, r: e.r, fill: !!e.fill });
      else if (e.t === 'shape' && Object.hasOwn(M.shapes.SHAPES, e.s) && ok(e.r0, 0, G.R) && ok(e.r1, e.r0 + 0.1, G.R + 1) && ok(e.wf, 0.1, 1) && ok(e.mult, 0.5, 8) && ok(e.a, 0, 1))
        items.push({ ...base, s: e.s, r0: e.r0, r1: e.r1, wf: e.wf, mult: e.mult, a: e.a, echo: !!e.echo });
      else if (e.t === 'stroke' && Array.isArray(e.pts) && e.pts.length > 1 && e.pts.every(p => Array.isArray(p) && ok(p[0], 0, G.R + 1) && ok(p[1], -1e4, 1e4)))
        items.push({ ...base, pts: e.pts.map(p => [p[0], p[1]]), closed: !!e.closed });
    }
    return { id: typeof d.id === 'string' ? d.id : null, name: String(d.name || '').slice(0, 60), n: d.n, mirror: !!d.mirror, items };
  }

  // Documents are never modified in place: every change is a new object, so undo just steps back.
  class History {
    constructor(doc, onChange) { this.doc = doc; this.past = []; this.future = []; this.onChange = onChange; }
    commit(doc) {
      this.past.push(this.doc);
      if (this.past.length > 300) this.past.shift();
      this.future = [];
      this.doc = doc;
      this.onChange();
    }
    // Updates name/id without adding an undo step.
    patch(fields) { this.doc = { ...this.doc, ...fields }; this.onChange(); }
    undo() { if (this.past.length) { this.future.push(this.doc); this.doc = this.past.pop(); this.onChange(); } }
    redo() { if (this.future.length) { this.past.push(this.doc); this.doc = this.future.pop(); this.onChange(); } }
  }

  M.model = { uid, empty, piecePaths, sanitize, History };
})(window.Mandala);
