// Lector propio de .docx (ADR-023, revisado): formato directo y estilos → representación intermedia (RI)
// que typst.js convierte en Typst. Lo que no reproduce se anota en `avisos` para decírselo al usuario.
// Unidades de Word: twips (1/20 pt), medios puntos en w:sz, EMU en dibujos (12700 por pt).
import { leerXml, hijo, hijos, attr, buscar, texto } from './xml.js';

const TW = (v, d = 0) => (v == null || v === '' ? d : Number(v) / 20);
const EMU = (v) => Number(v || 0) / 12700;
const SI = (n) => { if (!n) return undefined; const v = attr(n, 'w:val'); return !(v === '0' || v === 'false' || v === 'none' || v === 'off'); };

/** Paquete abierto: { texto(nombre), bytes(nombre), existe(nombre) } sobre las entradas de readZip. */
export async function abrirPaquete(entradas) {
  const mapa = new Map(entradas.map((e) => [e.name.replace(/^\//, ''), e]));
  const cache = new Map();
  const bytes = async (n) => { const e = mapa.get(n.replace(/^\//, '')); if (!e) return null; if (!cache.has(n)) cache.set(n, new Uint8Array(await (await e.blob()).arrayBuffer())); return cache.get(n); };
  return { existe: (n) => mapa.has(n.replace(/^\//, '')), nombres: () => [...mapa.keys()], bytes, texto: async (n) => { const b = await bytes(n); return b ? new TextDecoder().decode(b) : ''; } };
}

/** Relaciones de una parte: { rId: destino absoluto }. */
export async function relaciones(pq, parte) {
  const dir = parte.slice(0, parte.lastIndexOf('/') + 1), base = parte.slice(parte.lastIndexOf('/') + 1);
  const x = await pq.texto(`${dir}_rels/${base}.rels`); const out = {};
  if (!x) return out;
  for (const r of hijos(leerXml(x), 'Relationship')) {
    const t = r.a.Target; if (r.a.TargetMode === 'External') { out[r.a.Id] = { externo: t }; continue; }
    out[r.a.Id] = t.startsWith('/') ? t.slice(1) : normalizar(dir + t);
  }
  return out;
}
const normalizar = (p) => { const o = []; for (const s of p.split('/')) { if (s === '..') o.pop(); else if (s && s !== '.') o.push(s); } return o.join('/'); };

// ---------- propiedades ----------
function leerRPr(n, tema) {
  const r = {}; if (!n) return r;
  for (const x of n.c) {
    switch (x.n) {
      case 'w:b': r.b = SI(x); break;
      case 'w:i': r.i = SI(x); break;
      case 'w:u': r.u = attr(x, 'w:val') !== 'none'; break;
      case 'w:strike': case 'w:dstrike': r.tachado = SI(x); break;
      case 'w:sz': r.sz = Number(attr(x, 'w:val')) / 2; break;
      case 'w:color': { const v = attr(x, 'w:val'); if (/^[0-9a-f]{6}$/i.test(v)) r.color = v.toUpperCase(); else if (v === 'auto') r.color = null; break; }
      case 'w:highlight': { const v = attr(x, 'w:val'); if (v && v !== 'none') r.resaltado = RESALTADO[v] || 'FFFF00'; break; }
      case 'w:shd': { const v = attr(x, 'w:fill'); if (/^[0-9a-f]{6}$/i.test(v || '')) r.resaltado = v.toUpperCase(); break; }
      case 'w:vertAlign': { const v = attr(x, 'w:val'); r.sup = v === 'superscript'; r.sub = v === 'subscript'; break; }
      case 'w:caps': r.mayus = SI(x); break;
      case 'w:smallCaps': r.versalitas = SI(x); break;
      case 'w:vanish': r.oculto = SI(x); break;
      case 'w:rFonts': {
        const f = attr(x, 'w:ascii') || attr(x, 'w:hAnsi'); const ft = attr(x, 'w:asciiTheme') || attr(x, 'w:hAnsiTheme');
        if (f) r.fuente = f; else if (ft && tema) r.fuente = /major/.test(ft) ? tema.mayor : tema.menor;
        break;
      }
      default:
    }
  }
  return r;
}
const RESALTADO = { yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000', white: 'FFFFFF' };

function leerPPr(n) {
  const p = {}; if (!n) return p;
  for (const x of n.c) {
    switch (x.n) {
      case 'w:jc': { const v = attr(x, 'w:val'); p.jc = v === 'both' || v === 'distribute' ? 'justificado' : v === 'center' ? 'centro' : v === 'right' || v === 'end' ? 'derecha' : 'izquierda'; break; }
      case 'w:spacing': {
        if (attr(x, 'w:before') != null) p.antes = TW(attr(x, 'w:before'));
        if (attr(x, 'w:after') != null) p.despues = TW(attr(x, 'w:after'));
        if (attr(x, 'w:beforeAutospacing') === '1') p.antes = 14; if (attr(x, 'w:afterAutospacing') === '1') p.despues = 14;
        if (attr(x, 'w:line') != null) { p.linea = Number(attr(x, 'w:line')); p.reglaLinea = attr(x, 'w:lineRule') || 'auto'; }
        break;
      }
      case 'w:ind': {
        const izq = attr(x, 'w:left') ?? attr(x, 'w:start'), der = attr(x, 'w:right') ?? attr(x, 'w:end');
        if (izq != null) p.izq = TW(izq); if (der != null) p.der = TW(der);
        if (attr(x, 'w:firstLine') != null) { p.primera = TW(attr(x, 'w:firstLine')); p.colgante = 0; }
        if (attr(x, 'w:hanging') != null) { p.colgante = TW(attr(x, 'w:hanging')); p.primera = 0; }
        break;
      }
      case 'w:numPr': { const il = hijo(x, 'w:ilvl'), id = hijo(x, 'w:numId'); p.num = { nivel: Number(attr(il, 'w:val') || 0), id: attr(id, 'w:val') }; break; }
      case 'w:pageBreakBefore': p.saltoAntes = SI(x); break;
      case 'w:contextualSpacing': p.contextual = SI(x); break;
      case 'w:keepNext': p.conSiguiente = SI(x); break;
      case 'w:pBdr': { const t = hijo(x, 'w:top'), b = hijo(x, 'w:bottom'); p.borde = { arriba: borde(t), abajo: borde(b) }; break; }
      case 'w:shd': { const v = attr(x, 'w:fill'); if (/^[0-9a-f]{6}$/i.test(v || '')) p.fondo = v.toUpperCase(); break; }
      case 'w:pStyle': p.estilo = attr(x, 'w:val'); break;
      case 'w:outlineLvl': p.nivelEsquema = Number(attr(x, 'w:val')); break;
      default:
    }
  }
  return p;
}
const borde = (n) => { if (!n || attr(n, 'w:val') === 'none' || attr(n, 'w:val') === 'nil') return null; const c = attr(n, 'w:color'); return { ancho: Math.max(0.25, Number(attr(n, 'w:sz') || 4) / 8), color: /^[0-9a-f]{6}$/i.test(c || '') ? c.toUpperCase() : '000000' }; };

// ---------- estilos, tema y numeración ----------
async function leerTema(pq, rels) {
  const parte = Object.values(rels).find((t) => typeof t === 'string' && /theme\/theme\d*\.xml$/.test(t)) || 'word/theme/theme1.xml';
  const x = await pq.texto(parte); if (!x) return { mayor: 'Calibri Light', menor: 'Calibri' };
  const raiz = leerXml(x); const fs = buscar(raiz, 'a:fontScheme')[0];
  const lat = (n) => attr(hijo(hijo(fs, n), 'a:latin'), 'typeface');
  return { mayor: lat('a:majorFont') || 'Calibri Light', menor: lat('a:minorFont') || 'Calibri' };
}

async function leerEstilos(pq, tema) {
  const x = await pq.texto('word/styles.xml'); const est = {}; const def = { r: { sz: 10, fuente: 'Times New Roman' }, p: {} };
  if (!x) return { est, def, porDefecto: {} };
  const raiz = leerXml(x);
  const dd = hijo(raiz, 'w:docDefaults');
  Object.assign(def.r, leerRPr(hijo(hijo(dd, 'w:rPrDefault'), 'w:rPr'), tema));
  Object.assign(def.p, leerPPr(hijo(hijo(dd, 'w:pPrDefault'), 'w:pPr')));
  const porDefecto = {};
  for (const s of hijos(raiz, 'w:style')) {
    const id = attr(s, 'w:styleId'); const tipo = attr(s, 'w:type');
    est[id] = { tipo, base: attr(hijo(s, 'w:basedOn'), 'w:val'), nombre: attr(hijo(s, 'w:name'), 'w:val') || id, p: leerPPr(hijo(s, 'w:pPr')), r: leerRPr(hijo(s, 'w:rPr'), tema), tabla: tipo === 'table' ? hijo(s, 'w:tblPr') : null };
    if (attr(s, 'w:default') === '1') porDefecto[tipo] = id;
  }
  return { est, def, porDefecto };
}
/** Propiedades resueltas de un estilo (con su cadena basedOn), sin ciclos. */
function resolver(estilos, id, clave, vistos = new Set()) {
  const s = estilos.est[id]; if (!s || vistos.has(id)) return {};
  vistos.add(id);
  return { ...resolver(estilos, s.base, clave, vistos), ...s[clave] };
}

async function leerNumeracion(pq) {
  const x = await pq.texto('word/numbering.xml'); const abs = {}, nums = {};
  if (!x) return { abs, nums };
  const raiz = leerXml(x);
  for (const a of hijos(raiz, 'w:abstractNum')) {
    const niveles = {};
    for (const l of hijos(a, 'w:lvl')) {
      niveles[attr(l, 'w:ilvl')] = { fmt: attr(hijo(l, 'w:numFmt'), 'w:val') || 'decimal', texto: attr(hijo(l, 'w:lvlText'), 'w:val') ?? '%1.', inicio: Number(attr(hijo(l, 'w:start'), 'w:val') || 1), p: leerPPr(hijo(l, 'w:pPr')), r: leerRPr(hijo(l, 'w:rPr')) };
    }
    abs[attr(a, 'w:abstractNumId')] = niveles;
  }
  for (const n of hijos(raiz, 'w:num')) {
    const ov = {}; for (const o of hijos(n, 'w:lvlOverride')) { const s = hijo(o, 'w:startOverride'); if (s) ov[attr(o, 'w:ilvl')] = Number(attr(s, 'w:val')); }
    nums[attr(n, 'w:numId')] = { abs: attr(hijo(n, 'w:abstractNumId'), 'w:val'), inicio: ov };
  }
  return { abs, nums };
}
const ROMANO = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const romano = (n) => { let s = ''; for (const [v, r] of ROMANO) while (n >= v) { s += r; n -= v; } return s; };
const letra = (n) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
function formatear(n, fmt) {
  switch (fmt) {
    case 'lowerLetter': return letra(n); case 'upperLetter': return letra(n).toUpperCase();
    case 'lowerRoman': return romano(n); case 'upperRoman': return romano(n).toUpperCase();
    case 'decimalZero': return String(n).padStart(2, '0'); case 'none': return '';
    default: return String(n);
  }
}
// Viñetas de Symbol/Wingdings (fuentes privadas) → caracteres Unicode que tienen las fuentes libres.
const VINETA = { '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '➢', '\uf0fc': '✓', '\uf076': '❖', '\uf0a8': '◦', o: '◦', '\uf06e': '▪', '\uf075': '◆', '§': '▪', '·': '•' };

// ---------- documento ----------
/** docx → RI. `pq` viene de abrirPaquete. */
export async function leerDocx(pq) {
  const avisos = new Set(); const fuentes = new Set(); const imagenes = {};
  const parte = 'word/document.xml';
  if (!pq.existe(parte)) throw Object.assign(new Error('No es un documento de Word (.docx): falta word/document.xml.'), { code: 'OFFICE_NO_DOCX' });
  const rels = await relaciones(pq, parte);
  const tema = await leerTema(pq, rels);
  const estilos = await leerEstilos(pq, tema);
  const numeracion = await leerNumeracion(pq);
  const doc = leerXml(await pq.texto(parte));
  const cuerpo = hijo(doc, 'w:body');
  if (!cuerpo) throw Object.assign(new Error('El documento está vacío o dañado.'), { code: 'OFFICE_DANADO' });
  const contadores = {}; let nImg = 0;
  const estiloParrafoDef = estilos.porDefecto.paragraph || 'Normal';
  const rDef = { ...estilos.def.r, ...resolver(estilos, estiloParrafoDef, 'r') };
  fuentes.add(rDef.fuente);

  const ctx = { pq, rels, estilos, numeracion, contadores, avisos, fuentes, imagenes, tema, sig: () => `img-${++nImg}` };
  const bloques = await leerBloques(cuerpo.c, ctx);
  const sect = hijo(cuerpo, 'w:sectPr');
  const pagina = leerSeccion(sect);
  const cabecera = await cabeceraPie(sect, 'w:headerReference', ctx), pie = await cabeceraPie(sect, 'w:footerReference', ctx);
  if (buscar(cuerpo, 'w:sectPr').length > 1) avisos.add('El documento cambia de tamaño de página o de columnas a mitad: se usa el de la última sección.');
  return { tipo: 'docx', pagina, bloques, cabecera, pie, base: { fuente: rDef.fuente, sz: rDef.sz || 11, color: rDef.color }, imagenes, fuentes: [...fuentes].filter(Boolean), avisos: [...avisos] };
}

function leerSeccion(s) {
  const pg = hijo(s, 'w:pgSz'), m = hijo(s, 'w:pgMar'), cols = hijo(s, 'w:cols');
  let w = TW(attr(pg, 'w:w'), 612), h = TW(attr(pg, 'w:h'), 792);
  if (attr(pg, 'w:orient') === 'landscape' && w < h) [w, h] = [h, w];
  return { w, h, arriba: TW(attr(m, 'w:top'), 72), abajo: TW(attr(m, 'w:bottom'), 72), izq: TW(attr(m, 'w:left'), 72), der: TW(attr(m, 'w:right'), 72),
    cabecera: TW(attr(m, 'w:header'), 36), pie: TW(attr(m, 'w:footer'), 36), columnas: Number(attr(cols, 'w:num') || 1) };
}

async function cabeceraPie(sect, ref, ctx) {
  const r = hijos(sect, ref).find((x) => attr(x, 'w:type') === 'default') || hijos(sect, ref)[0];
  const destino = r && ctx.rels[attr(r, 'r:id')]; if (!destino || typeof destino !== 'string') return null;
  const x = await ctx.pq.texto(destino); if (!x) return null;
  const sub = { ...ctx, rels: await relaciones(ctx.pq, destino) };
  const bl = await leerBloques(leerXml(x).c, sub, { enCabecera: true });
  return bl.some((b) => b.t !== 'p' || b.runs.some((u) => u.texto?.trim() || u.campo || u.img)) ? bl : null;
}

async function leerBloques(nodos, ctx, op = {}) {
  const out = [];
  for (const n of nodos) {
    if (n.n === 'w:p') out.push(...(await leerParrafo(n, ctx, op)));
    else if (n.n === 'w:tbl') out.push(await leerTabla(n, ctx));
    else if (n.n === 'w:sdt') out.push(...(await leerBloques(hijo(n, 'w:sdtContent')?.c || [], ctx, op)));
    else if (n.n === 'w:customXml' || n.n === 'w:ins' || n.n === 'w:smartTag') out.push(...(await leerBloques(n.c, ctx, op)));
    else if (n.n === 'm:oMathPara') { ctx.avisos.add('Las ecuaciones de Word salen como texto, sin su formato matemático.'); out.push({ t: 'p', p: { jc: 'centro' }, runs: [{ texto: texto(n), i: true }] }); }
  }
  return out;
}

async function leerParrafo(n, ctx, op) {
  const { estilos } = ctx;
  const pprN = hijo(n, 'w:pPr'); const pdir = leerPPr(pprN);
  const sid = pdir.estilo || estilos.porDefecto.paragraph || 'Normal';
  const p = { ...estilos.def.p, ...resolver(estilos, sid, 'p'), ...pdir };
  const rBase = { ...estilos.def.r, ...resolver(estilos, sid, 'r') };
  const nombreEstilo = (estilos.est[sid]?.nombre || '').toLowerCase();
  const nivelTitulo = /^heading (\d)$/.exec(nombreEstilo)?.[1] || (/^title$/.test(nombreEstilo) ? 0 : null);
  // Numeración: la del párrafo o la de su estilo.
  let marcador = null;
  if (p.num && p.num.id && p.num.id !== '0') {
    const def = ctx.numeracion.nums[p.num.id]; const niveles = def && ctx.numeracion.abs[def.abs]; const lv = niveles?.[p.num.nivel];
    if (lv) {
      Object.assign(p, { ...lv.p, ...pdir, num: p.num });
      const clave = def.abs; const cont = (ctx.contadores[clave] ||= {});
      for (const k of Object.keys(cont)) if (Number(k) > p.num.nivel) delete cont[k];
      cont[p.num.nivel] = (cont[p.num.nivel] ?? ((def.inicio[p.num.nivel] ?? lv.inicio) - 1)) + 1;
      let t = lv.fmt === 'bullet' ? (VINETA[lv.texto] || lv.texto || '•') : lv.texto.replace(/%(\d)/g, (_, d) => { const L = Number(d) - 1; const l2 = niveles[L]; return formatear(cont[L] ?? l2?.inicio ?? 1, l2?.fmt || 'decimal'); });
      if (lv.fmt === 'bullet' && /[\uf000-\uf0ff]/.test(t)) t = '•';
      marcador = { texto: t, r: { ...rBase, ...lv.r } };
      if (marcador.r.fuente && /symbol|wingdings/i.test(marcador.r.fuente)) delete marcador.r.fuente;
    }
  }
  const salida = []; let runs = [];
  const cerrar = (forzar) => { if (runs.length || forzar) salida.push({ t: 'p', p, runs, marcador, titulo: nivelTitulo }); runs = []; marcador = null; };
  if (p.saltoAntes) salida.push({ t: 'salto' });
  const marcaParrafo = leerRPr(hijo(pprN, 'w:rPr'), ctx.tema);
  const enRuns = async (nodos, rEstiloEnlace) => {
    for (const x of nodos) {
      if (x.n === 'w:r') await leerRun(x, rBase, rEstiloEnlace);
      else if (x.n === 'w:hyperlink') await enRuns(x.c, { u: true, color: '0563C1' });
      else if (['w:ins', 'w:smartTag', 'w:customXml', 'w:fldSimple', 'w:bdo', 'w:dir'].includes(x.n)) {
        if (x.n === 'w:fldSimple' && /\bPAGE\b/.test(attr(x, 'w:instr') || '')) { runs.push({ campo: 'pagina', ...rBase }); continue; }
        if (x.n === 'w:fldSimple' && /\bNUMPAGES\b/.test(attr(x, 'w:instr') || '')) { runs.push({ campo: 'total', ...rBase }); continue; }
        await enRuns(x.c, rEstiloEnlace);
      } else if (x.n === 'w:sdt') await enRuns(hijo(x, 'w:sdtContent')?.c || [], rEstiloEnlace);
      else if (x.n === 'm:oMath') { ctx.avisos.add('Las ecuaciones de Word salen como texto, sin su formato matemático.'); runs.push({ ...rBase, texto: texto(x), i: true }); }
    }
  };
  let campo = null; // códigos de campo complejos: PAGE / NUMPAGES
  const leerRun = async (r, base, extra) => {
    const rprN = hijo(r, 'w:rPr'); const rsid = attr(hijo(rprN, 'w:rStyle'), 'w:val');
    const rp = { ...base, ...resolver(ctx.estilos, rsid, 'r'), ...(extra || {}), ...leerRPr(rprN, ctx.tema) };
    if (rp.oculto) return;
    if (rp.fuente) ctx.fuentes.add(rp.fuente);
    for (const x of r.c) {
      switch (x.n) {
        case 'w:fldChar': { const t = attr(x, 'w:fldCharType'); if (t === 'begin') campo = { instr: '' }; else if (t === 'separate' && campo) { campo.sep = true; if (/\bNUMPAGES\b/.test(campo.instr)) runs.push({ ...rp, campo: 'total' }); else if (/\bPAGE\b/.test(campo.instr)) runs.push({ ...rp, campo: 'pagina' }); } else if (t === 'end') campo = null; break; }
        case 'w:instrText': if (campo) campo.instr += texto(x); break;
        case 'w:t': if (campo?.sep && /\b(NUM)?PAGES?\b/.test(campo.instr)) break; poner(rp, texto(x)); break;
        case 'w:tab': poner(rp, '\t'); break;
        case 'w:br': if (attr(x, 'w:type') === 'page') { cerrar(false); salida.push({ t: 'salto' }); } else if (attr(x, 'w:type') !== 'column') runs.push({ ...rp, salto: true }); break;
        case 'w:cr': runs.push({ ...rp, salto: true }); break;
        case 'w:noBreakHyphen': poner(rp, '\u2011'); break;
        case 'w:softHyphen': poner(rp, '\u00ad'); break;
        case 'w:sym': { const c = attr(x, 'w:char'); if (c) { const ch = String.fromCharCode(parseInt(c, 16)); poner(rp, VINETA[ch] || (ch >= '\uf000' ? '•' : ch)); } break; }
        case 'w:drawing': await dibujo(x, rp); break;
        case 'w:pict': await vml(x, rp); break;
        case 'mc:AlternateContent': { const ch = hijo(x, 'mc:Choice'); const dr = ch && buscar(ch, 'w:drawing')[0]; if (dr) await dibujo(dr, rp); else { const fb = hijo(x, 'mc:Fallback'); const pc = fb && buscar(fb, 'w:pict')[0]; if (pc) await vml(pc, rp); } break; }
        case 'w:footnoteReference': case 'w:endnoteReference': ctx.avisos.add('Las notas al pie no se incluyen todavía: solo queda su número.'); poner({ ...rp, sup: true }, '*'); break;
        case 'w:object': ctx.avisos.add('Hay objetos incrustados (OLE) que no se pueden mostrar.'); break;
        default:
      }
    }
  };
  const poner = (rp, t) => { if (!t) return; const u = runs[runs.length - 1]; if (u && !u.img && !u.salto && !u.campo && mismo(u, rp)) u.texto += t; else runs.push({ ...rp, texto: t }); };
  const dibujo = async (d, rp) => {
    const cont = hijo(d, 'wp:inline') || hijo(d, 'wp:anchor');
    const ext = hijo(cont, 'wp:extent'); const w = EMU(attr(ext, 'cx')), h = EMU(attr(ext, 'cy'));
    const blip = buscar(d, 'a:blip')[0];
    if (blip) { await ponerImagen(attr(blip, 'r:embed'), w, h, rp, cont?.n === 'wp:anchor'); return; }
    const caja = buscar(d, 'w:txbxContent')[0];
    if (caja) { ctx.avisos.add('Los cuadros de texto se ponen como párrafos normales, en su sitio del texto.'); cerrar(false); salida.push(...(await leerBloques(caja.c, ctx, op))); return; }
    if (buscar(d, 'c:chart').length) ctx.avisos.add('Los gráficos de Word no se pueden dibujar: se omiten.');
    else if (buscar(d, 'dgm:relIds').length) ctx.avisos.add('Los SmartArt no se pueden dibujar: se omiten.');
    else ctx.avisos.add('Hay formas o dibujos de Word que se omiten.');
  };
  const vml = async (pc, rp) => {
    const im = buscar(pc, 'v:imagedata')[0]; const sh = buscar(pc, 'v:shape')[0];
    if (!im) { const caja = buscar(pc, 'w:txbxContent')[0]; if (caja) { ctx.avisos.add('Los cuadros de texto se ponen como párrafos normales, en su sitio del texto.'); cerrar(false); salida.push(...(await leerBloques(caja.c, ctx, op))); } return; }
    const st = attr(sh, 'style') || ''; const med = (k) => { const m = new RegExp(`${k}:([\\d.]+)(pt|in|px)?`).exec(st); return m ? Number(m[1]) * (m[2] === 'in' ? 72 : m[2] === 'px' ? 0.75 : 1) : 0; };
    await ponerImagen(attr(im, 'r:id'), med('width'), med('height'), rp, /position:absolute/.test(st));
  };
  const ponerImagen = async (rid, w, h, rp, flotante) => {
    const destino = ctx.rels[rid]; if (typeof destino !== 'string') return;
    const datos = await ctx.pq.bytes(destino); if (!datos) return;
    const ext = destino.split('.').pop().toLowerCase();
    if (!['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) { ctx.avisos.add(`Hay imágenes en formato ${ext.toUpperCase()} (de Windows) que no se pueden mostrar.`); return; }
    if (flotante) ctx.avisos.add('Las imágenes «flotantes» (con ajuste de texto) se ponen en línea, donde están ancladas.');
    const id = ctx.sig(); ctx.imagenes[id] = { datos, ext: ext === 'jpeg' ? 'jpg' : ext };
    runs.push({ ...rp, img: id, w, h });
  };
  await enRuns(n.c);
  if (!salida.length || runs.length || salida[salida.length - 1].t === 'salto') {
    if (!runs.length) runs.push({ ...rBase, ...marcaParrafo, texto: '' });
    cerrar(true);
  }
  for (const s of salida) if (s.t === 'p') s.rMarca = { ...rBase, ...marcaParrafo };
  return salida;
}
const CLAVES = ['b', 'i', 'u', 'tachado', 'sz', 'color', 'resaltado', 'sup', 'sub', 'mayus', 'versalitas', 'fuente'];
const mismo = (a, b) => CLAVES.every((k) => (a[k] ?? null) === (b[k] ?? null));

async function leerTabla(n, ctx) {
  const tblPr = hijo(n, 'w:tblPr');
  const sid = attr(hijo(tblPr, 'w:tblStyle'), 'w:val');
  const estiloT = ctx.estilos.est[sid]?.tabla;
  const bordes = hijo(tblPr, 'w:tblBorders') || hijo(estiloT, 'w:tblBorders');
  const conBordes = bordes ? ['w:top', 'w:insideH', 'w:insideV', 'w:left', 'w:start'].some((k) => borde(hijo(bordes, k))) : false;
  const anchos = hijos(hijo(n, 'w:tblGrid'), 'w:gridCol').map((g) => TW(attr(g, 'w:w')));
  const jc = attr(hijo(tblPr, 'w:jc'), 'w:val');
  const filas = []; const abiertas = {}; // columna → celda que se fusiona verticalmente
  for (const tr of hijos(n, 'w:tr')) {
    const fila = []; let col = 0;
    const cab = SI(hijo(hijo(tr, 'w:trPr'), 'w:tblHeader'));
    for (const tc of hijos(tr, 'w:tc')) {
      const tcPr = hijo(tc, 'w:tcPr');
      const span = Number(attr(hijo(tcPr, 'w:gridSpan'), 'w:val') || 1);
      const vm = hijo(tcPr, 'w:vMerge');
      if (vm && attr(vm, 'w:val') !== 'restart') { const c = abiertas[col]; if (c) c.filas++; col += span; continue; }
      const fondo = attr(hijo(tcPr, 'w:shd'), 'w:fill');
      const celda = { col, span, filas: 1, fondo: /^[0-9a-f]{6}$/i.test(fondo || '') ? fondo.toUpperCase() : null, valign: attr(hijo(tcPr, 'w:vAlign'), 'w:val'), bloques: await leerBloques(tc.c, ctx) };
      if (vm) abiertas[col] = celda; else delete abiertas[col];
      fila.push(celda); col += span;
    }
    filas.push({ celdas: fila, cabecera: cab });
  }
  const ncol = Math.max(anchos.length, ...filas.map((f) => f.celdas.reduce((s, c) => Math.max(s, c.col + c.span), 0)));
  return { t: 'tabla', anchos: anchos.length >= ncol ? anchos : [...anchos, ...Array(ncol - anchos.length).fill(0)], filas, bordes: conBordes, jc };
}
