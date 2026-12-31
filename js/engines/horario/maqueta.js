// Vista semanal del horario: un solo cálculo de posiciones (maqueta) y una lista de figuras (rectángulos, líneas,
// textos) que dibujan igual el PNG (canvas) y el PDF (pdf-lib). La pantalla usa la misma maqueta con HTML.
import { DIAS, color, horaCorta, TINTA_BLOQUE } from './modelo.js';

/**
 * Días y franja de horas a mostrar. Siempre de lunes a viernes; sábado y domingo solo si hay clases.
 * @returns { dias: [n], desde, hasta (minutos, en horas enteras), bloques }
 */
export function maqueta(bloques) {
  const usados = new Set(bloques.map((b) => b.dia));
  const dias = DIAS.map((d) => d.n).filter((n) => n <= 5 || usados.has(n));
  const desde = bloques.length ? Math.floor(Math.min(...bloques.map((b) => b.ini)) / 60) * 60 : 8 * 60;
  const hasta = bloques.length ? Math.ceil(Math.max(...bloques.map((b) => b.fin)) / 60) * 60 : 12 * 60;
  return { dias, desde, hasta: Math.max(hasta, desde + 60), bloques };
}

/** Parte un texto en líneas que quepan en `ancho` (sin cortar palabras salvo que una sola no quepa). Máximo `max`. */
export function lineas(texto, ancho, medir, max) {
  const out = []; let actual = '';
  for (const pal of String(texto).split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${pal}` : pal;
    if (medir(prueba) <= ancho) { actual = prueba; continue; }
    if (actual) out.push(actual);
    actual = pal;
    while (medir(actual) > ancho && actual.length > 1) { // palabra más larga que la columna: se corta con guion
      let k = actual.length - 1; while (k > 1 && medir(actual.slice(0, k) + '-') > ancho) k--;
      out.push(actual.slice(0, k) + '-'); actual = actual.slice(k);
    }
  }
  if (actual) out.push(actual);
  if (out.length > max) { out.length = max; let u = out[max - 1]; while (u.length > 1 && medir(u + '…') > ancho) u = u.slice(0, -1); out[max - 1] = u.replace(/[\s-]+$/, '') + '…'; }
  return out;
}

/**
 * Figuras de la semana en un área de `ancho` × `alto` (unidades libres: píxeles o puntos), origen arriba a la izquierda.
 * @param m maqueta(); medir(texto, tamaño, negrita) → ancho
 * @returns [{ t: 'rect', x, y, w, h, fondo, borde } | { t: 'linea', x1, y1, x2, y2, color, grosor } | { t: 'texto', x, y, texto, tam, negrita, color, alinear }]
 *          (y del texto = línea base)
 */
export function figuras(m, { ancho, alto, medir, titulo = '', pie = '', escala = 1 }) {
  const F = []; const e = escala;
  const tTit = 15 * e, tDia = 11 * e, tHora = 9 * e, tBloque = 9 * e;
  let y0 = 0;
  if (titulo) { F.push({ t: 'texto', x: 0, y: tTit, texto: titulo, tam: tTit, negrita: true, color: '#26251e' }); y0 = tTit + 10 * e; }
  const pieAlto = pie ? 16 * e : 0;
  const colHoras = Math.max(...[m.desde, m.hasta].map((x) => medir(horaCorta(x), tHora, false))) + 8 * e;
  const cab = tDia + 10 * e;
  const x0 = colHoras, anchoDia = (ancho - x0) / m.dias.length;
  const yIni = y0 + cab, altoUtil = alto - yIni - pieAlto;
  const porMin = altoUtil / (m.hasta - m.desde);
  // Cabecera de días y líneas de las horas.
  m.dias.forEach((d, i) => F.push({ t: 'texto', x: x0 + anchoDia * i + anchoDia / 2, y: y0 + tDia, texto: DIAS[d - 1].largo, tam: tDia, negrita: true, color: '#26251e', alinear: 'centro' }));
  for (let h = m.desde; h <= m.hasta; h += 60) {
    const y = yIni + (h - m.desde) * porMin;
    F.push({ t: 'linea', x1: x0, y1: y, x2: ancho, y2: y, color: '#d9d7cf', grosor: 0.75 * e });
    F.push({ t: 'texto', x: x0 - 6 * e, y: y + tHora * 0.35, texto: horaCorta(h), tam: tHora, negrita: false, color: '#66655f', alinear: 'derecha' });
  }
  for (let i = 0; i <= m.dias.length; i++) F.push({ t: 'linea', x1: x0 + anchoDia * i, y1: yIni, x2: x0 + anchoDia * i, y2: yIni + altoUtil, color: '#d9d7cf', grosor: 0.75 * e });
  // Bloques: fondo de su color, barra a la izquierda y el texto que quepa (materia, hora, aula).
  for (const b of m.bloques) {
    const i = m.dias.indexOf(b.dia); if (i < 0) continue;
    const pad = 2 * e, x = x0 + anchoDia * i + pad, w = anchoDia - pad * 2;
    const y = yIni + (b.ini - m.desde) * porMin + 1 * e, h = (b.fin - b.ini) * porMin - 2 * e;
    const c = color(b.color);
    F.push({ t: 'rect', x, y, w, h, fondo: c.fondo, borde: c.borde });
    F.push({ t: 'rect', x, y, w: 3 * e, h, fondo: c.borde, borde: null });
    const tx = x + 6 * e, tw = w - 9 * e, interl = tBloque * 1.25;
    const caben = Math.max(1, Math.floor((h - 4 * e) / interl));
    const nom = lineas(b.materia, tw, (t) => medir(t, tBloque, true), Math.max(1, caben - 1));
    const extra = [`${horaCorta(b.ini)}–${horaCorta(b.fin)}`, b.aula, b.seccion && `Secc. ${b.seccion}`].filter(Boolean);
    const filas = [...nom.map((t) => ({ t, negrita: true })), ...extra.map((t) => ({ t, negrita: false }))].slice(0, caben);
    filas.forEach((f, k) => {
      const tx2 = lineas(f.t, tw, (t) => medir(t, tBloque, f.negrita), 1)[0] || '';
      F.push({ t: 'texto', x: tx, y: y + 3 * e + tBloque + k * interl, texto: tx2, tam: tBloque, negrita: f.negrita, color: TINTA_BLOQUE });
    });
  }
  if (pie) F.push({ t: 'texto', x: 0, y: alto - 3 * e, texto: pie, tam: 8 * e, negrita: false, color: '#66655f' });
  return F;
}

/** Dibuja las figuras en un contexto 2D de canvas (PNG). `familia`: fuente ya cargada (Inter). */
export function dibujarCanvas(ctx, F, { familia = 'Inter, Helvetica, Arial, sans-serif', fondo = '#ffffff', ancho, alto } = {}) {
  if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(0, 0, ancho, alto); }
  for (const f of F) {
    if (f.t === 'rect') {
      ctx.fillStyle = f.fondo; ctx.fillRect(f.x, f.y, f.w, f.h);
      if (f.borde) { ctx.strokeStyle = f.borde; ctx.lineWidth = 1; ctx.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1); }
    } else if (f.t === 'linea') {
      ctx.strokeStyle = f.color; ctx.lineWidth = f.grosor; ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke();
    } else {
      ctx.fillStyle = f.color; ctx.font = `${f.negrita ? 600 : 400} ${f.tam}px ${familia}`;
      ctx.textAlign = f.alinear === 'centro' ? 'center' : f.alinear === 'derecha' ? 'right' : 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(f.texto, f.x, f.y);
    }
  }
}
