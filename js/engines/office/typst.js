// RI (de docx.js / xlsx.js) → código Typst. El texto va siempre en literales de cadena ("…"), nunca como
// marcado, así ningún carácter del documento se interpreta como orden de Typst.
import { familiaDe, metrica, FAMILIA_EMOJI } from './fuentes.js';

const pt = (v) => `${Math.round(v * 100) / 100}pt`;
const cad = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const EMOJI = /\p{Extended_Pictographic}/u;
/** ¿Tiene emojis (para cargar la fuente de color solo cuando hace falta)? */
export function tieneEmoji(ri) {
  if (ri.tipo === 'pptx') return ri.diapositivas.some((d) => d.formas.some((f) => [f.texto, ...(f.filas || []).flatMap((x) => x.celdas.map((c) => c.texto))].some((t) => t?.parrafos?.some((p) => p.runs.some((r) => r.texto && EMOJI.test(r.texto))))));
  const ver = (bl) => bl?.some((b) => (b.t === 'p' && b.runs.some((r) => r.texto && EMOJI.test(r.texto))) || (b.t === 'tabla' && b.filas.some((f) => f.celdas.some((c) => ver(c.bloques)))));
  return ver(ri.bloques) || ver(ri.cabecera) || ver(ri.pie);
}

// Interlineado de Word → `leading` de Typst. Los bordes de línea (top/bottom-edge) se fijan con la métrica de
// Word de cada fuente, así una línea sin leading mide lo mismo que la «sencilla» de Word.
function interlineado(p, sz, familia) {
  const regla = p.reglaLinea || 'auto'; const v = p.linea ?? 240; const una = metrica(familia).linea * sz;
  if (regla === 'auto') return Math.max(0, (v / 240 - 1) * una);
  return regla === 'exact' ? v / 20 - una : Math.max(0, v / 20 - una); // exacta puede encoger; «al menos» no
}
const bordes = (familia) => { const m = metrica(familia); return `top-edge: ${Math.round((m.asc + m.gap) * 1000) / 1000}em, bottom-edge: ${-m.desc}em`; };

function textoRun(r, ctx) {
  if (r.img) {
    const im = ctx.ri.imagenes[r.img]; const anchoMax = ctx.ancho;
    let w = r.w || 0, h = r.h || 0; if (w > anchoMax) { h = h * anchoMax / w; w = anchoMax; }
    ctx.archivos[`/img/${r.img}.${im.ext}`] = im.datos;
    return `#box(image(${cad(`/img/${r.img}.${im.ext}`)}${w ? `, width: ${pt(w)}` : ''}${h ? `, height: ${pt(h)}` : ''}))`;
  }
  if (r.salto) return '#linebreak()';
  const o = [];
  const sz = r.sz || ctx.ri.base.sz; o.push(`size: ${pt(r.sup || r.sub ? sz : sz)}`);
  if (r.b) o.push('weight: "bold"'); if (r.i) o.push('style: "italic"');
  if (r.color && r.color !== '000000') o.push(`fill: rgb("#${r.color}")`);
  const fam = familiaDe(r.fuente || ctx.ri.base.fuente); ctx.familias.add(fam.familia);
  if (fam.familia !== ctx.familiaBase) o.push(`font: (${cad(fam.familia)}${ctx.emoji ? `, ${cad(FAMILIA_EMOJI)}` : ''})`, bordes(fam.familia));
  let contenido;
  if (r.campo === 'pagina') contenido = 'context counter(page).display()';
  else if (r.campo === 'total') contenido = 'context counter(page).final().first()';
  else {
    let t = r.texto ?? ''; if (r.mayus) t = t.toLocaleUpperCase('es');
    if (!t) return '';
    // Tabulador: un espacio fijo (Typst no tiene tabulaciones; Word las usa sobre todo tras un número o entre columnas).
    contenido = t.split('\t').map((x) => cad(x)).join(' + h(2.5em) + ');
    if (r.versalitas) contenido = `smallcaps(${contenido})`;
  }
  let s = `text(${o.join(', ')}, ${contenido})`;
  if (r.sup) s = `super(${s})`; if (r.sub) s = `sub(${s})`;
  if (r.u) s = `underline(${s})`; if (r.tachado) s = `strike(${s})`;
  if (r.resaltado) s = `highlight(fill: rgb("#${r.resaltado}"), ${s})`;
  return `#${s}`;
}

