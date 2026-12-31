// Maqueta de diapositivas (CONTEXT §9.14, ADR-022): bloques de Markdown → figuras con posiciones exactas.
// Las mismas figuras dan el SVG (vista previa, PNG, HTML autónomo) y el PDF vectorial: el texto se mide con las
// métricas de Helvetica (el SVG usa Helvetica/Arial, de anchos iguales) y Courier para el código.
//   { t: 'rect', x, y, w, h, r, fondo, borde, grosor }
//   { t: 'linea', y, tam, runs: [{ x, texto, fuente: 'reg'|'neg'|'ita'|'negita'|'mono', color }] }
//   { t: 'imagen', x, y, w, h, src }        { t: 'formula', x, y, w, h, tex }
import { medir } from '../comun/helvetica.js';
import { rutaRect } from '../diagramas/dibujo.js';
import { textoPlano } from './markdown.js';
import { tokensCodigo } from './resaltado.js';

export const TEMAS = {
  claro: { nombre: 'Claro', fondo: '#ffffff', tinta: '#1d1d1b', suave: '#5f5e58', acento: '#2f6db5', codigo: '#f3f2ee', regla: '#d9d7d0',
    tokens: { clave: '#8a3ea8', cadena: '#2b7a3d', comentario: '#6f6e68', numero: '#b0510c', texto: '#1d1d1b' } },
  papel: { nombre: 'Papel', fondo: '#f7f4ec', tinta: '#26251e', suave: '#66655f', acento: '#b1400a', codigo: '#ebe6da', regla: '#d8d1c1',
    tokens: { clave: '#8a3ea8', cadena: '#2b6e35', comentario: '#6a675f', numero: '#a5420a', texto: '#26251e' } },
  oscuro: { nombre: 'Oscuro', fondo: '#1f1f1d', tinta: '#f2f0ea', suave: '#c4c1b8', acento: '#7fb0ec', codigo: '#2c2c29', regla: '#46453f',
    tokens: { clave: '#d7a6f0', cadena: '#9bd6a1', comentario: '#a9a69d', numero: '#f2b27a', texto: '#f2f0ea' } },
};
export const ASPECTOS = { '16:9': [960, 540], '4:3': [960, 720] };
export const FAMILIA = 'Helvetica, Arial, sans-serif';
export const FAMILIA_MONO = '"Courier New", Courier, monospace';
const MX = 72, ARRIBA = 60, ABAJO = 52, ESCALAS = [1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6];

const fuenteDe = (r) => (r.mono ? 'mono' : r.neg && r.ita ? 'negita' : r.neg ? 'neg' : r.ita ? 'ita' : 'reg');
export const ancho = (texto, tam, fuente) => (fuente === 'mono' ? [...String(texto)].length * tam * 0.6 : medir(texto, tam, fuente === 'neg' || fuente === 'negita'));

/** Tramos → líneas que caben en `maxAncho`. Cada línea: [{ dx, texto, fuente }]. Corta palabras largas si hace falta. */
export function envolver(runs, tam, maxAncho, base = {}) {
  const piezas = [];
  for (const r of runs) {
    const fuente = base.fuente && !r.mono && !r.neg && !r.ita ? base.fuente : fuenteDe({ ...r, neg: r.neg || base.neg, ita: r.ita || base.ita });
    for (const p of String(r.texto).split(/(\s+)/)) if (p) piezas.push({ texto: /^\s+$/.test(p) ? ' ' : p, fuente, espacio: /^\s+$/.test(p) });
  }
  const lineas = [[]]; let x = 0;
  const poner = (texto, fuente) => { const l = lineas[lineas.length - 1]; const u = l[l.length - 1]; const w = ancho(texto, tam, fuente); if (u && u.fuente === fuente) u.texto += texto; else l.push({ dx: x, texto, fuente }); x += w; };
  for (const p of piezas) {
    if (p.espacio) { if (x > 0) poner(' ', p.fuente); continue; }
    let w = ancho(p.texto, tam, p.fuente);
    if (x + w > maxAncho && x > 0) {
      const l = lineas[lineas.length - 1]; const u = l[l.length - 1]; if (u && u.texto.endsWith(' ')) { u.texto = u.texto.slice(0, -1); if (!u.texto) l.pop(); }
      lineas.push([]); x = 0;
    }
    if (w > maxAncho) { // palabra más larga que la línea: se corta por caracteres
      let resto = p.texto;
      while (resto) {
        let k = resto.length; while (k > 1 && ancho(resto.slice(0, k), tam, p.fuente) > maxAncho - x) k--;
        poner(resto.slice(0, k), p.fuente); resto = resto.slice(k); if (resto) { lineas.push([]); x = 0; }
      }
      continue;
    }
    poner(p.texto, p.fuente); w = 0;
  }
  return lineas.map((l) => { const u = l[l.length - 1]; if (u) u.texto = u.texto.replace(/\s+$/, ''); return l.filter((s) => s.texto); }).filter((l, i, a) => l.length || a.length === 1);
}

