// Cliente del worker de ecuaciones, en la página. Un worker mientras la herramienta está abierta; recuerda los últimos
// resultados (la vista previa repite mucho las mismas fórmulas).
import { createWorker } from '../../core/workers.js';

export function crearClienteEcuaciones() {
  let w = null, n = 0; const pendientes = new Map(); const cache = new Map();
  const arrancar = () => {
    w = createWorker(new URL('./ecuaciones-worker.js', import.meta.url).href, { name: 'ecuaciones' });
    w.onmessage = (e) => { const p = pendientes.get(e.data.n); if (!p) return; pendientes.delete(e.data.n); if (e.data.ok) p.ok(e.data.datos); else p.mal(new Error(e.data.error)); };
    w.onerror = (e) => { for (const p of pendientes.values()) p.mal(new Error(e.message || 'El motor de ecuaciones falló.')); pendientes.clear(); w.terminate(); w = null; };
  };
  return {
    async renderizar(latex, op = {}) {
      const clave = JSON.stringify([latex, op]);
      if (cache.has(clave)) return cache.get(clave);
      if (!w) arrancar();
      const r = await new Promise((ok, mal) => { pendientes.set(++n, { ok, mal }); w.postMessage({ n, latex, op }); });
      cache.set(clave, r); if (cache.size > 60) cache.delete(cache.keys().next().value);
      return r;
    },
    cerrar() { w?.terminate(); w = null; for (const p of pendientes.values()) p.mal(Object.assign(new Error('cerrado'), { name: 'AbortError' })); pendientes.clear(); },
  };
}