function parrafo(b, ctx, despuesSig) {
  const p = b.p; const r0 = b.runs.find((r) => r.texto || r.img) || b.rMarca || {}; const sz = r0.sz || b.rMarca?.sz || ctx.ri.base.sz;
  const famP = familiaDe(r0.fuente || ctx.ri.base.fuente).familia;
  const vacio = !b.runs.some((r) => r.img || r.salto || r.campo || (r.texto && r.texto.length));
  const izq = p.izq || 0, der = p.der || 0, colg = p.colgante || 0, primera = p.primera || 0;
  const al = { centro: 'center', derecha: 'right', justificado: 'left', izquierda: 'left' }[p.jc] || 'left';
  let cuerpo = b.runs.map((r) => textoRun(r, ctx)).join('');
  if (b.marcador) {
    const m = b.marcador; const famM = familiaDe(m.r.fuente || ctx.ri.base.fuente); ctx.familias.add(famM.familia);
    const marca = `#box(width: ${pt(Math.max(colg, (m.r.sz || sz) * 1.2))})[#text(size: ${pt(m.r.sz || sz)}${m.r.b ? ', weight: "bold"' : ''}${famM.familia !== ctx.familiaBase ? `, font: ${cad(famM.familia)}` : ''}, ${cad(m.texto)})]`;
    cuerpo = marca + cuerpo;
  }
  if (vacio && !b.marcador) cuerpo = `#v(${pt(sz * metrica(famP).linea)})`;
  const sangria = colg ? -colg : 0;
  const ins = [];
  if (izq + sangria) ins.push(`left: ${pt(Math.max(0, izq + sangria))}`); if (der) ins.push(`right: ${pt(der)}`);
  const parSet = [`justify: ${p.jc === 'justificado'}`, `leading: ${pt(interlineado(p, sz, famP))}`];
  if (colg) parSet.push(`hanging-indent: ${pt(colg)}`);
  if (primera) parSet.push(`first-line-indent: (amount: ${pt(primera)}, all: true)`);
  const fondo = p.fondo ? `, fill: rgb("#${p.fondo}"), inset: (y: 2pt)` : '';
  const trazo = p.borde && (p.borde.arriba || p.borde.abajo) ? `, stroke: (${[p.borde.arriba && `top: ${pt(p.borde.arriba.ancho)} + rgb("#${p.borde.arriba.color}")`, p.borde.abajo && `bottom: ${pt(p.borde.abajo.ancho)} + rgb("#${p.borde.abajo.color}")`].filter(Boolean).join(', ')}), outset: (y: 2pt)` : '';
  // En Word el espacio extra del interlineado va con cada línea, también con la última del párrafo.
  const abajo = despuesSig + (vacio && !b.marcador ? 0 : interlineado(p, sz, famP));
  return `#block(above: 0pt, below: ${pt(abajo)}, width: 100%, breakable: true${p.conSiguiente ? ', sticky: true' : ''}${fondo}${trazo})[#set par(${parSet.join(', ')})\n${ins.length ? `#pad(${ins.join(', ')})[` : ''}#align(${al})[#par[${cuerpo}]]${ins.length ? ']' : ''}]\n`;
}

