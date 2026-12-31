// Línea de tiempo desde texto (CONTEXT §9.13, ADR-020): una línea por hito, «fecha: título», «fecha — título» o
// «1492 Título»; las líneas con sangría debajo de un hito son su descripción. «# Título» arriba, opcional.
import { medir, partirLineas } from '../comun/helvetica.js';
import { TEMAS } from './dibujo.js';

export const MAX_HITOS = 80;
const SEP = /^\s*(?:[-*•]\s*)?(.+?)\s*(?::|\s[—–|]\s|\s-\s)\s*(.+)$/;
const FECHA_SUELTA = /^\s*(?:[-*•]\s*)?((?:siglo\s+[IVXLC]+|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\s+de\s+\p{L}+(?:\s+de\s+\d{3,4})?|(?:\p{L}+\s+de\s+)?\d{3,4}(?:\s*(?:a\.?\s?C\.?|d\.?\s?C\.?))?))\s+(.+)$/iu;

/** @returns {{ titulo, hitos: [{ fecha, titulo, descripcion }], errores: [{ linea, texto }] }} */
export function leerLinea(texto) {
  const hitos = [], errores = []; let titulo = '';
  String(texto).split(/\r?\n/).forEach((bruta, k) => {
    if (!bruta.trim()) return;
    const t = bruta.match(/^#{1,6}\s+(.*)$/); if (t) { if (!titulo) titulo = t[1].trim(); return; }
    // Con sangría (y sin forma de hito): descripción del anterior.
    if (/^\s{2,}\S/.test(bruta) && hitos.length && !/^\s*[-*•]/.test(bruta)) { const h = hitos.at(-1); h.descripcion = `${h.descripcion ? h.descripcion + ' ' : ''}${bruta.trim()}`; return; }
    const m = bruta.match(SEP) || bruta.match(FECHA_SUELTA);
    if (!m) { errores.push({ linea: k + 1, texto: `Falta la fecha en «${bruta.trim().slice(0, 40)}» (escribe «fecha: hito»).` }); return; }
    const [titulo2, ...desc] = m[2].split(/\s+\|\s+/);
    hitos.push({ fecha: m[1].trim(), titulo: titulo2.trim(), descripcion: desc.join(' ').trim() });
  });
  if (hitos.length > MAX_HITOS) errores.push({ linea: 0, texto: `Hay ${hitos.length} hitos: la línea muestra hasta ${MAX_HITOS}.` });
  return { titulo, hitos: hitos.slice(0, MAX_HITOS), errores };
}

/** Vertical: fechas a la izquierda, la línea y cada hito a la derecha (se lee igual en el teléfono y en un documento). */
export function maquetarLinea(l, { tema = 'claro', tam = 15 } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const figs = []; const M = 28;
  const anchoFecha = Math.min(200, Math.max(60, ...l.hitos.map((h) => medir(h.fecha, tam, true)))) ;
  const xLinea = M + anchoFecha + 22, xTexto = xLinea + 22, anchoTexto = 420;
  let y = M;
  if (l.titulo) { figs.push({ t: 'texto', x: M, y: y + tam * 1.4, texto: l.titulo, tam: tam * 1.5, negrita: true, color: T.tinta }); y += tam * 2.6; }
  const yIni = y; const puntos = [];
  l.hitos.forEach((h, i) => {
    const col = T.ramas[i % T.ramas.length];
    const tit = partirLineas(h.titulo, tam * 1.05, anchoTexto, true, 3); const desc = h.descripcion ? partirLineas(h.descripcion, tam * 0.9, anchoTexto, false, 6) : [];
    const fecha = partirLineas(h.fecha, tam, anchoFecha, true, 2);
    const altoBloque = Math.max(tit.length * tam * 1.3 + desc.length * tam * 1.15 + (desc.length ? 4 : 0), fecha.length * tam * 1.25);
    fecha.forEach((f, k) => figs.push({ t: 'texto', x: xLinea - 22, y: y + tam * 1.05 + k * tam * 1.25, texto: f, tam, negrita: true, color: col, ancla: 'end' }));
    tit.forEach((f, k) => figs.push({ t: 'texto', x: xTexto, y: y + tam * 1.1 + k * tam * 1.3, texto: f, tam: tam * 1.05, negrita: true, color: T.tinta }));
    desc.forEach((f, k) => figs.push({ t: 'texto', x: xTexto, y: y + tam * 1.1 + tit.length * tam * 1.3 + 4 + k * tam * 1.15, texto: f, tam: tam * 0.9, color: T.suave }));
    puntos.push({ y: y + tam * 0.72, col });
    y += altoBloque + tam * 1.1;
  });
  if (puntos.length) figs.unshift({ t: 'ruta', d: `M${xLinea} ${yIni}V${Math.max(puntos.at(-1).y + tam, yIni + 10)}`, borde: T.linea, grosor: 2 });
  for (const p of puntos) figs.push({ t: 'elipse', cx: xLinea, cy: p.y, rx: 7, ry: 7, fondo: p.col, borde: T.fondo, grosor: 2.5 });
  const anchoUsado = Math.max(...figs.filter((f) => f.t === 'texto').map((f) => (f.ancla === 'end' ? f.x : f.x + medir(f.texto, f.tam, f.negrita))), xTexto + 40);
  return { W: anchoUsado + M, H: y + M - tam * 0.6, figs, nodos: l.hitos.length };
}
