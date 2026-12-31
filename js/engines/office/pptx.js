// Lector propio de .pptx (ADR-023): cada diapositiva → una página con sus formas en la posición real
// (cuadros de texto, imágenes, tablas, rectángulos/elipses, fondo). Hereda posiciones y estilos de la
// diseño (layout) y del patrón (master), y los colores y fuentes del tema.
import { leerXml, hijo, hijos, attr, buscar } from './xml.js';
import { relaciones } from './docx.js';

const EMU = (v) => Number(v || 0) / 12700;
export const MAX_DIAPOSITIVAS = 200;

function colorDe(n, tema) {
  if (!n) return undefined;
  const c = hijo(n, 'a:srgbClr') || hijo(n, 'a:schemeClr') || hijo(n, 'a:sysClr') || hijo(n, 'a:prstClr');
  if (!c) return undefined;
  let hex = c.n === 'a:srgbClr' ? attr(c, 'val') : c.n === 'a:sysClr' ? attr(c, 'lastClr') : c.n === 'a:prstClr' ? ({ black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '008000', yellow: 'FFFF00', gray: '808080' }[attr(c, 'val')] || '000000') : tema.color(attr(c, 'val'));
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return undefined;
  // Modificadores de luminosidad del tema (lumMod/lumOff, tint/shade) — los más usados en plantillas.
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mod = (k) => { const m = hijo(c, k); return m ? Number(attr(m, 'val')) / 100000 : null; };
  const lm = mod('a:lumMod'), lo = mod('a:lumOff'), sh = mod('a:shade'), ti = mod('a:tint');
  if (lm != null || lo != null) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let l = (mx + mn) / 2; const d = mx - mn;
    let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0; let hh = 0;
    if (d) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    l = Math.min(1, Math.max(0, l * (lm ?? 1) + (lo ?? 0)));
    const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((hh % 2) - 1)), m = l - C / 2;
    [r, g, b] = (hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X]).map((v) => v + m);
    s = 0;
  }
  if (sh != null) [r, g, b] = [r, g, b].map((v) => v * sh);
  if (ti != null) [r, g, b] = [r, g, b].map((v) => v + (1 - v) * (1 - ti));
  const alfa = mod('a:alpha');
  return { hex: [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase(), alfa: alfa ?? 1 };
}
const relleno = (spPr, tema) => { if (!spPr) return undefined; if (hijo(spPr, 'a:noFill')) return null; const s = hijo(spPr, 'a:solidFill'); if (s) return colorDe(s, tema); const g = hijo(spPr, 'a:gradFill'); if (g) return colorDe(hijo(hijo(g, 'a:gsLst'), 'a:gs'), tema); return undefined; };

async function leerTema(pq, parte) {
  const raiz = leerXml(await pq.texto(parte));
  const cs = buscar(raiz, 'a:clrScheme')[0]; const colores = {};
  for (const c of cs?.c || []) if (c.n) { const v = hijo(c, 'a:srgbClr') ? attr(hijo(c, 'a:srgbClr'), 'val') : attr(hijo(c, 'a:sysClr'), 'lastClr'); colores[c.n.slice(2)] = v; }
  const fs = buscar(raiz, 'a:fontScheme')[0]; const lat = (n) => attr(hijo(hijo(fs, n), 'a:latin'), 'typeface');
  return { colores, mayor: lat('a:majorFont') || 'Calibri Light', menor: lat('a:minorFont') || 'Calibri' };
}

/** Datos de una parte (slide, layout o master): formas indexadas por placeholder y fondo. */
async function leerParte(pq, parte) {
  const raiz = leerXml(await pq.texto(parte));
  const rels = await relaciones(pq, parte);
  const arbol = hijo(hijo(raiz, 'p:cSld'), 'p:spTree');
  const ph = {};
  for (const sp of hijos(arbol, 'p:sp')) {
    const p = hijo(hijo(hijo(sp, 'p:nvSpPr'), 'p:nvPr'), 'p:ph'); if (!p) continue;
    const tipo = attr(p, 'type') || 'body'; const idx = attr(p, 'idx');
    const d = { sp, tipo, idx };
    if (idx != null) ph[`i${idx}`] ||= d; ph[`t${tipo}`] ||= d;
  }
  return { raiz, rels, arbol, ph, bg: hijo(hijo(raiz, 'p:cSld'), 'p:bg'), clrMap: hijo(raiz, 'p:clrMap'), txStyles: hijo(raiz, 'p:txStyles') };
}
const buscarPh = (parte, tipo, idx) => (parte ? (idx != null && parte.ph[`i${idx}`]) || parte.ph[`t${tipo}`] || (tipo === 'ctrTitle' && parte.ph.ttitle) || (tipo === 'subTitle' && parte.ph.tbody) || null : null);