function tabla(b, ctx) {
  const total = b.anchos.reduce((s, x) => s + x, 0);
  const k = total > ctx.ancho ? ctx.ancho / total : 1;
  const cols = b.anchos.map((w) => (w ? pt(w * k) : '1fr'));
  const celdas = [];
  for (const f of b.filas) for (const c of f.celdas) {
    const sub = { ...ctx, ancho: (b.anchos.slice(c.col, c.col + c.span).reduce((s, x) => s + x, 0) || ctx.ancho / cols.length) * k - 8 };
    const contenido = bloques(c.bloques, sub);
    const op = [];
    if (c.span > 1) op.push(`colspan: ${c.span}`); if (c.filas > 1) op.push(`rowspan: ${c.filas}`);
    if (c.fondo) op.push(`fill: rgb("#${c.fondo}")`);
    if (c.valign === 'center') op.push('align: horizon'); else if (c.valign === 'bottom') op.push('align: bottom');
    celdas.push(`table.cell(${op.length ? op.join(', ') + ', ' : ''}x: ${c.col})[${contenido}]`);
  }
  const al = b.jc === 'center' ? 'center' : b.jc === 'right' ? 'right' : 'left';
  const trazo = b.rejilla ? '0.4pt + luma(170)' : b.bordes ? '0.5pt' : 'none';
  return `#block(above: 0pt, below: 8pt)[#align(${al})[#table(columns: (${cols.join(', ')}), inset: ${b.compacta ? '(x: 2.5pt, y: 1.5pt)' : '(x: 4pt, y: 2pt)'}, stroke: ${trazo},\n${celdas.join(',\n')})]]\n`;
}

function bloques(lista, ctx) {
  let s = '';
  for (let i = 0; i < lista.length; i++) {
    const b = lista[i];
    if (b.t === 'salto') { s += '#pagebreak(weak: true)\n'; continue; }
    if (b.t === 'tabla') { s += tabla(b, ctx); continue; }
    if (b.t === 'p') {
      // Word suma «después» de este párrafo y «antes» del siguiente (salvo espaciado contextual entre párrafos del mismo estilo).
      const sig = lista.slice(i + 1).find((x) => x.t === 'p');
      let entre = b.p.despues ?? 0;
      if (sig) { const igual = sig.p.estilo === b.p.estilo; if (b.p.contextual && igual) entre = 0; entre += sig.p.contextual && igual ? 0 : (sig.p.antes ?? 0); }
      s += parrafo(b, ctx, entre);
    }
  }
  return s;
}

/** RI → { fuente Typst, archivos: { ruta: bytes }, familias: Set } */
export function aTypst(ri, { emoji = false } = {}) {
  const pg = { cabecera: 36, pie: 36, columnas: 1, ...ri.pagina }; const famBase = familiaDe(ri.base.fuente).familia;
  const ctx = { ri, archivos: {}, familias: new Set([famBase]), familiaBase: famBase, ancho: pg.w - pg.izq - pg.der, emoji };
  const primerAntes = ri.bloques.find((b) => b.t === 'p')?.p.antes || 0;
  const cab = ri.cabecera ? bloques(ri.cabecera, { ...ctx }) : '', pie = ri.pie ? bloques(ri.pie, { ...ctx }) : '';
  const cuerpo = bloques(ri.bloques, ctx);
  const fams = [cad(famBase), ...(emoji ? [cad(FAMILIA_EMOJI)] : [])].join(', ');
  const src = `#set document(title: none)
#set page(width: ${pt(pg.w)}, height: ${pt(pg.h)}, margin: (top: ${pt(pg.arriba)}, bottom: ${pt(pg.abajo)}, left: ${pt(pg.izq)}, right: ${pt(pg.der)})${pg.columnas > 1 ? `, columns: ${pg.columnas}` : ''}${cab ? `, header: [${cab}], header-ascent: ${pt(Math.max(0, pg.arriba - pg.cabecera - (ri.base.sz * metrica(famBase).linea)))}` : ''}${pie ? `, footer: [${pie}], footer-descent: ${pt(Math.max(0, pg.abajo - pg.pie - (ri.base.sz * metrica(famBase).linea)))}` : ''})
#set text(lang: "es", font: (${fams}), size: ${pt(ri.base.sz)}, ${bordes(famBase)}, hyphenate: false${ri.base.color && ri.base.color !== '000000' ? `, fill: rgb("#${ri.base.color}")` : ''})
#set par(spacing: 0pt, linebreaks: "simple", justification-limits: (spacing: (min: 100%, max: 300%), tracking: (min: 0em, max: 0em)))
${primerAntes ? `#v(${pt(primerAntes)})\n` : ''}${cuerpo}`;
  return { fuente: src, archivos: ctx.archivos, familias: ctx.familias };
}

