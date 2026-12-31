// Worker del Escáner (CONTEXT §9.2, ADR-016). Lo lanza core/workers.js → runOnce (blob: + lockdown, ADR-004): uno
// nuevo por tarea, que se termina al acabar, así la memoria de cada foto de 12 MP se libera entera. Una foto a la vez.
// Mensajes { op, ... }:
//  preparar { bytes }                         → { esquinas (0..1), confianza, ancho, alto, vista: ArrayBuffer JPEG ≤ 1200 px }
//  procesar { bytes, esquinas, filtro, papel, rotacion } → { bytes: ArrayBuffer, tipo: 'jpeg'|'png', ancho, alto, mini }
//  armar    { paginas: [{ bytes, tipo, ancho, alto }], objetivo (bytes, 0 = sin tope), titulo }
//           → { datos: ArrayBuffer, paginas, ajuste: { escala, calidad } | null, cabe }
import { detectarHoja, enderezar, rotar, medidaSalida, esquinasValidas, FILTROS, PPP } from './vision.js';
import { cargarPdfLib } from '../pdf/motores.js';
import { checkOutput, AVISO_GUARDA } from '../pdf/output-guard.js';

export const LADO_FOTO = 3500; // al cargar: menos memoria y bajo el tope de canvas de iOS (S10)
const LADO_VISTA = 1200;
const CALIDAD = 0.85;

/** Decodifica (con la orientación EXIF aplicada) y reduce a lado ≤ LADO_FOTO. Devuelve ImageData. */
async function cargar(bytes) {
  let bm;
  try { bm = await createImageBitmap(new Blob([bytes])); } catch {
    throw Object.assign(new Error('Este navegador no puede abrir esa imagen. Si es HEIC del iPhone: Ajustes › Cámara › Formatos › «Más compatible», o elígela desde Fotos como JPG.'), { code: 'IMAGEN' });
  }
  try {
    const f = Math.min(1, LADO_FOTO / Math.max(bm.width, bm.height));
    const c = new OffscreenCanvas(Math.max(1, Math.round(bm.width * f)), Math.max(1, Math.round(bm.height * f)));
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 1; // suelta el lienzo
    return img;
  } finally { bm.close(); }
}

async function codificar(img, tipo, calidad = CALIDAD, escala = 1) {
  const w = Math.max(1, Math.round(img.width * escala)), h = Math.max(1, Math.round(img.height * escala));
  let c = new OffscreenCanvas(img.width, img.height); c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  if (escala !== 1) { const c2 = new OffscreenCanvas(w, h); const g = c2.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); c.width = c.height = 1; c = c2; }
  const b = await c.convertToBlob(tipo === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: calidad });
  c.width = c.height = 1;
  return { bytes: await b.arrayBuffer(), ancho: w, alto: h };
}

async function reducida(img, lado) {
  const f = Math.min(1, lado / Math.max(img.width, img.height));
  return (await codificar(img, 'jpeg', 0.8, f)).bytes;
}

async function preparar({ bytes }) {
  const img = await cargar(bytes);
  const d = detectarHoja(img);
  const vista = await reducida(img, LADO_VISTA);
  return { esquinas: d.esquinas.map(([x, y]) => [x / img.width, y / img.height]), confianza: d.confianza, ancho: img.width, alto: img.height, vista, ms: d.ms };
}

async function procesar({ bytes, esquinas, filtro = 'mejorado', papel = 'carta', rotacion = 0 }) {
  let img = await cargar(bytes);
  const q = esquinas.map(([x, y]) => [x * img.width, y * img.height]);
  if (!esquinasValidas(q, img.width, img.height)) throw Object.assign(new Error('Las esquinas no forman una hoja: muévelas para que rodeen la página.'), { code: 'ESQUINAS' });
  const [w, h] = medidaSalida(q, papel);
  let plana = enderezar(img, q, w, h); img = null;
  plana = (FILTROS[filtro] || FILTROS.mejorado).aplicar(plana);
  plana = rotar(plana, rotacion);
  const tipo = filtro === 'bn' ? 'png' : 'jpeg';
  const r = await codificar(plana, tipo);
  const mini = await reducida(plana, 360);
  return { ...r, tipo, mini };
}

/**
 * PDF con una página por imagen, del tamaño de la página enderezada a PPP. Con `objetivo`, si no cabe, vuelve a
 * codificar las páginas con menos calidad y luego menos resolución, de a un paso, hasta que quepa (sin Ghostscript:
 * el escáner controla la codificación, CONTEXT §9.2).
 */
async function armar({ paginas, objetivo = 0, titulo = 'Escaneo' }) {
  const L = await cargarPdfLib();
  const hacer = async (ps) => {
    const pdf = await L.PDFDocument.create({ updateMetadata: false });
    for (const p of ps) {
      const im = p.tipo === 'png' ? await pdf.embedPng(p.bytes) : await pdf.embedJpg(p.bytes);
      const pg = pdf.addPage([(p.anchoOriginal ?? p.ancho) / PPP * 72, (p.altoOriginal ?? p.alto) / PPP * 72]);
      pg.drawImage(im, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() });
    }
    pdf.setTitle(titulo); pdf.setProducer('Mi Uni'); pdf.setCreator('Mi Uni');
    return pdf.save({ useObjectStreams: true });
  };
  let datos = await hacer(paginas); let ajuste = null;
  const PASOS = [[1, 0.7], [1, 0.55], [0.8, 0.55], [0.7, 0.5], [0.6, 0.45], [0.5, 0.4]];
  for (let i = 0; objetivo && datos.byteLength > objetivo && i < PASOS.length; i++) {
    const [escala, calidad] = PASOS[i];
    self.postMessage({ type: 'progress', payload: { fase: 'ajustar', paso: i + 1, pasos: PASOS.length } });
    const nuevas = [];
    for (const p of paginas) {
      const bm = await createImageBitmap(new Blob([p.bytes]));
      const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext('2d'); g.drawImage(bm, 0, 0); bm.close();
      const img = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 1;
      const r = await codificar(img, p.tipo, calidad, escala); // el B/N sigue en PNG: solo baja la resolución
      nuevas.push({ ...r, tipo: p.tipo, anchoOriginal: p.ancho, altoOriginal: p.alto });
    }
    datos = await hacer(nuevas); ajuste = { escala, calidad };
  }
  const n = paginas.length;
  const g = await checkOutput(L, datos, { expectedPages: n, expectInk: new Array(n).fill(true) });
  if (!g.ok) throw new Error(`${AVISO_GUARDA} (${g.motivo})`);
  return { datos: datos.buffer, paginas: n, ajuste, cabe: !objetivo || datos.byteLength <= objetivo };
}

const OPS = { preparar, procesar, armar };
self.onmessage = async ({ data }) => {
  try {
    const r = await OPS[data.op](data);
    const transferir = [r.vista, r.bytes, r.mini, r.datos].filter((x) => x instanceof ArrayBuffer);
    self.postMessage({ type: 'done', payload: r }, transferir);
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e), code: e?.code } });
  }
};
