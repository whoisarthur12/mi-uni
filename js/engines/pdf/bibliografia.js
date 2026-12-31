// PDF de la bibliografía (CONTEXT §9.6), para unirlo con la portada y el trabajo en «Unir y ordenar» (flujo de
// referencia del MVP, paso 4). Igual que el PDF de Portadas: vectorial, con las fuentes estándar del PDF (Times o
// Helvetica, con su cursiva y negrita reales) y sin incrustar ninguna. Misma maqueta que el .docx: papel, márgenes,
// letra y tamaño de Ajustes, interlineado del estilo, título centrado en negrita y sangría francesa de 1,27 cm
// (o el número a la izquierda y el texto en la columna de 1,27 cm en los estilos numéricos).
import { cargarPdfLib } from './motores.js';
import { trozos } from '../citas/cite.js';

const FAMILIA = {
  'Times New Roman': ['TimesRoman', 'TimesRomanItalic', 'TimesRomanBold', 'TimesRomanBoldItalic'],
  Georgia: ['TimesRoman', 'TimesRomanItalic', 'TimesRomanBold', 'TimesRomanBoldItalic'],
  Arial: ['Helvetica', 'HelveticaOblique', 'HelveticaBold', 'HelveticaBoldOblique'],
  Calibri: ['Helvetica', 'HelveticaOblique', 'HelveticaBold', 'HelveticaBoldOblique'],
};
const PAPEL = { carta: [612, 792], a4: [595.28, 841.89] };
const SANGRIA = 36; // 1,27 cm
const ASCENSO = 0.89;
const ALTO_LINEA = 1.15; // «sencillo» de Word con Times y Helvetica

/** Palabras con su estilo, separando espacios y tabuladores: [{ t, i, b, sup, sub, espacio?, tab? }]. */
export function palabras(html) {
  const out = [];
  for (const x of trozos(html)) {
    if (x.t === '\t') { out.push({ t: '', tab: true }); continue; }
    // Los ordinales voladitos («6.<sup>a</sup> ed.») van pegados a lo anterior.
    for (const p of x.t.split(/([ \t\n\r]+)/)) {
      if (!p) continue;
      out.push(/^[ \t\n\r]+$/.test(p) ? { t: ' ', espacio: true } : { t: p, i: x.i, b: x.b, sup: x.sup, sub: x.sub });
    }
  }
  return out;
}

/**
 * Reparte las palabras de una entrada en renglones. Puro (sin pdf-lib) para poder probarlo.
 * @param ps palabras(html)
 * @param o { ancho, sangria, numerico, medir(texto, palabra) → pt }
 * @returns [[{ t, x, palabra }]] con x desde el margen izquierdo
 */
export function renglones(ps, { ancho, sangria, numerico, medir }) {
  const lineas = []; let linea = []; let x = 0; let inicio = 0; let espacioPendiente = false; let primera = true;
  const nueva = () => { lineas.push(linea); linea = []; primera = false; x = inicio = sangria; espacioPendiente = false; };
  for (const p of ps) {
    if (p.tab) { if (numerico && primera && x < sangria) x = sangria; else espacioPendiente = true; continue; }
    if (p.espacio) { espacioPendiente = linea.length > 0; continue; }
    let resto = p.t;
    while (resto) {
      const esp = espacioPendiente ? medir(' ', p) : 0;
      const w = medir(resto, p);
      if (x + esp + w <= ancho || (linea.length === 0 && x === inicio && w <= ancho - inicio)) {
        linea.push({ t: resto, x: x + esp, palabra: p }); x += esp + w; espacioPendiente = false; resto = '';
      } else if (linea.length > 0 && w <= ancho - sangria) {
        nueva(); // la palabra entera cabe en el renglón siguiente
      } else {
        // Palabra más larga que el renglón (una URL o un DOI): se corta tras «/», «.» o «-» si se puede; si no, por letras.
        const libre = ancho - x - esp;
        let corte = 0;
        for (let k = 1; k <= resto.length; k++) { if (medir(resto.slice(0, k), p) > libre) break; corte = k; }
        if (corte < 2) { if (linea.length) { nueva(); continue; } corte = Math.max(1, corte); }
        const parte = resto.slice(0, corte); const m = parte.match(/^.*[/.\-_?&=](?=.)/);
        const bueno = m && m[0].length >= corte / 3;
        if (!bueno && linea.length) { nueva(); continue; } // mejor empezar la URL en el renglón siguiente que partirla en «htt|ps»
        const n = bueno ? m[0].length : corte;
        linea.push({ t: resto.slice(0, n), x: x + esp, palabra: p }); resto = resto.slice(n);
        nueva();
      }
    }
  }
  if (linea.length) lineas.push(linea);
  return lineas;
}

