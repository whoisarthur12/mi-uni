// Cliente del worker de citas, en la página. Trae los .csl y los locales del propio sitio (fetchLocal) y se los pasa
// al worker la primera vez; el worker guarda un motor por estilo mientras la herramienta está abierta.
import { createWorker } from '../../core/workers.js';
import { fetchLocal } from '../../core/net-guard.js';
import { estilo as estiloDe, LOCALES } from './estilos.js';

const CSL = new URL('../../vendor/csl/', import.meta.url);
const textos = new Map();
const leer = async (nombre) => {
  if (!textos.has(nombre)) textos.set(nombre, fetchLocal(new URL(nombre, CSL).href).then((r) => { if (!r.ok) throw new Error(`No se pudo cargar ${nombre} (${r.status}).`); return r.text(); }));
  try { return await textos.get(nombre); } catch (e) { textos.delete(nombre); throw e; }
};

export function crearClienteCitas() {
  let w = null, n = 0; const pendientes = new Map(); const conEstilo = new Set(); let conLocales = false;
  const arrancar = () => {
    w = createWorker(new URL('./cite-worker.js', import.meta.url).href, { name: 'citas' });
    w.onmessage = (e) => { const p = pendientes.get(e.data.n); if (!p) return; pendientes.delete(e.data.n); if (e.data.ok) p.ok(e.data); else p.mal(Object.assign(new Error(e.data.error), { code: e.data.code })); };
    w.onerror = (e) => { for (const p of pendientes.values()) p.mal(new Error(e.message || 'El motor de citas falló.')); pendientes.clear(); w.terminate(); w = null; conEstilo.clear(); conLocales = false; };
  };
  async function pedir(op, estiloId, items, extra = {}) {
    if (!w) arrancar();
    const est = estiloDe(estiloId);
    const msg = { n: ++n, op, estilo: { id: est.id, lang: est.lang }, items, ...extra };
    if (!conEstilo.has(est.id)) msg.estilo.styleXml = await leer(est.csl);
    if (!conLocales) msg.locales = Object.fromEntries(await Promise.all(LOCALES.map(async (l) => [l, await leer(`locales-${l}.xml`)])));
    const r = await new Promise((ok, mal) => { pendientes.set(msg.n, { ok, mal }); w.postMessage(msg); });
    conEstilo.add(est.id); conLocales = true;
    return r;
  }
  return {
    /** [{ id, html }] en el orden del estilo, y ms. */
    bibliografia: async (estiloId, items) => { const r = await pedir('bib', estiloId, items); return { entradas: r.datos, ms: r.ms }; },
    /** citas: [{ id, localizador?, etiqueta? }] → [{ id, parentetica, narrativa }] (HTML). */
    citas: async (estiloId, items, citas) => (await pedir('citas', estiloId, items, { citas })).datos,
    cerrar() { w?.terminate(); w = null; for (const p of pendientes.values()) p.mal(Object.assign(new Error('Cerrado.'), { name: 'AbortError' })); pendientes.clear(); },
  };
}
