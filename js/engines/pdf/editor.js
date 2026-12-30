// Cliente del worker editor (editor-worker.js). Un worker por herramienta abierta, con los documentos de la sesión.
// Si se cancela, el worker se termina (libera toda su memoria) y el siguiente uso lo recrea y reabre los
// documentos desde sus bytes originales, sin volver a preguntar permiso ni contraseña.
import { createWorker, abortError } from '../../core/workers.js';

const URL_WORKER = new URL('./editor-worker.js', import.meta.url).href;

export function crearEditor() {
  let w = null, seq = 0;
  const pendientes = new Map();
  const abiertos = new Map(); // doc → { blob, password, permiso } para reabrir tras cancelar
  let reabrir = false;

  const iniciar = () => {
    w = createWorker(URL_WORKER, { name: 'editor-pdf' });
    w.onmessage = ({ data }) => {
      const p = pendientes.get(data.id); if (!p) return;
      if (data.progreso) { p.alProgreso?.(data.progreso); return; }
      pendientes.delete(data.id); p.limpiar();
      if (data.ok) p.ok(data.r); else p.ko(Object.assign(new Error(data.error.message), { code: data.error.code }));
    };
    w.onerror = (e) => { const err = new Error(e.message || 'El editor se detuvo por un error.'); for (const p of pendientes.values()) { p.limpiar(); p.ko(err); } pendientes.clear(); w?.terminate(); w = null; reabrir = true; };
  };
  const terminar = () => { w?.terminate(); w = null; for (const p of pendientes.values()) { p.limpiar(); p.ko(abortError()); } pendientes.clear(); };

  function pedir(op, datos = {}, { transfer = [], signal, alProgreso } = {}) {
    if (signal?.aborted) return Promise.reject(abortError());
    if (!w) iniciar();
    return new Promise((ok, ko) => {
      const id = ++seq;
      const onAbort = () => { terminar(); reabrir = true; };
      signal?.addEventListener('abort', onAbort, { once: true });
      pendientes.set(id, { ok, ko, alProgreso, limpiar: () => signal?.removeEventListener('abort', onAbort) });
      w.postMessage({ id, op, ...datos }, transfer);
    });
  }

  async function asegurarAbiertos(signal) {
    if (!reabrir) return;
    reabrir = false;
    for (const [doc, a] of abiertos) {
      const b = await a.blob.arrayBuffer();
      const r = await pedir('abrir', { doc, bytes: b, password: a.password, permiso: a.permiso }, { transfer: [b], signal });
      if (r.estado !== 'ok') throw new Error('No se pudo volver a abrir un PDF.');
    }
  }

  return {
    /** Abre un PDF. Devuelve la respuesta del worker; si es { necesita }, se vuelve a llamar con password o permiso. */
    async abrir(doc, blob, { password, permiso, signal } = {}) {
      await asegurarAbiertos(signal);
      const b = await blob.arrayBuffer();
      const r = await pedir('abrir', { doc, bytes: b, password, permiso }, { transfer: [b], signal });
      if (r.estado === 'ok') abiertos.set(doc, { blob, password, permiso });
      return r;
    },
    /** Arma un PDF con las páginas dadas. Devuelve { datos: Uint8Array, paginas }. */
    async armar(paginas, { titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const r = await pedir('armar', { paginas, titulo }, { signal, alProgreso });
      return { datos: new Uint8Array(r.datos), paginas: r.paginas };
    },
    /** Divide un PDF abierto en las partes dadas ([[índice…]…]). Devuelve [{ datos: Uint8Array, paginas, indices }]. */
    async partes(doc, partes, { titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const r = await pedir('partes', { doc, partes, titulo }, { signal, alProgreso });
      return r.salidas.map((s) => ({ ...s, datos: new Uint8Array(s.datos) }));
    },
    /** Divide en partes de como máximo `max` bytes (una página que no cabe sale sola con `excede`). */
    async porTamano(doc, max, { titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const r = await pedir('porTamano', { doc, max, titulo }, { signal, alProgreso });
      return r.salidas.map((s) => ({ ...s, datos: new Uint8Array(s.datos) }));
    },
    /**
     * Números de página y/o marca de agua sobre una copia (engines/pdf/estampar.js). `imagen`: Blob PNG/JPG o null.
     * Con `indices` solo esas páginas (vista previa; los números siguen siendo los del documento entero).
     */
    async estampar(doc, { numeros, marca, imagen, indices, titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const img = imagen ? { bytes: await imagen.arrayBuffer(), tipo: imagen.type } : undefined;
      const r = await pedir('estampar', { doc, numeros, marca, imagen: img, indices, titulo }, { signal, alProgreso, transfer: img ? [img.bytes] : [] });
      return { ...r, datos: new Uint8Array(r.datos) };
    },
    /** Firma (Blob PNG/JPG) en las colocaciones dadas: [{ indice, x, y, w }] en fracciones de la página tal como se ve. */
    async firmar(doc, { colocaciones, imagen, titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const img = { bytes: await imagen.arrayBuffer(), tipo: imagen.type };
      const r = await pedir('firmar', { doc, colocaciones, imagen: img, titulo }, { signal, alProgreso, transfer: [img.bytes] });
      return { ...r, datos: new Uint8Array(r.datos) };
    },
    /** Campos del formulario del PDF abierto: { xfa, campos: [{ nombre, etiqueta, tipo, valor, opciones?, … }] }. */
    async campos(doc, { signal } = {}) { await asegurarAbiertos(signal); return pedir('campos', { doc }, { signal }); },
    /** Rellena (y aplana si se pide) una copia. valores: { nombre: valor }. → { datos: Uint8Array, paginas, cambiados } */
    async rellenar(doc, { valores, aplanar, titulo, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const r = await pedir('rellenar', { doc, valores, aplanar, titulo }, { signal, alProgreso });
      return { ...r, datos: new Uint8Array(r.datos) };
    },
    /** Metadatos del PDF abierto: { campos, otros, extra, xmp, piece }. */
    async metadatos(doc, { signal } = {}) { await asegurarAbiertos(signal); return pedir('metadatos', { doc }, { signal }); },
    /** Copia con metadatos nuevos. campos: { Title, Author, Subject, Keywords }. → { datos: Uint8Array, paginas, quitado, despues } */
    async guardarMetadatos(doc, { campos, limpiar, signal, alProgreso } = {}) {
      await asegurarAbiertos(signal);
      const r = await pedir('guardarMetadatos', { doc, campos, limpiar }, { signal, alProgreso });
      return { ...r, datos: new Uint8Array(r.datos) };
    },
    async cerrar(doc) { abiertos.delete(doc); if (w && !reabrir) await pedir('cerrar', { doc }).catch(() => {}); },
    terminar() { terminar(); abiertos.clear(); reabrir = false; },
    get vivo() { return !!w; },
  };
}