/** pptx → RI de diapositivas. */
export async function leerPptx(pq) {
  const avisos = new Set(); const fuentes = new Set(); const imagenes = {}; let nImg = 0;
  const pres = leerXml(await pq.texto('ppt/presentation.xml'));
  const sz = hijo(pres, 'p:sldSz'); const W = EMU(attr(sz, 'cx') || 9144000), H = EMU(attr(sz, 'cy') || 6858000);
  const rels = await relaciones(pq, 'ppt/presentation.xml');
  const ids = hijos(hijo(pres, 'p:sldIdLst'), 'p:sldId').map((s) => rels[attr(s, 'r:id')]).filter((x) => typeof x === 'string');
  if (!ids.length) throw Object.assign(new Error('La presentación no tiene diapositivas.'), { code: 'OFFICE_VACIO' });
  if (ids.length > MAX_DIAPOSITIVAS) avisos.add(`Solo se convierten las primeras ${MAX_DIAPOSITIVAS} diapositivas.`);
  const cache = new Map(); const parte = async (p) => { if (!cache.has(p)) cache.set(p, await leerParte(pq, p)); return cache.get(p); };
  const temas = new Map();
  const diapositivas = [];
  for (const ruta of ids.slice(0, MAX_DIAPOSITIVAS)) {
    const sl = await leerParte(pq, ruta);
    if (attr(sl.raiz, 'show') === '0') { avisos.add('Las diapositivas ocultas no se incluyen.'); continue; }
    const rLay = Object.values(sl.rels).find((t) => typeof t === 'string' && /slideLayout/.test(t));
    const lay = rLay ? await parte(rLay) : null;
    const rMas = lay && Object.values(lay.rels).find((t) => typeof t === 'string' && /slideMaster/.test(t));
    const mas = rMas ? await parte(rMas) : null;
    const rTema = mas && Object.values(mas.rels).find((t) => typeof t === 'string' && /theme/.test(t));
    if (rTema && !temas.has(rTema)) temas.set(rTema, await leerTema(pq, rTema));
    const T = temas.get(rTema) || { colores: {}, mayor: 'Calibri Light', menor: 'Calibri' };
    const mapa = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
    for (const [k, v] of Object.entries(mas?.clrMap?.a || {})) mapa[k] = v;
    const tema = { color: (n) => T.colores[mapa[n] || n] || T.colores[n], mayor: T.mayor, menor: T.menor };
    const fuenteDe = (f) => (f === '+mj-lt' ? T.mayor : f === '+mn-lt' ? T.menor : f);
    const ctx = { pq, tema, lay, mas, avisos, fuentes, imagenes, fuenteDe, sig: () => `img-${++nImg}` };
    // Fondo: diapositiva → diseño → patrón.
    let fondo = null, fondoImg = null;
    for (const [p, r] of [[sl, sl.rels], [lay, lay?.rels], [mas, mas?.rels]]) {
      const bg = p?.bg; if (!bg) continue;
      const bp = hijo(bg, 'p:bgPr'); const br = hijo(bg, 'p:bgRef');
      const blip = bp && buscar(bp, 'a:blip')[0];
      if (blip) { fondoImg = await imagen(ctx, r, attr(blip, 'r:embed')); if (fondoImg) break; }
      const c = bp ? relleno(bp, tema) : br ? colorDe(br, tema) : undefined;
      if (c) { fondo = c; break; }
    }
    const formas = [];
    // Formas del diseño y del patrón que no son marcadores de posición (logos, franjas de color) salen detrás.
    if (attr(sl.raiz, 'showMasterSp') !== '0') {
      if (mas && attr(lay?.raiz, 'showMasterSp') !== '0') await leerArbol(mas.arbol, mas.rels, ctx, formas, { soloFijas: true, de: mas });
      if (lay) await leerArbol(lay.arbol, lay.rels, ctx, formas, { soloFijas: true, de: lay });
    }
    await leerArbol(sl.arbol, sl.rels, ctx, formas, {});
    const notas = Object.values(sl.rels).some((t) => typeof t === 'string' && /notesSlide/.test(t));
    diapositivas.push({ fondo, fondoImg, formas, notas });
  }
  fuentes.add(temasMenor(temas));
  return { tipo: 'pptx', ancho: W, alto: H, diapositivas, imagenes, fuentes: [...fuentes].filter(Boolean), avisos: [...avisos], base: { fuente: temasMenor(temas), sz: 18 }, cifras: { diapositivas: diapositivas.length } };
}
const temasMenor = (temas) => [...temas.values()][0]?.menor || 'Calibri';