const esPortada = (d) => d.bloques.length && d.bloques.every((b) => b.t === 'titulo' || b.t === 'parrafo') && d.bloques.some((b) => b.t === 'titulo' && b.nivel === 1)
  && d.bloques.filter((b) => b.t === 'parrafo').length <= 2 && d.bloques.length <= 4;

/**
 * Maqueta una diapositiva. `medidas`: { imagenes: { src: { w, h } }, formulas: { tex: { ancho, alto } } } (las fórmulas
 * medidas a 32 px de letra). Devuelve { W, H, figs, avisos, escala }.
 */
export function maquetarDiapositiva(d, { tema = 'claro', aspecto = '16:9', numero = 0, total = 0, numeros = true, medidas = {} } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const [W, H] = ASPECTOS[aspecto] || ASPECTOS['16:9'];
  const cw = W - 2 * MX; const avisos = [];
  const pie = [];
  if (numeros && total > 1 && numero > 1) { const t = `${numero} / ${total}`; pie.push({ t: 'linea', y: H - 24, tam: 14, runs: [{ x: W - MX - ancho(t, 14, 'reg'), texto: t, fuente: 'reg', color: T.suave }] }); }
  const linea = (l, x, y, tam, color) => ({ t: 'linea', y, tam, runs: l.map((s) => ({ x: x + s.dx, texto: s.texto, fuente: s.fuente, color })) });

  if (esPortada(d)) {
    // Portada o separador de sección: centrada en vertical, alineada a la izquierda, con una barra de acento.
    for (const k of ESCALAS) {
      const figs = []; let alto = 0; const partes = [];
      for (const b of d.bloques) {
        const tam = (b.t === 'titulo' ? (b.nivel === 1 ? 56 : 32) : 26) * k; const neg = b.t === 'titulo' && b.nivel === 1;
        const ls = envolver(b.runs, tam, cw, neg ? { neg: true } : {}); partes.push({ ls, tam, color: b.t === 'titulo' && b.nivel === 1 ? T.tinta : T.suave, alto: ls.length * tam * 1.2 }); alto += ls.length * tam * 1.2 + 14 * k;
      }
      if (alto > H - ARRIBA - ABAJO && k > ESCALAS[ESCALAS.length - 1]) continue;
      let y = Math.max(ARRIBA, (H - alto) / 2);
      figs.push({ t: 'rect', x: MX, y: y - 28 * k, w: 72, h: 6, r: 3, fondo: T.acento });
      for (const p of partes) { for (const l of p.ls) { y += p.tam; figs.push(linea(l, MX, y, p.tam, p.color)); y += p.tam * 0.2; } y += 14 * k; }
      return { W, H, figs: [...figs, ...pie], avisos, escala: k, tipo: 'portada' };
    }
  }

  const titulo = d.bloques[0]?.t === 'titulo' ? d.bloques[0] : null;
  const cuerpo = titulo ? d.bloques.slice(1) : d.bloques;
  const flexibles = cuerpo.filter((b) => b.t === 'imagen').length;
  let mejor = null;
  for (const k of ESCALAS) {
    const figs = []; let y = ARRIBA; const sep = 18 * k;
    if (titulo) {
      const tam = (titulo.nivel === 1 ? 40 : titulo.nivel === 2 ? 34 : 30) * k; const ls = envolver(titulo.runs, tam, cw, { neg: true });
      for (const l of ls) { y += tam; figs.push(linea(l, MX, y, tam, T.tinta)); y += tam * 0.18; }
      y += 10 * k; figs.push({ t: 'rect', x: MX, y, w: 56, h: 4, r: 2, fondo: T.acento }); y += 4 + 26 * k;
    }
    // Primera pasada: alto fijo (texto, código, fórmulas); las imágenes se reparten lo que sobra.
    const planes = []; let fijo = 0;
    for (const b of cuerpo) {
      const p = { b, alto: 0, pintar: null };
      if (b.t === 'parrafo' || b.t === 'cita' || b.t === 'titulo') {
        const tam = (b.t === 'titulo' ? (b.nivel === 1 ? 34 : 30) : 26) * k; const ind = b.t === 'cita' ? 24 : 0;
        const ls = envolver(b.runs, tam, cw - ind, b.t === 'titulo' ? { neg: true } : b.t === 'cita' ? { ita: true } : {}); const lh = tam * 1.32;
        p.alto = ls.length * lh;
        p.pintar = (y0) => {
          if (b.t === 'cita') figs.push({ t: 'rect', x: MX, y: y0 + 2, w: 5, h: ls.length * lh, r: 2, fondo: T.acento });
          ls.forEach((l, i) => figs.push(linea(l, MX + ind, y0 + tam + i * lh, tam, b.t === 'titulo' ? T.acento : b.t === 'cita' ? T.suave : T.tinta)));
        };
      } else if (b.t === 'lista') {
        const filas = []; let alto = 0;
        b.items.forEach((it, idx) => {
          const tam = (it.nivel === 2 ? 22 : 26) * k; const sangria = (it.nivel === 2 ? 64 : 34) * k; const lh = tam * 1.3;
          const marca = b.ordenada && it.nivel === 1 ? `${it.num ?? idx + 1}.` : it.nivel === 2 ? '–' : '•';
          const ls = envolver(it.runs, tam, cw - sangria); filas.push({ ls, tam, sangria, lh, marca, nivel: it.nivel }); alto += ls.length * lh + 8 * k;
        });
        p.alto = alto - 8 * k;
        p.pintar = (y0) => {
          let yy = y0;
          for (const f of filas) {
            const mx = MX + f.sangria - (f.marca.length > 1 ? ancho(f.marca, f.tam, 'neg') + 10 * k : 22 * k);
            figs.push({ t: 'linea', y: yy + f.tam, tam: f.tam, runs: [{ x: mx, texto: f.marca, fuente: f.marca.length > 1 ? 'neg' : 'reg', color: f.nivel === 1 ? T.acento : T.suave }] });
            f.ls.forEach((l, i) => figs.push(linea(l, MX + f.sangria, yy + f.tam + i * f.lh, f.tam, f.nivel === 1 ? T.tinta : T.suave)));
            yy += f.ls.length * f.lh + 8 * k;
          }
        };
      } else if (b.t === 'codigo') {
        const filasTok = tokensCodigo(b.texto, b.lang); const largo = Math.max(1, ...b.texto.split('\n').map((l) => [...l].length));
        // El código no se parte: si una línea no cabe, la letra baja (hasta 11 px) y si aún no cabe, se avisa.
        let tam = 18 * k; const maxW = cw - 32; if (largo * tam * 0.6 > maxW) tam = Math.max(11, maxW / (largo * 0.6));
        if (largo * tam * 0.6 > maxW + 0.5) avisos.push(`Diapositiva ${numero}: una línea de código es demasiado larga y se corta. Pártela en dos.`);
        const lh = tam * 1.4; p.alto = filasTok.length * lh + 28;
        p.pintar = (y0) => {
          figs.push({ t: 'rect', x: MX, y: y0, w: cw, h: p.alto, r: 8, fondo: T.codigo });
          filasTok.forEach((toks, i) => { let x = MX + 16; const runs = []; for (const tk of toks) { runs.push({ x, texto: tk.texto, fuente: 'mono', color: T.tokens[tk.tipo] }); x += ancho(tk.texto, tam, 'mono'); } if (runs.length) figs.push({ t: 'linea', y: y0 + 14 + tam + i * lh - tam * 0.15, tam, runs, recorte: MX + cw - 12 }); });
        };
      } else if (b.t === 'formula') {
        const m = medidas.formulas?.[b.tex];
        if (!m) { avisos.push(`Diapositiva ${numero}: la fórmula no se pudo dibujar.`); continue; }
        let w = m.ancho * k * 1.1, h = m.alto * k * 1.1; if (w > cw) { h *= cw / w; w = cw; }
        p.alto = h; p.pintar = (y0) => figs.push({ t: 'formula', x: MX + (cw - w) / 2, y: y0, w, h, tex: b.tex });
      } else if (b.t === 'imagen') {
        p.flexible = true; p.alto = 0;
      }
      planes.push(p); fijo += p.alto;
    }
    const huecos = Math.max(0, planes.length - 1) * sep; const disponible = H - ABAJO - y;
    const paraImagenes = disponible - fijo - huecos;
    if ((fijo + huecos > disponible || (flexibles && paraImagenes < 90 * flexibles)) && k > ESCALAS[ESCALAS.length - 1]) continue;
    for (const p of planes) {
      if (!p.flexible) continue;
      const m = medidas.imagenes?.[p.b.src];
      if (!m) { avisos.push(`Diapositiva ${numero}: no encuentro la imagen «${p.b.src}». Insértala con el botón «Imagen».`); p.alto = 0; continue; }
      const maxH = Math.max(60, paraImagenes / flexibles); let w = Math.min(cw, m.w), h = (w * m.h) / m.w; if (h > maxH) { w *= maxH / h; h = maxH; }
      p.alto = h; p.pintar = (y0) => figs.push({ t: 'imagen', x: MX + (cw - w) / 2, y: y0, w, h, src: p.b.src, alt: p.b.alt });
    }
    let yy = y; planes.forEach((p, i) => { if (!p.pintar) return; p.pintar(yy); yy += p.alto + (i < planes.length - 1 ? sep : 0); });
    const sobra = yy - (H - ABAJO);
    mejor = { W, H, figs: [...figs, ...pie], avisos: [...avisos], escala: k, tipo: 'contenido' };
    if (sobra > 1) mejor.avisos.push(`Diapositiva ${numero}: no cabe ni con la letra al ${Math.round(k * 100)} %. Divídela con «---».`);
    if (sobra <= 1 || k === ESCALAS[ESCALAS.length - 1]) break;
  }
  return mejor;
}