/**
 * @param o.titulo «Referencias», «Obras citadas»…
 * @param o.entradas [html] en el orden del estilo
 * @param o.estilo { sangria, numerico, interlineado }
 * @param o.formato { fuente, tamanoPt, papel, margenCm }
 * @returns { bytes: Uint8Array, paginas, sustituidos }  (sustituidos: letras que el PDF no puede mostrar → «?»)
 */
export async function crearBibliografiaPdf({ titulo, entradas, estilo = {}, formato = {} }) {
  const L = await cargarPdfLib();
  const doc = await L.PDFDocument.create();
  doc.setTitle(titulo); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  const nombres = FAMILIA[formato.fuente] || FAMILIA['Times New Roman'];
  const [reg, cur, neg, negcur] = await Promise.all(nombres.map((n) => doc.embedFont(L.StandardFonts[n])));
  const fuente = (p) => (p.b ? (p.i ? negcur : neg) : p.i ? cur : reg);
  const tam = formato.tamanoPt || 12;
  const tamDe = (p) => (p.sup || p.sub ? tam * 0.7 : tam);
  let sustituidos = 0;
  const cache = new Map();
  const seguro = (texto, f, contar = false) => [...texto].map((c) => {
    const k = `${f.name}|${c}`;
    // @cantoo/pdf-lib pone «?» en silencio con lo que no está en WinAnsi: se detecta para avisar (como en Portadas).
    if (!cache.has(k)) { let ok = true; try { ok = c === '?' || f.encodeText(c).toString() !== '<3F>'; } catch { ok = false; } cache.set(k, ok); }
    if (cache.get(k)) return c; if (contar) sustituidos++; return '?';
  }).join('');
  const medir = (t, p) => { const f = fuente(p); return f.widthOfTextAtSize(seguro(t, f), tamDe(p)); };

  const [W, H] = PAPEL[formato.papel] || PAPEL.carta;
  const margen = ((formato.margenCm || 2.54) / 2.54) * 72;
  const ancho = W - 2 * margen;
  const paso = tam * ALTO_LINEA * (estilo.interlineado || 1);
  const entre = (estilo.interlineado || 1) >= 2 ? 0 : 6; // como el .docx: 6 pt entre entradas a espacio sencillo
  const sangria = estilo.sangria || estilo.numerico ? SANGRIA : 0;
  let pg = null; let y = 0; let paginas = 0;
  const pagina = () => { pg = doc.addPage([W, H]); y = margen; paginas++; };
  const cabe = (n) => y + n * paso <= H - margen + 0.01;
  pagina();

  // Título centrado en negrita, con un renglón de aire debajo a espacio sencillo (como el .docx).
  const tt = seguro(titulo, neg, true);
  pg.drawText(tt, { x: margen + (ancho - neg.widthOfTextAtSize(tt, tam)) / 2, y: H - y - tam * ASCENSO, size: tam, font: neg });
  y += paso + (entre ? 12 : 0);

  for (const html of entradas) {
    const ls = renglones(palabras(html), { ancho, sangria, numerico: !!estilo.numerico, medir });
    if (!cabe(Math.min(ls.length, 2))) pagina(); // sin renglones viudos al pie: al menos dos juntos
    for (const l of ls) {
      if (!cabe(1)) pagina();
      const base = H - y - tam * ASCENSO;
      for (const s of l) {
        const p = s.palabra; const f = fuente(p);
        pg.drawText(seguro(s.t, f, true), { x: margen + s.x, y: base + (p.sup ? tam * 0.33 : p.sub ? -tam * 0.12 : 0), size: tamDe(p), font: f });
      }
      y += paso;
    }
    y += entre;
  }
  return { bytes: await doc.save({ useObjectStreams: true }), paginas, sustituidos };
}
