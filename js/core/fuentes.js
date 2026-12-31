// Biblioteca de fuentes en IndexedDB (almacén «fuentes», CONTEXT §9.6). Nada sale del teléfono; va en la copia completa.
import { abrirDB, prom, fin } from './db.js';
import { normalizarFuente, clavesDuplicado } from './fuentes-modelo.js';

export const MAX_FUENTES = 5000;
const nuevoId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function listarFuentes() {
  const db = await abrirDB();
  const todas = await prom(db.transaction('fuentes').objectStore('fuentes').getAll());
  return todas.sort((a, b) => b.modificado.localeCompare(a.modificado));
}

export async function obtenerFuente(id) { const db = await abrirDB(); return prom(db.transaction('fuentes').objectStore('fuentes').get(id)); }

/** Guarda (crea o actualiza) una fuente. Devuelve la fuente normalizada o lanza si no tiene título ni autor. */
export async function guardarFuente(f) {
  const previa = f.id ? await obtenerFuente(f.id) : null;
  const n = normalizarFuente({ ...f, creado: previa?.creado || f.creado, modificado: new Date().toISOString() }, { nuevoId });
  if (!n) throw Object.assign(new Error('La fuente necesita al menos un título o un autor.'), { code: 'FUENTE_VACIA' });
  if (!previa && (await contarFuentes()) >= MAX_FUENTES) throw Object.assign(new Error(`La biblioteca llegó a ${MAX_FUENTES} fuentes.`), { code: 'LIMITE' });
  const db = await abrirDB(); const tx = db.transaction('fuentes', 'readwrite');
  tx.objectStore('fuentes').put(n); await fin(tx);
  return n;
}

export async function borrarFuente(id) { const db = await abrirDB(); const tx = db.transaction('fuentes', 'readwrite'); tx.objectStore('fuentes').delete(id); await fin(tx); }
export async function contarFuentes() { const db = await abrirDB(); return prom(db.transaction('fuentes').objectStore('fuentes').count()); }

/**
 * Añade muchas fuentes (importación o copia completa). Las repetidas (mismo id, o mismo DOI / ISBN / título y año)
 * no se duplican: con `mismoId` se queda la más reciente. Devuelve { nuevas, repetidas, invalidas }.
 */
export async function importarFuentes(lista, { conservarIds = false } = {}) {
  const actuales = await listarFuentes();
  const porId = new Map(actuales.map((f) => [f.id, f]));
  const claves = new Set(actuales.flatMap((f) => clavesDuplicado(f.csl)));
  let nuevas = 0, repetidas = 0, invalidas = 0;
  const db = await abrirDB(); const tx = db.transaction('fuentes', 'readwrite'); const st = tx.objectStore('fuentes');
  for (const bruta of lista) {
    const n = normalizarFuente(conservarIds ? bruta : { ...bruta, id: undefined, csl: bruta?.csl ? { ...bruta.csl, id: undefined } : bruta }, { nuevoId });
    if (!n) { invalidas++; continue; }
    const previa = porId.get(n.id);
    if (previa) { if (n.modificado > previa.modificado) st.put(n); repetidas++; continue; }
    const ks = clavesDuplicado(n.csl);
    if (ks.some((k) => claves.has(k))) { repetidas++; continue; }
    if (porId.size >= MAX_FUENTES) { invalidas++; continue; }
    for (const k of ks) claves.add(k); porId.set(n.id, n); st.put(n); nuevas++;
  }
  await fin(tx);
  return { nuevas, repetidas, invalidas };
}
