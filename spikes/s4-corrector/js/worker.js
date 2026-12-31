// Spike S4: carga nspell + diccionario dentro de un worker y mide (CSP de la app).
import nspell from './nspell.mjs';
self.onmessage = async ({ data }) => {
  try {
    const t0 = performance.now();
    const [aff, dic] = await Promise.all(['aff', 'dic'].map((x) => fetch(`../dic/${data.dic}.${x}`).then((r) => r.text())));
    const t1 = performance.now();
    const sp = nspell({ aff, dic });
    const t2 = performance.now();
    const res = { descarga: Math.round(t1 - t0), carga: Math.round(t2 - t1), heapMB: self.performance?.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
    const palabras = data.texto.match(/[\p{L}]+/gu) || [];
    let t = performance.now(); const malas = [...new Set(palabras.filter((w) => !sp.correct(w)))]; res.revisar = { palabras: palabras.length, ms: Math.round(performance.now() - t), malas: malas.length };
    t = performance.now(); res.sugerencias = Object.fromEntries(data.probar.map((w) => [w, sp.correct(w) ? '✓' : sp.suggest(w).slice(0, 4)])); res.msSugerir = Math.round(performance.now() - t);
    self.postMessage({ ok: true, res });
  } catch (e) { self.postMessage({ ok: false, error: String(e?.message || e) }); }
};
