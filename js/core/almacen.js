// Uso del almacenamiento (CONTEXT §8.6, ADR-006): la cuenta propia (proyectos y papelera), las descargas para usar
// sin conexión (Cache API) y, solo como guía, la estimación del navegador. En WebKit storage.estimate() no sirve
// (usage = 0, S11): por eso nunca se usa para decidir nada, solo se muestra cuando parece creíble.
import { espacioUsado, listarPapelera } from './proyectos.js';
import { fmtMB } from './dom.js';

/** Bytes guardados en las cachés de módulos pesados (assets-*), sumando el tamaño de cada respuesta. */
export async function bytesSinConexion() {
  if (!('caches' in self)) return { bytes: 0, modulos: [] };
  const modulos = [];
  for (const k of (await caches.keys()).filter((x) => x.startsWith('assets-'))) {
    const c = await caches.open(k); let b = 0;
    for (const req of await c.keys()) { const r = await c.match(req); const n = Number(r?.headers.get('content-length')); b += Number.isFinite(n) && n > 0 ? n : (await r.blob()).size; }
    modulos.push({ cache: k, bytes: b });
  }
  return { bytes: modulos.reduce((a, m) => a + m.bytes, 0), modulos };
}

/** Resumen para Ajustes. `estimacion` es null si el navegador no la da o no es creíble. */
export async function resumenAlmacen() {
  const [esp, pap, sc] = await Promise.all([espacioUsado(), listarPapelera(), bytesSinConexion()]);
  let estimacion = null, persistente = null;
  try {
    const e = await navigator.storage?.estimate?.();
    // Creíble solo si no es menor que lo que nosotros mismos guardamos (WebKit da 0 o casi 0: S11, y medido aquí:
    // 0,35 MB con 9,2 MB en proyectos). Si no es creíble, no se muestra.
    if (e && e.quota > 0 && e.usage >= esp.total * 0.9 && e.usage > 0) estimacion = { uso: e.usage, cuota: e.quota, fraccion: e.usage / e.quota };
  } catch { /* sin estimación */ }
  try { persistente = await navigator.storage?.persisted?.() ?? null; } catch { persistente = null; }
  return { proyectos: esp.total - pap.bytes, archivos: esp.archivos, papelera: pap.bytes, sinConexion: sc.bytes, estimacion, persistente };
}

/** Nivel de aviso según la estimación: 'ok' | 'poco' (≥ 80 %) | 'critico' (≥ 95 %) | null si no hay estimación. */
export const nivelCuota = (est) => (!est ? null : est.fraccion >= 0.95 ? 'critico' : est.fraccion >= 0.8 ? 'poco' : 'ok');

/** Como fmtMB, pero desde 1000 MB en GB («10,7 GB», no «10.747,6 MB»). */
export const fmtTamano = (bytes) => (bytes < 1e9 ? fmtMB(bytes) : `${(bytes / 1e9).toLocaleString('es', { maximumFractionDigits: 1 })} GB`);
