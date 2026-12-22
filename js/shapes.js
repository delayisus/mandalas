// Shapes that repeat around a ring. Each one is a half outline: points are [width, height],
// height 0 = the side facing the centre, 1 = the outer tip. The other half is mirrored.
(function (M) {
  const { polar, transform, circle } = M.geo;

  const SHAPES = {
    petalo: { name: 'Pétalo', from: [0, 0], segs: [[[.3, .2], [1, .38], [1, .66]], [[1, .88], [.55, 1], [0, 1]]] },
    loto: { name: 'Loto', from: [0, 0], segs: [[[.35, .12], [1, .28], [1, .52]], [[1, .76], [.22, .8], [0, 1]]] },
    hoja: { name: 'Hoja', from: [0, 0], segs: [[[.75, .25], [1.5, .62], [0, 1]]] },
    gota: { name: 'Gota', from: [0, 0], segs: [[[.6, 0], [1, .12], [1, .33]], [[1, .58], [.3, .72], [0, 1]]] },
    corazon: { name: 'Corazón', from: [0, 0], segs: [[[.35, .22], [1, .45], [1, .74]], [[1, 1.06], [.2, 1.1], [0, .8]]] },
    arco: { name: 'Arco', from: [1, 0], segs: [[[1, .58], [.6, 1], [0, 1]]] },
    triangulo: { name: 'Triángulo', from: [1, 0], segs: [[[0, 1]]] },
    rombo: { name: 'Rombo', from: [0, 0], segs: [[[1, .5]], [[0, 1]]] },
    circulo: { name: 'Círculo', round: true },
    punto: { name: 'Punto', round: true, solid: true }
  };

  function bez(p, c1, c2, q, t) {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * p[0] + b * c1[0] + c * c2[0] + d * q[0], a * p[1] + b * c1[1] + c * c2[1] + d * q[1]];
  }
  for (const s of Object.values(SHAPES)) {
    if (s.round) continue;
    s.samples = [s.from];
    let p = s.from;
    for (const g of s.segs) {
      const q = g[g.length - 1];
      for (let i = 1; i <= 16; i++) s.samples.push(g.length === 3 ? bez(p, ...g, i / 16) : [p[0] + (q[0] - p[0]) * i / 16, p[1] + (q[1] - p[1]) * i / 16]);
      p = q;
    }
  }

  // Widest half-width that keeps neighbours from overlapping.
  function fitWidth(s, r0, len, count) {
    const slope = Math.tan(Math.PI / count);
    let w = len * 0.5;
    for (const [v, t] of s.samples) {
      if (v > 0.01 && t >= (s.from[0] ? 0 : 0.12)) w = Math.min(w, (r0 + t * len) * slope / v);
    }
    return w;
  }

  function outline(s, r0, len, w) {
    const pt = ([v, t], side) => [side * v * w, -(r0 + t * len)];
    const out = [['M', ...pt(s.from, 1)]];
    for (const g of s.segs) out.push([g.length === 3 ? 'C' : 'L', ...g.flatMap(p => pt(p, 1))]);
    for (let i = s.segs.length - 1; i >= 0; i--) {
      const g = s.segs[i], end = i ? s.segs[i - 1][s.segs[i - 1].length - 1] : s.from;
      if (g.length === 3) out.push(['C', ...pt(g[1], -1), ...pt(g[0], -1), ...pt(end, -1)]);
      else out.push(['L', ...pt(end, -1)]);
    }
    out.push(['Z']);
    return out;
  }

  // One copy pointing up, plus its optional inner border.
  function single(el, count) {
    const s = SHAPES[el.s], len = el.r1 - el.r0;
    if (s.round) {
      const mid = (el.r0 + el.r1) / 2;
      const r = Math.min(len / 2, mid * Math.sin(Math.PI / count)) * (s.solid ? 1 : el.wf);
      const paths = [circle(0, -mid, r)];
      if (el.echo && !s.solid) paths.push(circle(0, -mid, r * 0.6));
      return paths;
    }
    const w = fitWidth(s, el.r0, len, count) * el.wf;
    const paths = [outline(s, el.r0, len, w)];
    if (el.echo) {
      const low = s.from[0] ? 0.16 : 0.22;
      paths.push(outline(s, el.r0 + len * low, len * (0.84 - low), w * 0.6));
    }
    return paths;
  }

  function shapePaths(el, n) {
    const count = Math.max(3, Math.round(n * el.mult));
    const parts = single(el, count).map(() => []);
    const one = single(el, count);
    for (let k = 0; k < count; k++) {
      const th = (k + el.a) * M.geo.TAU / count;
      one.forEach((cmds, i) => parts[i].push(...transform(cmds, th)));
    }
    const fill = SHAPES[el.s].solid ? 'black' : 'white';
    return parts.map(cmds => ({ cmds, fill, w: el.w }));
  }

  M.shapes = { SHAPES, shapePaths, single };
})(window.Mandala);
