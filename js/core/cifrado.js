// Cifrado de copias con contraseña (CONTEXT §8.1, ADR-015): WebCrypto, PBKDF2-SHA-256 + AES-GCM, sin dependencias.
// Formato «MIUNI-C1», por trozos para no cargar copias grandes enteras en memoria a la vez:
//   cabecera (40 B): "MIUNI-C1" (8) · versión u8 = 1 · reservado (3) · iteraciones u32 · tamaño de trozo u32 ·
//                    sal (16) · prefijo de nonce (4)
//   trozos: AES-GCM(trozo claro) con iv = prefijo (4) ‖ índice u64 (8) y datos adicionales = cabecera ‖ índice u64 ‖ último u8.
// La cabecera autenticada impide cambiar iteraciones o tamaño; el índice impide reordenar trozos; la marca «último»
// impide cortar el archivo al final sin que se note. Una contraseña errónea falla en el primer trozo.
export const MAGIA = 'MIUNI-C1';
export const ITERACIONES = 600_000;          // recomendación OWASP 2023 para PBKDF2-SHA-256
export const TROZO = 4 * 1024 * 1024;        // 4 MiB de texto claro por trozo
const CAB = 40, TAG = 16;
const enc = new TextEncoder();
const error = (msg, code) => Object.assign(new Error(msg), { code });

async function derivar(pass, sal, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function ivDe(prefijo, i) { const iv = new Uint8Array(12); iv.set(prefijo, 0); new DataView(iv.buffer).setBigUint64(4, BigInt(i)); return iv; }
function adDe(cab, i, ultimo) { const ad = new Uint8Array(CAB + 9); ad.set(cab, 0); const dv = new DataView(ad.buffer); dv.setBigUint64(CAB, BigInt(i)); ad[CAB + 8] = ultimo ? 1 : 0; return ad; }

/** ¿Empieza el archivo por la marca de copia cifrada? */
export async function estaCifrado(blob) {
  if (blob.size < CAB) return false;
  return new TextDecoder().decode(await blob.slice(0, 8).arrayBuffer()) === MAGIA;
}

/** Cifra un Blob. Devuelve otro Blob (application/octet-stream). alAvanzar(hechos, total) en bytes. */
export async function cifrar(blob, pass, { iteraciones = ITERACIONES, trozo = TROZO, alAvanzar } = {}) {
  if (!pass) throw error('Falta la contraseña.', 'CONTRASENA');
  const sal = crypto.getRandomValues(new Uint8Array(16)), prefijo = crypto.getRandomValues(new Uint8Array(4));
  const cab = new Uint8Array(CAB); cab.set(enc.encode(MAGIA), 0); cab[8] = 1;
  const dv = new DataView(cab.buffer); dv.setUint32(12, iteraciones); dv.setUint32(16, trozo); cab.set(sal, 20); cab.set(prefijo, 36);
  const clave = await derivar(pass, sal, iteraciones);
  const partes = [cab];
  const n = Math.max(1, Math.ceil(blob.size / trozo));
  for (let i = 0; i < n; i++) {
    const claro = await blob.slice(i * trozo, Math.min(blob.size, (i + 1) * trozo)).arrayBuffer();
    partes.push(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivDe(prefijo, i), additionalData: adDe(cab, i, i === n - 1) }, clave, claro)));
    alAvanzar?.(Math.min(blob.size, (i + 1) * trozo), blob.size);
  }
  return new Blob(partes, { type: 'application/octet-stream' });
}

/** Descifra. Lanza code 'CONTRASENA' si la contraseña no es la correcta y 'CIFRADO_DANADO' si el archivo está alterado o cortado. */
export async function descifrar(blob, pass, { tipo = 'application/zip', alAvanzar } = {}) {
  if (!(await estaCifrado(blob))) throw error('Este archivo no es una copia cifrada de Mi Uni.', 'NO_CIFRADO');
  const cab = new Uint8Array(await blob.slice(0, CAB).arrayBuffer());
  if (cab[8] !== 1) throw error(`Versión de cifrado no soportada (${cab[8]}).`, 'CIFRADO_VERSION');
  const dv = new DataView(cab.buffer); const iter = dv.getUint32(12), trozo = dv.getUint32(16);
  if (iter < 100_000 || iter > 10_000_000 || trozo < 1024 || trozo > 64 * 1024 * 1024) throw error('La cabecera de la copia cifrada está dañada.', 'CIFRADO_DANADO');
  const clave = await derivar(pass, cab.slice(20, 36), iter);
  const prefijo = cab.slice(36, 40);
  const cuerpo = blob.size - CAB, paso = trozo + TAG;
  const n = Math.ceil(cuerpo / paso);
  if (n < 1 || cuerpo - (n - 1) * paso < TAG) throw error('La copia cifrada está cortada o dañada.', 'CIFRADO_DANADO');
  const partes = [];
  for (let i = 0; i < n; i++) {
    const c = await blob.slice(CAB + i * paso, Math.min(blob.size, CAB + (i + 1) * paso)).arrayBuffer();
    try { partes.push(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivDe(prefijo, i), additionalData: adDe(cab, i, i === n - 1) }, clave, c))); }
    catch { throw i === 0 ? error('La contraseña no es correcta.', 'CONTRASENA') : error('La copia cifrada está alterada o cortada: no se puede restaurar.', 'CIFRADO_DANADO'); }
    alAvanzar?.(Math.min(cuerpo, (i + 1) * paso), cuerpo);
  }
  return new Blob(partes, { type: tipo });
}