// ---------- presentaciones (.pptx) ----------
const rgb = (c) => `rgb("#${c.hex}${c.alfa < 1 ? Math.round(c.alfa * 255).toString(16).padStart(2, '0') : ''}")`;

function textoForma(t, ctx, ancho) {
  if (!t) return '';
  let s = '';
  t.parrafos.forEach((p, i) => {
    const r0 = p.runs.find((r) => r.texto) || p.runs[0] || {}; const sz = r0.sz || 18;
    const famP = familiaDe(r0.fuente || ctx.ri.base.fuente).familia; ctx.familias.add(famP);
    const una = metrica(famP).linea * sz; const lead = (p.linea - 1) * una; // PowerPoint usa a menudo 90 %: leading negativo
    let cuerpo = p.vacio ? `#v(${pt(una)})` : p.runs.map((r) => textoRun(r, { ...ctx, ancho })).join('');
    const parSet = [`justify: ${p.jc === 'justificado'}`, `leading: ${pt(lead)}`];
    let izq = p.marL;
    if (p.vineta && !p.vacio) {
      const colg = Math.max(-p.sangria, sz * 0.6); izq = Math.max(0, p.marL + Math.min(0, p.sangria));
      if (!p.sangria || p.sangria > 0) izq = p.marL;
      parSet.push(`hanging-indent: ${pt(colg)}`);
      ctx.familias.add('Liberation Sans');
      cuerpo = `#box(width: ${pt(colg)})[#text(size: ${pt(sz)}, font: "Liberation Sans", ${bordes('Liberation Sans')}, fill: rgb("#${r0.color || '000000'}"), ${cad(p.vineta)})]${cuerpo}`;
    } else if (p.sangria > 0) parSet.push(`first-line-indent: (amount: ${pt(p.sangria)}, all: true)`);
    const al = { centro: 'center', derecha: 'right' }[p.jc] || 'left';
    const debajo = i < t.parrafos.length - 1 ? Math.max(0, p.despues + (t.parrafos[i + 1].antes || 0) + lead) : 0;
    s += `#block(above: 0pt, below: ${pt(debajo)}, width: 100%)[#set par(${parSet.join(', ')})\n${izq ? `#pad(left: ${pt(izq)})[` : ''}#align(${al})[#par[${cuerpo}]]${izq ? ']' : ''}]\n`;
  });
  return s;
}

