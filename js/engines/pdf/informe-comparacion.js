// Informe PDF del Comparador (CONTEXT §9.9). Vectorial, con las fuentes estándar del PDF (como Portadas y la
// bibliografía): lo añadido va en verde y subrayado, lo quitado en rojo y tachado, para que se distinga también en
// blanco y negro. Reparte los renglones con el mismo `renglones()` de la bibliografía.
import { cargarPdfLib } from './motores.js';
import { renglones } from './renglones.js';
import { resumen, textoOpciones } from '../text/informe.js';

const PAPEL = { carta: [612, 792], a4: [595.28, 841.89] };
const TAM = 11, PASO = TAM * 1.4, ASCENSO = 0.89;
const COLOR = { '=': [0.15, 0.145, 0.12], '+': [0.1, 0.4, 0.05], '-': [0.65, 0.12, 0.05] };

/** Trozos [op, texto] → palabras para renglones(): [{ t, op } | { espacio }]. */
function palabrasDe(segs) {
  const out = [];
  for (const [op, s] of segs) for (const p of s.split(/(\s+)/)) { if (!p) continue; out.push(/^\s+$/.test(p) ? { t: ' ', espacio: true, op } : { t: p, op }); }
  return out;
}

/**
 * @returns { bytes, paginas, sustituidos }
 */
