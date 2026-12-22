// Pure geometry. Units are millimetres on the A4 sheet, origin at the mandala centre.
// Angles go clockwise from "up". A sector coordinate `a` is an angle measured in sectors,
// so changing the number of sectors re-flows existing strokes instead of breaking them.
(function (M) {
  const TAU = Math.PI * 2;
  const R = 95; // mandala radius

  const polar = (r, th) => [r * Math.sin(th), -r * Math.cos(th)];
  const angleOf = (x, y) => Math.atan2(x, -y);
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

  // Path commands: ['M',x,y] ['L',x,y] ['C',x1,y1,x2,y2,x,y] ['Z']
  function transform(cmds, th, mirror) {
    const c = Math.cos(th), s = Math.sin(th), m = mirror ? -1 : 1;
    return cmds.map(cmd => {
      const out = [cmd[0]];
      for (let i = 1; i < cmd.length; i += 2) {
        const x = cmd[i] * m, y = cmd[i + 1];
        out.push(x * c - y * s, x * s + y * c);
      }
      return out;
    });
  }

  const num = v => +v.toFixed(3);
  const toD = cmds => cmds.map(c => c[0] + c.slice(1).map(num).join(' ')).join('');

  function circle(cx, cy, r) {
    const k = r * 0.5522848;
    return [['M', cx, cy - r],
      ['C', cx + k, cy - r, cx + r, cy - k, cx + r, cy],
      ['C', cx + r, cy + k, cx + k, cy + r, cx, cy + r],
      ['C', cx - k, cy + r, cx - r, cy + k, cx - r, cy],
      ['C', cx - r, cy - k, cx - k, cy - r, cx, cy - r], ['Z']];
  }

  // Smooth curve through all points (Catmull-Rom converted to Béziers).
  function curve(pts, closed) {
    const n = pts.length;
    const at = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
    const out = [['M', ...pts[0]]];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const d = dist(p1, p2);
      // Handles are capped so uneven spacing cannot create loops.
      const handle = (a, b) => {
        const vx = b[0] - a[0], vy = b[1] - a[1], l = Math.hypot(vx, vy) || 1;
        return [vx / l * d / 3, vy / l * d / 3];
      };
      const h1 = handle(p0, p2), h2 = handle(p1, p3);
      out.push(['C', p1[0] + h1[0], p1[1] + h1[1], p2[0] - h2[0], p2[1] - h2[1], ...p2]);
    }
    if (closed) out.push(['Z']);
    return out;
  }

  function length(pts) {
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
    return l;
  }

  function resample(pts, step) {
    const out = [pts[0]];
    let need = step;
    for (let i = 1; i < pts.length; i++) {
      let p = pts[i - 1];
      const q = pts[i];
      let d = dist(p, q);
      while (d >= need) {
        p = lerp(p, q, need / d);
        out.push(p);
        d = dist(p, q);
        need = step;
      }
      need -= d;
    }
    const last = pts[pts.length - 1];
    if (out.length > 1 && dist(out[out.length - 1], last) < step * 0.5) out.pop();
    out.push(last);
    return out;
  }

  function relax(pts, times, closed) {
    const n = pts.length;
    for (let t = 0; t < times; t++) {
      pts = pts.map((p, i) => {
        if (!closed && (i === 0 || i === n - 1)) return p;
        const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
        return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
      });
    }
    return pts;
  }

  // Turns shaky pointer input into a few clean points.
  function cleanStroke(raw, closed) {
    let pts = resample(raw, 1);
    if (closed && pts.length > 3) pts = pts.slice(0, -1);
    if (pts.length < 3) return pts;
    pts = relax(pts, 6, closed);
    return pts.filter((p, i) => i % 3 === 0 || (!closed && i === pts.length - 1));
  }

  const round = (v, k) => Math.round(v * k) / k;

  function toSectors(pts, n) {
    const unit = TAU / n;
    let prev = null;
    return pts.map(([x, y]) => {
      const r = Math.hypot(x, y);
      let th = r < 0.01 ? (prev === null ? 0 : prev) : angleOf(x, y);
      if (prev !== null) th += TAU * Math.round((prev - th) / TAU);
      prev = th;
      return [round(r, 100), round(th / unit, 10000)];
    });
  }
  const fromSectors = (pts, n) => pts.map(([r, a]) => polar(r, a * TAU / n));

  Object.assign(M, { geo: { TAU, R, polar, angleOf, dist, transform, toD, circle, curve, length, cleanStroke, toSectors, fromSectors } });
})(window.Mandala = window.Mandala || {});
