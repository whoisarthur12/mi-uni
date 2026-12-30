// Lógica pura de «Imágenes a PDF» (CONTEXT §9.3): tipo de imagen por sus primeros bytes, datos de un JPEG (tamaño,
// orientación EXIF), quitar de un JPEG los datos de cámara y ubicación sin recomprimir, y la maqueta de cada página.
// Sin DOM: la usan imagenes-worker.js y las pruebas de Node.

export const PAPELES = { carta: [612, 792], a4: [595.28, 841.89] };
export const MARGENES = { sin: 0, pequeno: 18, normal: 36 }; // puntos (¼ y ½ pulgada)
/** Lado largo máximo al recomprimir: «original» (sin perder nitidez al imprimir) y «reducida» (para subir a la plataforma). */
export const LADO = { original: 4000, reducida: 2000 };
export const CALIDAD_JPEG = { original: 0.92, reducida: 0.8 };
export const MAX_IMAGENES = 200;

/** 'jpeg' | 'png' | 'webp' | 'gif' | 'bmp' | 'heic' | 'avif' | null, por la firma del archivo. */
export function tipoImagen(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  const s = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (s(0, 4) === 'GIF8') return 'gif';
  if (s(0, 2) === 'BM') return 'bmp';
  if (s(4, 4) === 'ftyp') {
    const marca = s(8, 4);
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(marca)) return 'heic';
    if (/^(avif|avis)$/.test(marca)) return 'avif';
  }
  return null;
}

// Marcadores SOF que dan el tamaño (todos los SOFn menos DHT=C4, JPG=C8 y DAC=CC).
const ES_SOF = (m) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

/** Recorre los segmentos de un JPEG hasta SOS: [{ marcador, inicio, fin }] (fin excluido). */
function segmentos(b) {
  const out = []; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) throw Object.assign(new Error('JPEG dañado.'), { code: 'JPEG' });
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // relleno
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    const largo = (b[i + 2] << 8) | b[i + 3];
    if (largo < 2 || i + 2 + largo > b.length) throw Object.assign(new Error('JPEG dañado.'), { code: 'JPEG' });
    out.push({ marcador: m, inicio: i, fin: i + 2 + largo });
    if (m === 0xda) break; // SOS: a partir de aquí van los datos de la imagen
    i += 2 + largo;
  }
  return out;
}

/** Orientación EXIF (1…8) dentro de un segmento APP1 «Exif», o 1. */
function orientacionExif(b, ini, fin) {
  const t = ini + 10; // FF E1 LL LL 'Exif\0\0'
  if (fin - t < 8) return 1;
  const le = b[t] === 0x49; // 'II' little endian, 'MM' big endian
  const u16 = (o) => (le ? b[t + o] | (b[t + o + 1] << 8) : (b[t + o] << 8) | b[t + o + 1]);
  const u32 = (o) => (le ? (b[t + o] | (b[t + o + 1] << 8) | (b[t + o + 2] << 16)) + b[t + o + 3] * 2 ** 24 : b[t + o] * 2 ** 24 + ((b[t + o + 1] << 16) | (b[t + o + 2] << 8) | b[t + o + 3]));
  const ifd = u32(4);
  if (t + ifd + 2 > fin) return 1;
  const n = u16(ifd);
  for (let k = 0; k < n; k++) {
    const e = ifd + 2 + k * 12;
    if (t + e + 12 > fin) break;
    if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
  }
  return 1;
}

/** { ancho, alto, orientacion, componentes } de un JPEG (tamaño tal como está guardado, sin girar). */
export function infoJpeg(b) {
  let orientacion = 1, ancho = 0, alto = 0, componentes = 0;
  for (const s of segmentos(b)) {
    if (s.marcador === 0xe1 && String.fromCharCode(...b.subarray(s.inicio + 4, s.inicio + 8)) === 'Exif') orientacion = orientacionExif(b, s.inicio, s.fin);
    if (ES_SOF(s.marcador)) { alto = (b[s.inicio + 5] << 8) | b[s.inicio + 6]; ancho = (b[s.inicio + 7] << 8) | b[s.inicio + 8]; componentes = b[s.inicio + 9]; }
  }
  if (!ancho || !alto) throw Object.assign(new Error('JPEG sin tamaño.'), { code: 'JPEG' });
  return { ancho, alto, orientacion, componentes };
}