async function imagen(ctx, rels, rid) {
  const destino = rels?.[rid]; if (typeof destino !== 'string') return null;
  const datos = await ctx.pq.bytes(destino); if (!datos) return null;
  const ext = destino.split('.').pop().toLowerCase();
  if (!['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) { ctx.avisos.add(`Hay imágenes en formato ${ext.toUpperCase()} (de Windows) que no se pueden mostrar.`); return null; }
  const id = ctx.sig(); ctx.imagenes[id] = { datos, ext: ext === 'jpeg' ? 'jpg' : ext }; return id;
}

const xfrmDe = (n) => { const x = hijo(n, 'a:xfrm') || hijo(n, 'p:xfrm'); if (!x) return null; const o = hijo(x, 'a:off'), e = hijo(x, 'a:ext'); return o && e ? { x: EMU(attr(o, 'x')), y: EMU(attr(o, 'y')), w: EMU(attr(e, 'cx')), h: EMU(attr(e, 'cy')), rot: Number(attr(x, 'rot') || 0) / 60000, chOff: hijo(x, 'a:chOff'), chExt: hijo(x, 'a:chExt') } : null; };

async function leerArbol(arbol, rels, ctx, formas, op, tr = (r) => r) {
  for (const n of arbol?.c || []) {
    if (n.n === 'p:sp') {
      const ph = hijo(hijo(hijo(n, 'p:nvSpPr'), 'p:nvPr'), 'p:ph');
      if (op.soloFijas && ph) continue;
      const f = forma(n, ph, ctx, op); if (f) { f.caja = tr(f.caja); formas.push(f); }
    } else if (n.n === 'p:pic') {
      const blip = buscar(n, 'a:blip')[0]; const x = xfrmDe(hijo(n, 'p:spPr'));
      const ph = hijo(hijo(hijo(n, 'p:nvPicPr'), 'p:nvPr'), 'p:ph');
      if (op.soloFijas && ph) continue;
      const caja = x || cajaHeredada(ph, ctx);
      const id = blip && await imagen(ctx, rels, attr(blip, 'r:embed'));
      if (id && caja) { if (hijo(hijo(n, 'p:blipFill'), 'a:srcRect')?.a && Object.keys(hijo(hijo(n, 'p:blipFill'), 'a:srcRect').a).length) ctx.avisos.add('Los recortes de imagen de PowerPoint no se aplican: la imagen sale entera.'); formas.push({ t: 'img', caja: tr(caja), img: id }); }
    } else if (n.n === 'p:graphicFrame') {
      const tbl = buscar(n, 'a:tbl')[0]; const x = xfrmDe(n);
      if (tbl && x) formas.push({ t: 'tabla', caja: tr(x), ...tabla(tbl, ctx) });
      else if (buscar(n, 'c:chart').length) ctx.avisos.add('Los gráficos de PowerPoint no se pueden dibujar: se omiten.');
      else if (buscar(n, 'dgm:relIds').length) ctx.avisos.add('Los SmartArt no se pueden dibujar: se omiten.');
      else ctx.avisos.add('Hay objetos incrustados que no se pueden mostrar.');
    } else if (n.n === 'p:grpSp') {
      const x = xfrmDe(hijo(n, 'p:grpSpPr'));
      let t2 = tr;
      if (x && x.chOff && x.chExt) {
        const cx = EMU(attr(x.chOff, 'x')), cy = EMU(attr(x.chOff, 'y')), cw = EMU(attr(x.chExt, 'cx')) || 1, chh = EMU(attr(x.chExt, 'cy')) || 1;
        const kx = x.w / cw, ky = x.h / chh;
        t2 = (r) => tr({ ...r, x: x.x + (r.x - cx) * kx, y: x.y + (r.y - cy) * ky, w: r.w * kx, h: r.h * ky });
      }
      await leerArbol(n, rels, ctx, formas, op, t2);
    } else if (n.n === 'p:cxnSp') {
      const sp = hijo(n, 'p:spPr'); const x = xfrmDe(sp); const ln = hijo(sp, 'a:ln');
      const c = ln && !hijo(ln, 'a:noFill') ? colorDe(hijo(ln, 'a:solidFill'), ctx.tema) : null;
      if (x && c) { const fl = hijo(sp, 'a:xfrm'); formas.push({ t: 'linea', caja: tr(x), color: c, ancho: EMU(attr(ln, 'w') || 12700), flipH: attr(fl, 'flipH') === '1', flipV: attr(fl, 'flipV') === '1' }); }
    } else if (n.n === 'mc:AlternateContent') {
      await leerArbol(hijo(n, 'mc:Fallback') || hijo(n, 'mc:Choice'), rels, ctx, formas, op, tr);
    }
  }
}

function cajaHeredada(ph, ctx) {
  if (!ph) return null; const tipo = attr(ph, 'type') || 'body', idx = attr(ph, 'idx');
  for (const p of [ctx.lay, ctx.mas]) { const d = buscarPh(p, tipo, idx); const x = d && xfrmDe(hijo(d.sp, 'p:spPr')); if (x) return x; }
  return null;
}

function forma(sp, ph, ctx, op) {
  const spPr = hijo(sp, 'p:spPr'); const tipo = ph ? attr(ph, 'type') || 'body' : null; const idx = ph ? attr(ph, 'idx') : null;
  const herencia = ph ? [buscarPh(ctx.lay, tipo, idx), buscarPh(ctx.mas, tipo, idx)].filter(Boolean) : [];
  const caja = xfrmDe(spPr) || herencia.map((d) => xfrmDe(hijo(d.sp, 'p:spPr'))).find(Boolean);
  if (!caja) return null;
  if (caja.rot && Math.abs(caja.rot) > 1) ctx.avisos.add('Las formas giradas se ponen derechas.');
  const geom = attr(hijo(spPr, 'a:prstGeom'), 'prst') || (hijo(spPr, 'a:custGeom') ? 'cust' : 'rect');
  if (!['rect', 'roundRect', 'ellipse', 'cust', 'snip1Rect', 'round2SameRect'].includes(geom)) ctx.avisos.add('Algunas formas (flechas, estrellas…) se dibujan como rectángulos.');
  let fondo = relleno(spPr, ctx.tema);
  const estilo = hijo(sp, 'p:style');
  if (fondo === undefined && estilo) fondo = colorDe(hijo(estilo, 'a:fillRef'), ctx.tema);
  if (fondo === undefined) for (const d of herencia) { const c = relleno(hijo(d.sp, 'p:spPr'), ctx.tema); if (c !== undefined) { fondo = c; break; } }
  const ln = hijo(spPr, 'a:ln');
  let borde = null;
  if (ln && !hijo(ln, 'a:noFill')) { const c = colorDe(hijo(ln, 'a:solidFill'), ctx.tema) || (estilo && colorDe(hijo(estilo, 'a:lnRef'), ctx.tema)); if (c) borde = { color: c, ancho: EMU(attr(ln, 'w') || 9525) }; }
  else if (!ln && estilo && geom !== 'cust' && !ph) { const c = colorDe(hijo(estilo, 'a:lnRef'), ctx.tema); if (c && Number(attr(hijo(estilo, 'a:lnRef'), 'idx')) > 0) borde = { color: c, ancho: 0.75 }; }
  const tx = hijo(sp, 'p:txBody');
  const texto = tx ? cuerpo(tx, tipo, herencia, ctx, estilo) : null;
  if (!fondo && !borde && !(texto && texto.parrafos.some((p) => p.runs.some((r) => r.texto?.trim())))) return null;
  return { t: 'forma', caja, geom, fondo: fondo || null, borde, texto, titulo: tipo === 'title' || tipo === 'ctrTitle' };
}

function tabla(tbl, ctx) {
  const anchos = hijos(hijo(tbl, 'a:tblGrid'), 'a:gridCol').map((g) => EMU(attr(g, 'w')));
  const tp = hijo(tbl, 'a:tblPr'); const primeraFila = attr(tp, 'firstRow') === '1'; const bandas = attr(tp, 'bandRow') === '1';
  const filas = hijos(tbl, 'a:tr').map((tr, i) => ({
    alto: EMU(attr(tr, 'h')),
    celdas: hijos(tr, 'a:tc').map((tc) => {
      if (attr(tc, 'hMerge') === '1' || attr(tc, 'vMerge') === '1') return { tapada: true };
      const tcPr = hijo(tc, 'a:tcPr');
      let fondo = relleno(tcPr, ctx.tema);
      if (fondo === undefined) fondo = primeraFila && i === 0 ? { hex: ctx.tema.color('accent1') || '4472C4', alfa: 1 } : bandas && i % 2 === 1 ? { hex: 'D9E2F3', alfa: 1 } : bandas ? { hex: 'E9EEF7', alfa: 1 } : null;
      const t = cuerpo(hijo(tc, 'a:txBody'), 'tabla', [], ctx);
      if (primeraFila && i === 0) for (const p of t.parrafos) for (const r of p.runs) { r.b ??= true; if (r.colorTema) r.color = 'FFFFFF'; }
      return { span: Number(attr(tc, 'gridSpan') || 1), filas: Number(attr(tc, 'rowSpan') || 1), fondo, texto: t };
    }),
  }));
  return { anchos, filas };
}

function estiloNivel(txStyles, clave, lvl) { return hijo(hijo(txStyles, clave), `a:lvl${lvl + 1}pPr`); }

function cuerpo(tx, tipo, herencia, ctx, estilo) {
  const bp = hijo(tx, 'a:bodyPr') || {}; const bpH = herencia.map((d) => hijo(hijo(d.sp, 'p:txBody'), 'a:bodyPr'));
  const ba = (k) => attr(bp, k) ?? bpH.map((b) => attr(b, k)).find((v) => v != null);
  const auto = hijo(bp, 'a:normAutofit');
  const escala = auto ? Number(attr(auto, 'fontScale') || 100000) / 100000 : 1;
  const reduccion = auto ? Number(attr(auto, 'lnSpcReduction') || 0) / 100000 : 0;
  const ins = (k, d) => EMU(ba(k) ?? d);
  const claveTx = tipo === 'title' || tipo === 'ctrTitle' ? 'p:titleStyle' : tipo && tipo !== 'tabla' && !['sldNum', 'dt', 'ftr'].includes(tipo) ? 'p:bodyStyle' : 'p:otherStyle';
  const colorTexto = estilo ? colorDe(hijo(estilo, 'a:fontRef'), ctx.tema) : undefined;
  const parrafos = [];
  for (const p of hijos(tx, 'a:p')) {
    const pPr = hijo(p, 'a:pPr'); const lvl = Number(attr(pPr, 'lvl') || 0);
    // Cadena de estilo del nivel: párrafo → lstStyle propio → marcadores heredados → txStyles del patrón.
    const cadena = [pPr, hijo(hijo(tx, 'a:lstStyle'), `a:lvl${lvl + 1}pPr`),
      ...herencia.map((d) => hijo(hijo(hijo(d.sp, 'p:txBody'), 'a:lstStyle'), `a:lvl${lvl + 1}pPr`)),
      tipo !== 'tabla' ? estiloNivel(ctx.mas?.txStyles, claveTx, lvl) : null].filter(Boolean);
    const de = (k) => cadena.map((n) => attr(n, k)).find((v) => v != null);
    const hijoDe = (k) => cadena.map((n) => hijo(n, k)).find(Boolean);
    const rDef = cadena.map((n) => hijo(n, 'a:defRPr')).filter(Boolean);
    const algn = de('algn');
    // Viñeta: la primera definición de la cadena manda (buNone, buChar o buAutoNum).
    const defBu = cadena.map((n) => hijo(n, 'a:buNone') || hijo(n, 'a:buChar') || hijo(n, 'a:buAutoNum')).find(Boolean);
    const bu = !defBu || defBu.n === 'a:buNone' ? null : defBu.n === 'a:buChar' ? attr(defBu, 'char') : '#';
    const lnSpc = hijo(hijoDe('a:lnSpc'), 'a:spcPct'); const spcAntes = hijoDe('a:spcBef'), spcDesp = hijoDe('a:spcAft');
    const espacio = (n, sz) => { if (!n) return 0; const pts = hijo(n, 'a:spcPts'), pct = hijo(n, 'a:spcPct'); return pts ? Number(attr(pts, 'val')) / 100 : pct ? Number(attr(pct, 'val')) / 100000 * sz : 0; };
    const runs = [];
    const base = (n) => {
      const r = {}; const fuentes = [n, ...rDef];
      const a = (k) => fuentes.map((x) => attr(x, k)).find((v) => v != null);
      const sz = a('sz'); r.sz = (sz ? Number(sz) / 100 : 18) * escala;
      const b = a('b'), i = a('i'), u = a('u'); if (b != null) r.b = b === '1' || b === 'true'; if (i != null) r.i = i === '1' || i === 'true'; if (u && u !== 'none') r.u = true;
      const c = fuentes.map((x) => colorDe(hijo(x, 'a:solidFill'), ctx.tema)).find(Boolean) || colorTexto;
      r.color = c ? c.hex : ctx.tema.color('tx1') || '000000'; if (!c) r.colorTema = true;
      const lat = fuentes.map((x) => attr(hijo(x, 'a:latin'), 'typeface')).find(Boolean);
      r.fuente = ctx.fuenteDe(lat || (claveTx === 'p:titleStyle' ? '+mj-lt' : '+mn-lt'));
      ctx.fuentes.add(r.fuente);
      const bl = a('baseline'); if (bl && Number(bl) > 0) r.sup = true; else if (bl && Number(bl) < 0) r.sub = true;
      if (a('cap') === 'all') r.mayus = true;
      return r;
    };
    for (const x of p.c) {
      if (x.n === 'a:r' || x.n === 'a:fld') {
        const r = base(hijo(x, 'a:rPr')); const t = buscar(x, 'a:t').map((n) => n.c.map((c) => c.t || '').join('')).join('');
        if (x.n === 'a:fld' && attr(x, 'type') === 'slidenum') r.campo = 'pagina';
        runs.push({ ...r, texto: t });
      } else if (x.n === 'a:br') runs.push({ ...base(hijo(x, 'a:rPr')), salto: true });
    }
    const marca = base(hijo(p, 'a:endParaRPr'));
    const sz = runs.find((r) => r.texto)?.sz || marca.sz;
    const vacio = !runs.some((r) => r.texto || r.salto);
    parrafos.push({
      runs: runs.length ? runs : [{ ...marca, texto: '' }], vacio,
      jc: algn === 'ctr' ? 'centro' : algn === 'r' ? 'derecha' : algn === 'just' || algn === 'dist' ? 'justificado' : 'izquierda',
      vineta: !vacio && bu ? (bu === '#' ? `${parrafos.filter((q) => q.nivel === lvl && q.vineta).length + 1}.` : bu.replace(/[\uf000-\uf0ff]/, '•')) : null,
      marL: EMU(de('marL') || 0), sangria: EMU(de('indent') || 0), nivel: lvl,
      linea: lnSpc ? Number(attr(lnSpc, 'val')) / 100000 - reduccion : 1 - reduccion,
      antes: espacio(spcAntes, sz), despues: espacio(spcDesp, sz),
    });
  }
  const anchor = ba('anchor');
  return { parrafos, ancla: anchor === 'ctr' ? 'horizon' : anchor === 'b' ? 'bottom' : 'top', ins: { l: ins('lIns', 91440), r: ins('rIns', 91440), t: ins('tIns', 45720), b: ins('bIns', 45720) }, ajustar: ba('wrap') !== 'none' };
}
