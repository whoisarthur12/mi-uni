// Diagnóstico local (CONTEXT §8.8, ADR-014): registro de operaciones en IndexedDB, solo en este dispositivo.
//  - Opt-in: con el ajuste apagado no se guarda nada. Mientras aún no se sabe (arranque), hasta 50 registros
//    esperan en memoria y se guardan o se descartan cuando app.js informa el valor del ajuste.
//  - Rotación: se conservan los últimos MAX_REGISTROS.
//  - Nunca hace peticiones de red ni envía nada. «Copiar reporte» lo decide el usuario.
//  - diag() nunca lanza: un fallo del registro no puede romper una herramienta.
import { abrirDB, prom, fin } from './db.js';
import { sanear, dispositivoGenerico, MAX_REGISTROS } from './diag-modelo.js';

export { codigoDeError } from './diag-modelo.js';

const ALMACEN = 'diagnostico';
const COLA_MAX = 50;
let activo = null; // null: todavía no se sabe
let versionApp = null;
const cola = [];
const dispositivo = typeof navigator === 'undefined' ? null
  : dispositivoGenerico({ userAgent: navigator.userAgent, deviceMemory: navigator.deviceMemory, maxTouchPoints: navigator.maxTouchPoints });

export const contextoDiag = () => ({ versionApp, dispositivo });
export const diagActivo = () => activo === true;

/** app.js lo llama al cargar los ajustes y cada vez que el usuario cambia el interruptor. */
export function fijarDiag({ activo: a, version } = {}) {
  if (version != null) versionApp = version;
  if (a === undefined) return;
  activo = !!a;
  const pendientes = cola.splice(0);
  if (activo) for (const r of pendientes) guardar(r);
}

export function diag(evento, datos = {}) {
  try {
    if (activo === false) return;
    const r = sanear(evento, datos, { versionApp, dispositivo });
    if (!r) return;
    if (activo === null) { if (cola.length < COLA_MAX) cola.push(r); return; }
    guardar(r);
  } catch { /* el diagnóstico nunca rompe la app */ }
}

let escritura = Promise.resolve();
function guardar(r) {
  // En serie: la rotación cuenta lo que hay y no debe competir con otra escritura.
  escritura = escritura.then(async () => {
    const db = await abrirDB();
    const tx = db.transaction(ALMACEN, 'readwrite'); const st = tx.objectStore(ALMACEN);
    st.add(r);
    const n = await prom(st.count());
    if (n > MAX_REGISTROS) {
      let sobran = n - MAX_REGISTROS;
      const cur = st.openCursor();
      cur.onsuccess = () => { const c = cur.result; if (c && sobran-- > 0) { c.delete(); c.continue(); } };
    }
    await fin(tx);
  }).catch(() => {});
  return escritura;
}

/** Espera a que terminen las escrituras pendientes (para la pantalla y las pruebas). */
export const diagAlDia = () => escritura;

export async function listarDiag() {
  await diagAlDia();
  const db = await abrirDB();
  return prom(db.transaction(ALMACEN).objectStore(ALMACEN).getAll());
}

export async function borrarDiag() {
  await diagAlDia();
  cola.length = 0;
  const db = await abrirDB();
  const tx = db.transaction(ALMACEN, 'readwrite'); tx.objectStore(ALMACEN).clear(); await fin(tx);
}