/**
 * Copia del JPEG sin APP1 (EXIF: cámara, fecha, **ubicación GPS**; XMP), APP13 (IPTC) ni comentarios. Sin recomprimir.
 * Se conservan APP0 (JFIF), APP2 (perfil de color ICC) y APP14 (Adobe: necesario para JPEG CMYK).
 */
export function limpiarJpeg(b) {
  const segs = segmentos(b);
  const quitar = segs.filter((s) => s.marcador === 0xe1 || s.marcador === 0xed || s.marcador === 0xfe);
  if (!quitar.length) return { bytes: b, quitados: 0 };
  const partes = []; let desde = 0;
  for (const s of quitar) { partes.push(b.subarray(desde, s.inicio)); desde = s.fin; }
  partes.push(b.subarray(desde));
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return { bytes: out, quitados: quitar.length };
}

/** ¿La orientación EXIF gira la imagen un cuarto de vuelta (se ve con ancho y alto cambiados)? */
export const giraCuarto = (o) => o >= 5 && o <= 8;

/**
 * Tamaño de la página para una imagen que se VE de `ancho`×`alto` px.
 * papel: 'carta' | 'a4' | 'imagen' (lado largo de 11 pulgadas, con la forma de la imagen); orientacion: 'auto' | 'vertical' | 'horizontal'.
 */
export function tamanoPagina({ papel = 'carta', orientacion = 'auto', margen = 'pequeno' }, ancho, alto) {
  if (papel === 'imagen') {
    const m = 2 * (MARGENES[margen] ?? 0); const largo = 792 - m;
    const k = largo / Math.max(ancho, alto);
    return [Math.round(ancho * k + m), Math.round(alto * k + m)];
  }
  const [w, h] = PAPELES[papel] || PAPELES.carta;
  const horizontal = orientacion === 'horizontal' || (orientacion === 'auto' && ancho > alto);
  return horizontal ? [h, w] : [w, h];
}

/** Rectángulo (puntos PDF, origen abajo a la izquierda) donde cabe la imagen centrada dentro de los márgenes. */
export function encajar([W, H], margen, ancho, alto) {
  const m = MARGENES[margen] ?? 0;
  const k = Math.min((W - 2 * m) / ancho, (H - 2 * m) / alto);
  const w = ancho * k, h = alto * k;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/**
 * Parámetros de drawImage (pdf-lib) para que una imagen guardada sin girar se VEA en `r` (rectángulo de encajar con
 * el tamaño ya girado) según su orientación EXIF 1, 3, 6 u 8. pdf-lib gira en sentido antihorario alrededor de (x, y).
 */
export function dibujoOrientado(r, orientacion) {
  if (orientacion === 3) return { x: r.x + r.w, y: r.y + r.h, width: r.w, height: r.h, rotar: 180 };
  if (orientacion === 6) return { x: r.x, y: r.y + r.h, width: r.h, height: r.w, rotar: -90 };
  if (orientacion === 8) return { x: r.x + r.w, y: r.y, width: r.h, height: r.w, rotar: 90 };
  return { x: r.x, y: r.y, width: r.w, height: r.h, rotar: 0 };
}

/** Lado del dibujo al recomprimir: no más de `max` px de lado largo ni de 16,7 Mpx (tope de lienzo de iOS). */
export function medidaRecomprimir(ancho, alto, max) {
  let k = Math.min(1, max / Math.max(ancho, alto));
  const area = ancho * alto * k * k; const TOPE = 16_000_000;
  if (area > TOPE) k *= Math.sqrt(TOPE / area);
  return [Math.max(1, Math.round(ancho * k)), Math.max(1, Math.round(alto * k))];
}