/** Portada autogenerada con los datos del perfil (si se pide): título, materia, nombre y fecha. */
export function diapositivaPortada({ titulo, subtitulo, nombre, fecha }) {
  const bl = [{ t: 'titulo', nivel: 1, runs: [{ texto: titulo || 'Presentación', neg: false, ita: false, mono: false }] }];
  if (subtitulo) bl.push({ t: 'titulo', nivel: 2, runs: [{ texto: subtitulo, neg: false, ita: false, mono: false }] });
  const linea = [nombre, fecha].filter(Boolean).join(' · '); if (linea) bl.push({ t: 'parrafo', runs: [{ texto: linea, neg: false, ita: false, mono: false }] });
  return { bloques: bl, notas: '', linea: 0, portada: true };
}

/** Todas las diapositivas. */
export function maquetarPresentacion(pres, op = {}) {
  const ds = op.portada ? [diapositivaPortada(op.portada), ...pres.diapositivas] : pres.diapositivas;
  return ds.map((d, i) => ({ ...maquetarDiapositiva(d, { ...op, numero: i + 1, total: ds.length }), notas: d.notas, linea: d.linea, tituloTexto: d.bloques[0] ? textoPlano(d.bloques[0].runs || []) || d.bloques[0].alt || '' : '' }));
}

