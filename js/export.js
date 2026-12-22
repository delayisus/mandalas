// A4 black-and-white output: SVG, PNG (300 dpi) and PDF (real vector lines).
(function (M) {
  const { toD } = M.geo;
  const W = 210, H = 297, MM = 72 / 25.4;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const allPaths = doc => doc.items.flatMap(el => M.model.piecePaths(el, doc));

  const pathsMarkup = doc => allPaths(doc)
    .map(p => `<path d="${toD(p.cmds)}" fill="${p.fill}" stroke="black" stroke-width="${p.w}"/>`).join('\n');

  function a4Svg(doc) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">
<title>${esc(doc.name || 'Mandala')}</title>
<rect width="${W}" height="${H}" fill="white"/>
<g transform="translate(${W / 2} ${H / 2})" stroke-linecap="round" stroke-linejoin="round">
${pathsMarkup(doc)}
</g>
</svg>`;
  }
  const thumbSvg = doc => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="-98 -98 196 196"><g stroke-linecap="round" stroke-linejoin="round">${pathsMarkup(doc)}</g></svg>`;
  const asUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  function crc(bytes) {
    let c = ~0;
    for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); }
    return ~c >>> 0;
  }
  // Adds the "300 dpi" mark so the PNG prints at real A4 size.
  async function withDpi(blob) {
    const src = new Uint8Array(await blob.arrayBuffer());
    const chunk = new Uint8Array(21), v = new DataView(chunk.buffer), ppm = Math.round(300 / 0.0254);
    v.setUint32(0, 9);
    chunk.set([112, 72, 89, 115], 4); // pHYs
    v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
    v.setUint32(17, crc(chunk.subarray(4, 17)));
    return new Blob([src.subarray(0, 33), chunk, src.subarray(33)], { type: 'image/png' });
  }

  async function png(doc) {
    const canvas = document.createElement('canvas');
    canvas.width = 2480; canvas.height = 3508;
    const img = new Image();
    img.src = asUrl(a4Svg(doc).replace(`width="${W}mm" height="${H}mm"`, 'width="2480" height="3508"'));
    await img.decode();
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 2480, 3508);
    ctx.drawImage(img, 0, 0, 2480, 3508);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('PNG vacío');
    return withDpi(blob);
  }

  function pdf(doc) {
    const f = v => +v.toFixed(3), op = { M: 'm', L: 'l', C: 'c', Z: 'h' };
    let body = `1 J 1 j 0 G ${f(MM)} 0 0 ${f(-MM)} ${f(W / 2 * MM)} ${f(H / 2 * MM)} cm\n`;
    for (const p of allPaths(doc)) {
      body += `${p.w} w ${p.fill === 'white' ? '1 g' : '0 g'}\n`;
      body += p.cmds.map(c => [...c.slice(1).map(f), op[c[0]]].join(' ')).join('\n');
      body += p.fill === 'none' ? '\nS\n' : '\nB\n';
    }
    const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(W * MM)} ${f(H * MM)}]/Resources<<>>/Contents 4 0 R>>`,
      `<</Length ${body.length}>>\nstream\n${body}\nendstream`];
    let out = '%PDF-1.4\n';
    const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = out.length;
    out += `xref\n0 5\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
    out += `trailer\n<</Size 5/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([out], { type: 'application/pdf' });
  }

  const svg = doc => new Blob([a4Svg(doc)], { type: 'image/svg+xml' });

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // On phones, offers the system share sheet (save, WhatsApp, print...). Resolves to 'shared', 'saved' or 'cancelled'.
  async function deliver(blob, name) {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
      const files = [new File([blob], name, { type: blob.type })];
      if (navigator.canShare({ files })) {
        try { await navigator.share({ files }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
      }
    }
    download(blob, name);
    return 'saved';
  }

  M.output = { a4Svg, thumbSvg, asUrl, svg, png, pdf, deliver };
})(window.Mandala);