export async function crearInformePdf(r, { nombreA = 'Versión anterior', nombreB = 'Versión nueva', fecha = '', opciones = {}, soloCambios = false, papel = 'carta' } = {}) {
  const L = await cargarPdfLib();
  const doc = await L.PDFDocument.create();
  doc.setTitle(`Comparación: ${nombreA} → ${nombreB}`); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  const [reg, neg, sans, sansNeg] = await Promise.all(['TimesRoman', 'TimesRomanBold', 'Helvetica', 'HelveticaBold'].map((n) => doc.embedFont(L.StandardFonts[n])));
  let sustituidos = 0; const cache = new Map();
  const seguro = (texto, f, contar = false) => [...texto.replace(/→/g, '>')].map((c) => {
    const k = `${f.name}|${c}`;
    if (!cache.has(k)) { let ok = true; try { ok = c === '?' || f.encodeText(c).toString() !== '<3F>'; } catch { ok = false; } cache.set(k, ok); }
    if (cache.get(k)) return c; if (contar) sustituidos++; return '?';
  }).join('');
  const [W, H] = PAPEL[papel] || PAPEL.carta; const margen = 72; const ancho = W - 2 * margen;
  let pg = null, y = 0, paginas = 0; const todas = [];
  const pagina = () => { pg = doc.addPage([W, H]); todas.push(pg); y = margen; paginas++; };
  const cabe = (n) => y + n * PASO <= H - margen + 0.01;
  const linea = (texto, f, tam, color = COLOR['=']) => {
    for (const l of renglones([...texto.split(/(\s+)/).filter(Boolean).map((t) => (/^\s+$/.test(t) ? { t: ' ', espacio: true } : { t }))], { ancho, sangria: 0, medir: (t) => f.widthOfTextAtSize(seguro(t, f), tam) })) {
      if (!l.length) continue; if (!cabe(1)) pagina();
      for (const s of l) pg.drawText(seguro(s.t, f, true), { x: margen + s.x, y: H - y - tam * ASCENSO, size: tam, font: f, color: L.rgb(...color) });
      y += tam * 1.4;
    }
  };
  pagina();
  const rs = resumen(r);
  linea('Comparación de versiones', sansNeg, 16); y += 2;
  linea(`${nombreA} → ${nombreB}${fecha ? ` · ${fecha}` : ''}`, sans, 9.5, [0.36, 0.36, 0.33]);
  y += 4;
  linea(rs.cifras.map(([c, t]) => `${c} ${t}`).join(' · '), sansNeg, 10.5);
  linea(rs.parrafos, sans, 9.5, [0.36, 0.36, 0.33]);
  linea(`${rs.versiones}. ${textoOpciones(opciones)}`, sans, 9.5, [0.36, 0.36, 0.33]);
  // Leyenda dibujada con las mismas marcas del texto.
  if (!cabe(1)) pagina();
  const base0 = H - y - 9.5 * ASCENSO; let x = margen;
  for (const [op, t] of [['+', 'Texto añadido'], ['=', '  ·  '], ['-', 'Texto quitado']]) {
    const w = sans.widthOfTextAtSize(t, 9.5);
    pg.drawText(t, { x, y: base0, size: 9.5, font: sans, color: L.rgb(...COLOR[op]) });
    if (op === '+') pg.drawLine({ start: { x, y: base0 - 1.5 }, end: { x: x + w, y: base0 - 1.5 }, thickness: 0.6, color: L.rgb(...COLOR['+']) });
    if (op === '-') pg.drawLine({ start: { x, y: base0 + 3.2 }, end: { x: x + w, y: base0 + 3.2 }, thickness: 0.6, color: L.rgb(...COLOR['-']) });
    x += w;
  }
  y += PASO;
  pg.drawLine({ start: { x: margen, y: H - y }, end: { x: W - margen, y: H - y }, thickness: 0.5, color: L.rgb(0.8, 0.8, 0.78) }); y += PASO * 0.7;

  const medir = (t, p) => (p.op === '=' ? reg : neg).widthOfTextAtSize(seguro(t, p.op === '=' ? reg : neg), TAM);
  let iguales = 0;
  const salto = () => {
    if (!iguales) return; if (!cabe(1)) pagina();
    const t = `… ${iguales} ${iguales === 1 ? 'párrafo sin cambios' : 'párrafos sin cambios'} …`;
    pg.drawText(t, { x: margen + (ancho - sans.widthOfTextAtSize(t, 9)) / 2, y: H - y - 9 * ASCENSO, size: 9, font: sans, color: L.rgb(0.36, 0.36, 0.33) });
    y += PASO + 4; iguales = 0;
  };
  for (const b of r.bloques) {
    if (soloCambios && b.tipo === 'igual') { iguales++; continue; }
    salto();
    const ls = renglones(palabrasDe(b.inline), { ancho: ancho - 8, sangria: 0, medir });
    if (!cabe(Math.min(ls.length, 2))) pagina();
    for (const l of ls) {
      if (!cabe(1)) pagina();
      const base = H - y - TAM * ASCENSO;
      if (b.tipo !== 'igual' && b.tipo !== 'modificado') pg.drawRectangle({ x: margen - 2, y: base - 3, width: 2.5, height: PASO, color: L.rgb(...COLOR[b.tipo === 'añadido' ? '+' : '-']) });
      for (const s of l) {
        const p = s.palabra; const f = p.op === '=' ? reg : neg; const t = seguro(s.t, f, true); const w = f.widthOfTextAtSize(t, TAM);
        const xx = margen + 8 + s.x;
        pg.drawText(t, { x: xx, y: base, size: TAM, font: f, color: L.rgb(...COLOR[p.op]) });
        if (p.op === '+') pg.drawLine({ start: { x: xx, y: base - 1.6 }, end: { x: xx + w, y: base - 1.6 }, thickness: 0.6, color: L.rgb(...COLOR['+']) });
        if (p.op === '-') pg.drawLine({ start: { x: xx, y: base + TAM * 0.3 }, end: { x: xx + w, y: base + TAM * 0.3 }, thickness: 0.6, color: L.rgb(...COLOR['-']) });
      }
      y += PASO;
    }
    y += 5;
  }
  salto();
  todas.forEach((p, i) => { const t = `Página ${i + 1} de ${todas.length}`; p.drawText(t, { x: W - margen - sans.widthOfTextAtSize(t, 8), y: margen / 2, size: 8, font: sans, color: L.rgb(0.45, 0.45, 0.42) }); });
  return { bytes: await doc.save({ useObjectStreams: true }), paginas, sustituidos };
}
