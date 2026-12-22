// Saved mandalas live in this browser (localStorage). Files are the portable backup.
(function (M) {
  const LIST = 'mandalas.guardados', DRAFT = 'mandalas.borrador';
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  };
  const list = () => {
    const v = read(LIST, []);
    return Array.isArray(v) ? v.filter(e => e && typeof e.id === 'string' && e.doc) : [];
  };

  M.storage = {
    list,
    save: doc => write(LIST, [{ id: doc.id, at: Date.now(), doc }, ...list().filter(e => e.id !== doc.id)]),
    remove: id => write(LIST, list().filter(e => e.id !== id)),
    saveDraft: (doc, saved) => write(DRAFT, { doc, saved }),
    loadDraft: () => read(DRAFT, null)
  };
})(window.Mandala);