// ---------- SVG ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n) => Math.round(n * 100) / 100;
const ATTR = { reg: '', neg: ' font-weight="700"', ita: ' font-style="italic"', negita: ' font-weight="700" font-style="italic"', mono: ` font-family='${FAMILIA_MONO}'` };

/** SVG de una diapositiva. `recursos`: { imagenes: { src: { url } }, formulas: { tex: { svg } } }. */
export function svgDiapositiva(m, recursos = {}, { tema = 'claro', titulo = 'Diapositiva', id = 'd' } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const p = []; let nClip = 0; const defs = [];
  for (const f of m.figs) {
    if (f.t === 'rect') p.push(`<path d="${rutaRect(f.x, f.y, f.w, f.h, f.r)}" fill="${f.fondo || 'none'}"${f.borde ? ` stroke="${f.borde}" stroke-width="${f.grosor ?? 1}"` : ''}/>`);
    else if (f.t === 'linea') {
      let clip = '';
      if (f.recorte) { const cid = `${id}-c${nClip++}`; defs.push(`<clipPath id="${cid}"><rect x="0" y="0" width="${r2(f.recorte)}" height="${m.H}"/></clipPath>`); clip = ` clip-path="url(#${cid})"`; }
      p.push(`<text y="${r2(f.y)}" font-size="${r2(f.tam)}" xml:space="preserve"${clip}>${f.runs.map((r) => `<tspan x="${r2(r.x)}"${ATTR[r.fuente]} fill="${r.color}">${esc(r.texto)}</tspan>`).join('')}</text>`);
    } else if (f.t === 'imagen') {
      const im = recursos.imagenes?.[f.src];
      if (im?.url) p.push(`<image x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" href="${esc(im.url)}" preserveAspectRatio="xMidYMid meet"><title>${esc(f.alt || '')}</title></image>`);
      else p.push(`<path d="${rutaRect(f.x, f.y, f.w, f.h, 8)}" fill="${T.codigo}"/>`);
    } else if (f.t === 'formula') {
      const fm = recursos.formulas?.[f.tex];
      if (fm?.svg) p.push(fm.svg.replace(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="[\d.]+" height="[\d.]+"/, `<svg x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}"`));
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${m.W}" height="${m.H}" viewBox="0 0 ${m.W} ${m.H}" font-family="${FAMILIA}" role="img" aria-label="${esc(titulo)}">`
    + `<title>${esc(titulo)}</title>${defs.length ? `<defs>${defs.join('')}</defs>` : ''}<rect width="${m.W}" height="${m.H}" fill="${T.fondo}"/>${p.join('')}</svg>`;
}
