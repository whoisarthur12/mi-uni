// PDF vectorial de la portada (CONTEXT §9.5) con pdf-lib y las fuentes estándar del PDF (no se incrusta ninguna:
// Arial, Calibri y Georgia tienen licencia que no permite redistribuirlas). Times New Roman → Times; Arial y
// Calibri → Helvetica (Arial tiene las mismas medidas que Helvetica); Georgia → Times. El .docx sí lleva el nombre
// real de la fuente, y Word la usa.
import { cargarPdfLib } from './motores.js';
import { maquetar } from '../portada/modelo.js';

const FUENTE_PDF = { 'Times New Roman': ['TimesRoman', 'TimesRomanBold'], Georgia: ['TimesRoman', 'TimesRomanBold'], Arial: ['Helvetica', 'HelveticaBold'], Calibri: ['Helvetica', 'HelveticaBold'] };
const ASCENSO = 0.89; // ascenso de Times y Helvetica, en tamaños de letra

/** Tipo de imagen por sus primeros bytes: 'png', 'jpeg' o null. */
export function tipoImagen(bytes) {
  if (bytes?.[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes?.[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  return null;
}

/**
 * @param o { plantilla, datos, formato, logo: { bytes, tipo } | null }
 * @returns { bytes: Uint8Array, maqueta, sustituidos: number }  (sustituidos: letras que el PDF no puede mostrar → «?»)
 */
export async function crearPortadaPdf({ plantilla, datos, formato, logo = null }) {
  const L = await cargarPdfLib();
  const doc = await L.PDFDocument.create();
  const [nr, nb] = FUENTE_PDF[formato.fuente] || FUENTE_PDF['Times New Roman'];
  const fuentes = { false: await doc.embedFont(L.StandardFonts[nr]), true: await doc.embedFont(L.StandardFonts[nb]) };
  let sustituidos = 0;
  // Las fuentes estándar solo tienen WinAnsi (español completo, comillas « », rayas…); lo demás se cambia por «?».
  const cache = new Map();
  const seguro = (texto, f) => [...texto].map((c) => {
    const k = `${f === fuentes.true}|${c}`;
    // @cantoo/pdf-lib no lanza error: pone «?» (0x3F) en silencio. Se detecta para avisar.
    if (!cache.has(k)) { let ok = true; try { ok = c === '?' || f.encodeText(c).toString() !== '<3F>'; } catch { ok = false; } cache.set(k, ok); }
    if (cache.get(k)) return c; sustituidos++; return '?';
  }).join('');
  const medir = (s, t, negrita) => fuentes[negrita].widthOfTextAtSize(seguro(s, fuentes[negrita]), t);

  let img = null;
  if (logo?.bytes) img = logo.tipo === 'jpeg' ? await doc.embedJpg(logo.bytes) : await doc.embedPng(logo.bytes);
  const maqueta = maquetar({ plantilla, datos, formato, logo: img ? { ancho: img.width, alto: img.height } : null, medir });
  sustituidos = 0; // se cuentan solo al dibujar
  const { ancho: W, alto: H } = maqueta.pagina;
  const pg = doc.addPage([W, H]);
  const x0 = maqueta.margen, util = W - 2 * maqueta.margen;
  for (const e of maqueta.elementos) {
    if (e.tipo === 'logo') {
      const x = e.alinear === 'izquierda' ? x0 : x0 + (util - e.ancho) / 2;
      pg.drawImage(img, { x, y: H - e.y - e.alto, width: e.ancho, height: e.alto });
      continue;
    }
    const f = fuentes[e.negrita];
    e.lineas.forEach((linea, i) => {
      const t = seguro(linea, f); const w = f.widthOfTextAtSize(t, e.tam);
      // Como en Word: el interlineado extra queda encima del texto; la línea se apoya abajo de su renglón.
      const base = e.y + (i + 1) * e.lh - (e.tam * 1.15 - e.tam * ASCENSO);
      pg.drawText(t, { x: e.alinear === 'izquierda' ? x0 : x0 + (util - w) / 2, y: H - base, size: e.tam, font: f });
    });
  }
  if (maqueta.numeroPagina) { // APA: número de página arriba a la derecha, en el encabezado (0,5 in del borde)
    const f = fuentes.false; const t = maqueta.tamano;
    pg.drawText('1', { x: W - maqueta.margen - f.widthOfTextAtSize('1', t), y: H - 36 - t * ASCENSO, size: t, font: f });
  }
  const titulo = String(datos?.titulo || '').trim();
  if (titulo) doc.setTitle(titulo);
  if (datos?.autor) doc.setAuthor(String(datos.autor).trim());
  doc.setCreator('Mi Uni'); doc.setProducer('Mi Uni'); doc.setLanguage('es-DO');
  return { bytes: await doc.save(), maqueta, sustituidos };
}
