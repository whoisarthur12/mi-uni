// Motor de Office → PDF en la página (ADR-023): dos pasadas en workers nuevos (leer el documento; componer con
// Typst). Entre medias la página trae SOLO las fuentes que el documento usa (y la de emojis si hace falta) y el
// WASM ya compilado: el worker no tiene red.
import { runOnce, compileWasm, olvidarWasm } from '../../core/workers.js';
import { fetchLocal } from '../../core/net-guard.js';
import { FAMILIAS, ARCHIVO_EMOJI } from '../../engines/office/fuentes.js';

const WORKER = new URL('../../engines/office/office-worker.js', import.meta.url).href;
const WASM = new URL('../../vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler_bg.wasm', import.meta.url).href;
const RAIZ = new URL('../../../', import.meta.url);
export const CACHE_EMOJI = 'mi-uni-office-emoji-v1'; // fuera del esquema de sw-config: la limpieza del SW no la toca
export const MB_EMOJI = 10.8;
export const EXTENSIONES = '.docx,.xlsx,.pptx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation';

async function traer(ruta, signal) {
  const res = await fetchLocal(new URL(ruta, RAIZ).href, { signal });
  if (!res.ok) throw new Error(`No se pudo cargar ${ruta.split('/').pop()} (${res.status}).`);
  return res.arrayBuffer();
}

/** La fuente de emojis (10,8 MB) se guarda aparte la primera vez que hace falta. */
export async function fuenteEmoji(signal) {
  const url = new URL(ARCHIVO_EMOJI, RAIZ).href;
  const cache = await caches.open(CACHE_EMOJI).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetchLocal(url, { signal });
  if (!res.ok) throw new Error(`No se pudo descargar la fuente de emojis (${res.status}).`);
  const buf = await res.arrayBuffer();
  await cache?.put(url, new Response(buf.slice(0), { headers: { 'Content-Type': 'font/ttf' } })).catch(() => {});
  return buf;
}
export const emojiGuardada = async () => !!(await (await caches.open(CACHE_EMOJI).catch(() => null))?.match(new URL(ARCHIVO_EMOJI, RAIZ).href));

/**
 * @param {File|Blob} archivo .docx, .xlsx o .pptx
 * @returns {{ pdf: Uint8Array, tipo, avisos: string[], sustituciones: string[], cifras, ms }}
 */
export async function convertir(archivo, nombre, { signal, alAvanzar = () => {}, conEmoji = true } = {}) {
  const t0 = performance.now();
  alAvanzar({ fase: 'leer' });
  const entrada = await archivo.arrayBuffer();
  const leido = await runOnce(WORKER, { accion: 'leer', archivo: entrada, nombre }, { transfer: [entrada], signal, name: 'office-leer' });
  const avisos = [...leido.avisos];
  alAvanzar({ fase: 'fuentes', tipo: leido.tipo });
  const rutas = [...new Set(leido.familias.flatMap((f) => FAMILIAS[f]?.archivos || []))];
  const [modulo, ...fuentes] = await Promise.all([compileWasm(WASM), ...rutas.map((r) => traer(r, signal))]);
  if (leido.emoji) {
    if (!conEmoji) avisos.push('Los emojis salen como cuadros: no se descargó su fuente.');
    else {
      try { alAvanzar({ fase: 'emoji' }); fuentes.push(await fuenteEmoji(signal)); }
      catch (e) { if (e.name === 'AbortError') throw e; avisos.push('No se pudo descargar la fuente de emojis (¿sin internet?): salen como cuadros.'); }
    }
  }
  alAvanzar({ fase: 'componer', tipo: leido.tipo });
  const r = await runOnce(WORKER, { accion: 'compilar', modulo, fuente: leido.fuente, archivos: leido.archivos, fuentes },
    { transfer: [...fuentes, ...Object.values(leido.archivos)], signal, name: 'office-typst' });
  return { pdf: new Uint8Array(r.pdf), tipo: leido.tipo, avisos, sustituciones: leido.sustituciones, cifras: leido.cifras, ms: Math.round(performance.now() - t0) };
}

/** Al salir de la herramienta: suelta Typst compilado (~150 MB en Chromium) para no cargarlo en las demás. */
export function soltarMotor() { olvidarWasm(WASM); }
