// Buttons, sliders, dialogs and shortcuts.
(function (M) {
  const $ = id => document.getElementById(id);
  const { uid, empty, sanitize, History } = M.model;
  const { SHAPES, single } = M.shapes;
  const { storage, output } = M;

  // ---- state ----
  const draft = storage.loadDraft();
  const restored = draft && sanitize(draft.doc);
  const settings = { kind: 'pen', shape: 'petalo', w: 0.7, mult: 1, wf: 1, echo: false, behind: false };
  const history = new History(restored || empty(), changed);
  let savedDoc = restored && draft.saved ? restored : null;
  let draftWarned = false;

  const canvas = new M.Canvas($('lienzo'), {
    history,
    tool: () => settings,
    onAdd: (el, behind) => {
      const { items } = history.doc;
      history.commit({ ...history.doc, items: behind ? [el, ...items] : [...items, el] });
    },
    onErase: id => history.commit({ ...history.doc, items: history.doc.items.filter(e => e.id !== id) })
  });

  function changed() {
    const { doc } = history;
    canvas.render();
    $('deshacer').disabled = !history.past.length;
    $('rehacer').disabled = !history.future.length;
    $('sectores').value = doc.n;
    $('sectoresValor').textContent = doc.n;
    $('espejo').checked = doc.mirror;
    if (document.activeElement !== $('nombre')) $('nombre').value = doc.name;
    $('pista').hidden = doc.items.length > 0;
    $('estado').textContent = doc === savedDoc ? 'Guardado' : doc.items.length ? 'Sin guardar' : '';
    if (!storage.saveDraft(doc, doc === savedDoc) && !draftWarned) {
      draftWarned = true;
      toast('Este navegador no deja guardar aquí. Usa «Guardar en un archivo» dentro de Mis mandalas.');
    }
  }

  let toastTimer;
  function toast(text) {
    $('aviso').textContent = text;
    $('aviso').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('aviso').classList.remove('visible'), 4500);
  }

  // ---- tools ----
  for (const [key, s] of Object.entries(SHAPES)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tool = 'shape';
    b.dataset.shape = key;
    const small = key === 'punto';
    const el = { s: key, r0: small ? 21 : 14, r1: small ? 27 : 34, wf: 1, echo: false };
    const d = M.geo.toD(single(el, 5)[0]);
    b.innerHTML = `<svg viewBox="-12 -36 24 24" aria-hidden="true"><path d="${d}"${s.solid ? ' class="lleno"' : ''}/></svg><span>${s.name}</span>`;
    $('formas').append(b);
  }
  const toolButtons = [...document.querySelectorAll('[data-tool]')];
  const HINTS = {
    pen: 'Dibuja sobre el papel. Si acabas cerca de donde empezaste, la forma se cierra sola.',
    line: 'Arrastra de un punto a otro.',
    ring: 'Pulsa a la distancia del centro que quieras.',
    disc: 'Un círculo blanco en el centro que tapa lo que tenga debajo.',
    shape: 'Pulsa para colocar una vuelta entera, o arrastra de dentro hacia fuera para darle tamaño.',
    erase: 'Pulsa en una pieza y se quita con todas sus copias.'
  };
  function selectTool(kind, shape) {
    settings.kind = kind;
    if (shape) settings.shape = shape;
    for (const b of toolButtons) b.setAttribute('aria-pressed', b.dataset.tool === kind && (kind !== 'shape' || b.dataset.shape === settings.shape));
    $('opcionesForma').hidden = kind !== 'shape' || settings.shape === 'punto';
    $('opcionesVuelta').hidden = kind !== 'shape';
    $('opcionesLinea').hidden = kind === 'erase';
    $('ayuda').textContent = HINTS[kind];
    $('lienzo').dataset.tool = kind;
    canvas.cancel();
  }
  for (const b of toolButtons) b.addEventListener('click', () => selectTool(b.dataset.tool, b.dataset.shape));

  // ---- options ----
  $('sectores').addEventListener('input', () => {
    const n = +$('sectores').value;
    $('sectoresValor').textContent = n;
    canvas.render({ ...history.doc, n });
  });
  $('sectores').addEventListener('change', () => {
    const n = +$('sectores').value;
    if (n !== history.doc.n) history.commit({ ...history.doc, n });
  });
  $('espejo').addEventListener('change', () => history.commit({ ...history.doc, mirror: $('espejo').checked }));
  const showWidth = () => {
    settings.w = +$('grosor').value;
    $('grosorValor').textContent = settings.w.toFixed(1).replace('.', ',') + ' mm';
  };
  $('grosor').addEventListener('input', showWidth);
  $('grosorTodo').addEventListener('click', () => {
    if (!history.doc.items.length) return;
    history.commit({ ...history.doc, items: history.doc.items.map(e => ({ ...e, w: settings.w })) });
  });
  $('anchura').addEventListener('input', () => { settings.wf = +$('anchura').value / 100; });
  $('doble').addEventListener('change', () => { settings.echo = $('doble').checked; });
  for (const r of document.getElementsByName('vuelta')) r.addEventListener('change', () => { settings.mult = +r.value; });
  for (const r of document.getElementsByName('capa')) r.addEventListener('change', () => { settings.behind = r.value === 'detras'; });
  $('guias').addEventListener('change', () => $('lienzo').classList.toggle('sin-guias', !$('guias').checked));

  // ---- main actions ----
  $('deshacer').addEventListener('click', () => history.undo());
  $('rehacer').addEventListener('click', () => history.redo());
  $('azar').addEventListener('click', () => {
    const had = history.doc.items.length && history.doc !== savedDoc;
    history.commit(M.randomDoc(settings.w));
    if (had) toast('Tu dibujo anterior vuelve con «Deshacer».');
  });
  $('nuevo').addEventListener('click', () => {
    if (!history.doc.items.length && !history.doc.id) return;
    history.commit({ ...empty(), n: history.doc.n, mirror: history.doc.mirror });
    toast('Hoja en blanco. Si era sin querer, pulsa «Deshacer».');
  });
  $('nombre').addEventListener('change', () => history.patch({ name: $('nombre').value.trim() }));
  $('nombre').addEventListener('keydown', e => { if (e.key === 'Enter') $('nombre').blur(); });

  function save() {
    if (!history.doc.items.length) { toast('Todavía no hay nada que guardar.'); return; }
    const name = $('nombre').value.trim() || 'Mandala del ' + new Date().toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const doc = { ...history.doc, id: history.doc.id || uid(), name };
    if (!storage.save(doc)) { toast('No se ha podido guardar en este navegador. Usa «Guardar en un archivo» dentro de Mis mandalas.'); return; }
    // Asks the browser not to clean up saved mandalas on its own.
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    savedDoc = doc;
    $('nombre').value = name;
    history.patch(doc);
    savedDoc = history.doc;
    changed();
    toast(`Guardado como «${name}».`);
  }
  $('guardar').addEventListener('click', save);

  // ---- gallery ----
  function openDoc(doc, isSaved) {
    if (isSaved) savedDoc = doc;
    history.commit(doc);
    $('galeria').close();
  }
  function fillGallery() {
    const entries = storage.list();
    $('galeriaVacia').hidden = entries.length > 0;
    $('galeriaLista').replaceChildren(...entries.flatMap(entry => {
      const doc = sanitize(entry.doc);
      if (!doc) return [];
      const li = document.createElement('li'), open = document.createElement('button'), del = document.createElement('button');
      const img = document.createElement('img'), name = document.createElement('strong'), when = document.createElement('small');
      img.src = output.asUrl(output.thumbSvg(doc));
      img.alt = '';
      name.textContent = doc.name;
      when.textContent = new Date(entry.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
      open.className = 'abrir';
      open.append(img, name, when);
      open.addEventListener('click', () => openDoc(doc, true));
      del.className = 'texto';
      del.textContent = 'Eliminar';
      del.addEventListener('click', () => {
        // Second click confirms.
        if (del.dataset.sure) {
          storage.remove(doc.id);
          if (history.doc.id === doc.id) { savedDoc = null; history.patch({ id: null }); }
          fillGallery();
        } else { del.dataset.sure = '1'; del.textContent = '¿Seguro? Eliminar'; }
      });
      li.append(open, del);
      return [li];
    }));
  }
  $('misMandalas').addEventListener('click', () => { fillGallery(); $('galeria').showModal(); });

  const fileName = ext => (history.doc.name || 'Mandala').replace(/[\\/:*?"<>|.]+/g, '-') + '.' + ext;
  $('archivoGuardar').addEventListener('click', () => {
    if (!history.doc.items.length) { toast('Todavía no hay nada que guardar.'); return; }
    output.deliver(new Blob([JSON.stringify(history.doc)], { type: 'application/json' }), fileName('mandala'));
  });
  $('archivoAbrir').addEventListener('click', () => $('archivo').click());
  $('archivo').addEventListener('change', async () => {
    const file = $('archivo').files[0];
    $('archivo').value = '';
    if (!file) return;
    let doc = null;
    try { doc = sanitize(JSON.parse(await file.text())); } catch { /* handled below */ }
    if (doc) openDoc({ ...doc, id: null }, false);
    else { $('galeria').close(); toast('Ese archivo no es un mandala de este programa.'); }
  });

  // ---- print and export ----
  $('imprimir').addEventListener('click', () => {
    if (!history.doc.items.length) { toast('Dibuja algo primero, o pulsa «Al azar».'); return; }
    $('hoja').src = output.asUrl(output.a4Svg(history.doc));
    $('salida').showModal();
  });
  const preparePrint = () => { $('paraImprimir').innerHTML = output.a4Svg(history.doc); };
  addEventListener('beforeprint', preparePrint);
  $('sacarPapel').addEventListener('click', () => { $('salida').close(); preparePrint(); print(); });
  for (const kind of ['pdf', 'png', 'svg']) {
    $('sacar-' + kind).addEventListener('click', async () => {
      try {
        const result = await output.deliver(await output[kind](history.doc), fileName(kind));
        $('salida').close();
        if (result === 'saved') toast('Listo. Lo tienes en tu carpeta de Descargas.');
      } catch { $('salida').close(); toast('No se ha podido crear el archivo. Prueba con otro formato.'); }
    });
  }
  for (const b of document.querySelectorAll('[data-cerrar]')) b.addEventListener('click', () => b.closest('dialog').close());

  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); save(); return; }
    if (e.target === $('nombre')) return;
    if (k === 'z') { e.preventDefault(); e.shiftKey ? history.redo() : history.undo(); }
    if (k === 'y') { e.preventDefault(); history.redo(); }
  });

  // Phones do not know the .mandala type and would grey those files out.
  if (matchMedia('(pointer: coarse)').matches) $('archivo').removeAttribute('accept');
  // Only when published: gives the home-screen icon. Browsers reject it on a local file.
  if (location.protocol.startsWith('http')) {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = 'manifest.webmanifest';
    document.head.append(link);
  }

  document.querySelector('form').reset(); // browsers may keep old slider positions after a reload
  showWidth();
  selectTool('pen');
  changed();
})(window.Mandala);
