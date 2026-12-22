// Random starting point: bands from the outside in. A white disc cuts each band, so zones stay closed.
(function (M) {
  const { TAU, R } = M.geo;

  function randomDoc(w) {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const chance = p => Math.random() < p;
    const n = pick([6, 8, 8, 10, 12, 12, 16]);
    const items = [];
    const add = o => items.push({ id: M.model.uid(), w, ...o });
    const thin = Math.max(0.3, w * 0.75);
    const disc = r => add({ t: 'ring', r, fill: true });
    const shape = (s, r0, r1, o) => add({ t: 'shape', s, r0: Math.max(0, r0), r1, wf: 1, mult: 1, a: 0, echo: false, ...o });
    // Repetitions per sector so each piece is about `size` mm wide at radius r.
    const multFor = (r, size) => {
      const m = TAU * r / n / size;
      return m < 0.7 && n % 2 === 0 && n >= 8 ? 0.5 : Math.max(1, Math.min(4, Math.round(m)));
    };

    const bands = {
      petals: { h: [20, 30], draw(r, h) {
        const s = pick(['petalo', 'loto', 'hoja', 'loto']), mult = multFor(r - h / 2, 24);
        shape(pick(['petalo', 'loto', 'hoja']), r - h - 5, r - 0.5, { a: 0.5, mult });
        shape(s, r - h - 5, r - h * rnd(0.1, 0.22), { mult, echo: chance(0.75) });
        if (chance(0.5)) shape('circulo', r - h * 0.62, r - h * 0.62 + 4, { mult, w: thin });
      } },
      lotus: { h: [28, 38], draw(r, h) {
        const mult = multFor(r - h / 2, 26), s = pick(['loto', 'petalo']);
        // Only the middle row has an inner border, placed so it never peeks out as tiny slivers.
        shape(s, r - h - 4, r - 0.5, { a: 0.5, mult });
        shape(s, r - h * 0.84, r - h * 0.28, { mult, echo: true });
        shape(s, r - h - 4, r - h * 0.55, { a: 0.5, mult });
      } },
      beads: { h: [7, 11], draw(r, h) {
        shape('circulo', r - h + 0.8, r - 0.8, { mult: multFor(r - h / 2, h * 1.15), echo: h > 9 && chance(0.5) });
      } },
      scallops: { h: [11, 16], draw(r, h) {
        const mult = multFor(r - h, h * 1.7);
        shape('arco', r - h, r - 1, { mult, echo: chance(0.6) });
        shape('punto', r - 4.4, r - 2.4, { mult, a: 0.5 });
      } },
      peaks: { h: [11, 17], draw(r, h) {
        const mult = multFor(r - h, h * 1.1);
        shape('triangulo', r - h, r - 1, { mult });
        shape('circulo', r - h * 0.88, r - h * 0.88 + h * 0.4, { mult, w: thin });
      } },
      leaves: { h: [15, 23], draw(r, h) {
        const mult = multFor(r - h / 2, 20);
        shape(pick(['hoja', 'corazon', 'gota']), r - h + 1, r - 1.5, { mult, wf: 0.72, echo: chance(0.6) });
        shape(pick(['rombo', 'hoja', 'circulo']), r - h * 0.78, r - h * 0.22, { mult, a: 0.5, wf: 0.42, w: thin });
      } },
      waves: { h: [13, 18], draw(r, h) {
        const mid = r - h / 2, amp = h / 2 - 1.5, turns = Math.min(3, multFor(mid, 24) || 1) >= 2 ? 2 : 1, pts = [];
        for (let i = 0; i <= 12 * turns; i++) {
          const a = i / 24 / turns * turns;
          pts.push([mid + amp * Math.cos(TAU * a * turns), a]);
        }
        add({ t: 'stroke', pts: pts.filter(p => p[1] <= 0.5001), closed: false });
        shape('circulo', r - h + 1.8, r - h * 0.42, { mult: turns, w: thin });
        shape('circulo', r - h * 0.58, r - 1.8, { mult: turns, a: 0.5, w: thin });
      } }
    };

    let r = R, last = '';
    disc(R);
    if (chance(0.6)) { r = R - 3; disc(r); }
    while (r > 30) {
      const kind = pick(Object.keys(bands).filter(k => k !== last && r - bands[k].h[0] >= 15));
      const h = Math.min(rnd(...bands[kind].h), r - 14);
      bands[kind].draw(r, h);
      r -= h;
      disc(r);
      if (r > 34 && chance(0.4)) { r -= 2.6; disc(r); }
      last = kind;
    }
    // Centre flower
    const mult = multFor(r * 0.6, r * 0.55), s = pick(['petalo', 'loto', 'hoja']);
    shape(s, 0, r - 0.6, { mult, a: 0.5 });
    shape(s, 0, r * 0.85, { mult, echo: TAU * r * 0.55 / (n * mult) > 15 });
    disc(r * rnd(0.27, 0.34));
    if (chance(0.5)) disc(r * 0.16);
    return { ...M.model.empty(), n, items };
  }

  M.randomDoc = randomDoc;
})(window.Mandala);