function formaTypst(f, ctx) {
  const c = f.caja; const pos = `#place(top + left, dx: ${pt(c.x)}, dy: ${pt(c.y)})`;
  if (f.t === 'img') {
    const im = ctx.ri.imagenes[f.img]; const ruta = `/img/${f.img}.${im.ext}`; ctx.archivos[ruta] = im.datos;
    return `${pos}[#image(${cad(ruta)}, width: ${pt(c.w)}, height: ${pt(c.h)}, fit: "stretch")]\n`;
  }
  if (f.t === 'linea') {
    const [x0, x1] = f.flipH ? [c.w, 0] : [0, c.w]; const [y0, y1] = f.flipV ? [c.h, 0] : [0, c.h];
    return `${pos}[#line(start: (${pt(x0)}, ${pt(y0)}), end: (${pt(x1)}, ${pt(y1)}), stroke: ${pt(f.ancho)} + ${rgb(f.color)})]\n`;
  }
  if (f.t === 'tabla') {
    const celdas = [];
    f.filas.forEach((fl) => {
      let col = 0;
      for (const ce of fl.celdas) {
        if (ce.tapada) { col++; continue; }
        const w = f.anchos.slice(col, col + ce.span).reduce((a, b) => a + b, 0) - 14.4;
        const op = []; if (ce.span > 1) op.push(`colspan: ${ce.span}`); if (ce.filas > 1) op.push(`rowspan: ${ce.filas}`); if (ce.fondo) op.push(`fill: ${rgb(ce.fondo)}`);
        celdas.push(`table.cell(${op.join(', ')})[${textoForma(ce.texto, ctx, w)}]`);
        col += ce.span;
      }
    });
    return `${pos}[#table(columns: (${f.anchos.map(pt).join(', ')}), rows: (${f.filas.map((x) => pt(x.alto)).join(', ')}), inset: (x: 7.2pt, y: 3.6pt), stroke: 0.75pt + white,\n${celdas.join(',\n')})]\n`;
  }
  const t = f.texto; const ins = t ? t.ins : { l: 0, r: 0, t: 0, b: 0 };
  const op = [`width: ${pt(c.w)}`, `height: ${pt(c.h)}`, `inset: (left: ${pt(ins.l)}, right: ${pt(ins.r)}, top: ${pt(ins.t)}, bottom: ${pt(ins.b)})`];
  if (f.fondo) op.push(`fill: ${rgb(f.fondo)}`);
  if (f.borde) op.push(`stroke: ${pt(f.borde.ancho)} + ${rgb(f.borde.color)}`);
  const dentro = t ? `#align(${t.ancla})[${textoForma(t, ctx, c.w - ins.l - ins.r)}]` : '';
  if (f.geom === 'ellipse') return `${pos}[#ellipse(${op.join(', ')})[${dentro}]]\n`;
  if (f.geom === 'roundRect' || f.geom === 'round2SameRect') op.push(`radius: ${pt(Math.min(c.w, c.h) * 0.1667)}`);
  return `${pos}[#block(${op.join(', ')})[${dentro}]]\n`;
}

/** RI de pptx → { fuente Typst, archivos, familias } — una página por diapositiva. */
export function diapositivasATypst(ri, { emoji = false } = {}) {
  const famBase = familiaDe(ri.base.fuente).familia;
  const ctx = { ri, archivos: {}, familias: new Set([famBase]), familiaBase: famBase, ancho: ri.ancho, emoji };
  const fams = [cad(famBase), ...(emoji ? [cad(FAMILIA_EMOJI)] : [])].join(', ');
  let s = `#set document(title: none)
#set page(width: ${pt(ri.ancho)}, height: ${pt(ri.alto)}, margin: 0pt)
#set text(lang: "es", font: (${fams}), size: 18pt, ${bordes(famBase)}, hyphenate: false)
#set par(spacing: 0pt, linebreaks: "simple", justification-limits: (spacing: (min: 100%, max: 300%), tracking: (min: 0em, max: 0em)))
`;
  ri.diapositivas.forEach((d) => {
    const op = [];
    if (d.fondo) op.push(`fill: ${rgb(d.fondo)}`);
    if (d.fondoImg) { const im = ri.imagenes[d.fondoImg]; const ruta = `/img/${d.fondoImg}.${im.ext}`; ctx.archivos[ruta] = im.datos; op.push(`background: image(${cad(ruta)}, width: 100%, height: 100%, fit: "stretch")`); }
    s += `#page(${op.join(', ')})[\n${d.formas.map((f) => formaTypst(f, ctx)).join('')}]\n`;
  });
  return { fuente: s, archivos: ctx.archivos, familias: ctx.familias };
}
