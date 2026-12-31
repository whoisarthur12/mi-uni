// Diagrama de flujo desde texto (CONTEXT §9.13, ADR-020). Acepta un subconjunto de la sintaxis de Mermaid
// («A[Inicio] --> B{¿Hay datos?}», «B -->|Sí| C», «-.->», «==>», «---») y también texto llano («Inicio -> Leer datos»).
// Maquetación por capas (Sugiyama simplificado): ciclos invertidos, capas por camino más largo, nodos ficticios en las
// aristas largas, orden por baricentros y aristas curvas con su punta. Puro: devuelve figuras (dibujo.js).
import { medir, partirLineas } from '../comun/helvetica.js';
import { TEMAS, punta } from './dibujo.js';

export const MAX_NODOS = 150;
const FORMAS = [[/^\(\((.*)\)\)$/s, 'circulo'], [/^\(\[(.*)\]\)$/s, 'estadio'], [/^\[\[(.*)\]\]$/s, 'subrutina'], [/^\[\/(.*)\/\]$/s, 'datos'], [/^\[(.*)\]$/s, 'caja'], [/^\((.*)\)$/s, 'redondeada'], [/^\{(.*)\}$/s, 'rombo']];
const FLECHAS = [
  [/^\s*--\s+([^-|>][^>]*?)\s+-->\s*/, 'normal', true], [/^\s*-\.+->\s*/, 'punteada'], [/^\s*={2,}>\s*/, 'gruesa'], [/^\s*-{2,}>\s*/, 'normal'],
  [/^\s*-{3,}\s*/, 'linea'], [/^\s*->\s*/, 'normal'], [/^\s*→\s*/, 'normal'],
];
const ETIQ = /^\|([^|]*)\|\s*/;
const quitarComillas = (t) => t.trim().replace(/^"(.*)"$/s, '$1').replace(/^«(.*)»$/s, '$1').trim();

/** Parte una línea en [nodo, flecha, nodo, flecha, …] sin cortar dentro de [ ] ( ) { } ni de comillas. */
function trozos(linea) {
  const out = []; let actual = '', prof = 0, comillas = false;
  for (let i = 0; i < linea.length;) {
    const c = linea[i];
    if (c === '"') comillas = !comillas;
    if (!comillas) { if ('[({'.includes(c)) prof++; else if (')]}'.includes(c)) prof = Math.max(0, prof - 1); }
    if (!comillas && prof === 0) {
      let hecho = false;
      for (const [re, estilo, conTexto] of FLECHAS) {
        const m = linea.slice(i).match(re); if (!m) continue;
        let texto = conTexto ? m[1] : ''; let largo = m[0].length;
        const e = linea.slice(i + largo).match(ETIQ); if (e) { texto = e[1]; largo += e[0].length; }
        out.push(actual.trim(), { estilo, texto: quitarComillas(texto) }); actual = ''; i += largo; hecho = true; break;
      }
      if (hecho) continue;
    }
    actual += c; i++;
  }
  out.push(actual.trim()); return out;
}

/**
 * @returns {{ direccion: 'TD'|'LR', nodos: [{ id, texto, forma }], aristas: [{ de, a, texto, estilo }], errores: [{ linea, texto }] }}
 */
export function leerFlujo(texto) {
  const nodos = new Map(), aristas = [], errores = []; let direccion = 'TD';
  const nodo = (tok, n) => {
    const t = tok.trim(); if (!t) return null;
    const m = t.match(/^([A-Za-z_][\w-]*)\s*([[({].*)$/s);
    if (m) {
      const forma = FORMAS.find(([re]) => re.test(m[2])); if (!forma) { errores.push({ linea: n, texto: `No entiendo la forma de «${t}».` }); return null; }
      const texto = quitarComillas(m[2].match(forma[0])[1]) || m[1];
      const prev = nodos.get(m[1]); if (prev) Object.assign(prev, { texto, forma: forma[1] }); else nodos.set(m[1], { id: m[1], texto, forma: forma[1] });
      return m[1];
    }
    // Un identificador suelto («A») o un texto llano («Leer los datos»): el texto es su propio id.
    const id = /^[A-Za-z_][\w-]*$/.test(t) ? t : `«${quitarComillas(t).toLowerCase()}»`;
    if (!nodos.has(id)) nodos.set(id, { id, texto: quitarComillas(t), forma: /^¿.*\?$/.test(quitarComillas(t)) ? 'rombo' : 'caja' });
    return id;
  };
  const lineas = String(texto).split(/\r?\n/);
  lineas.forEach((bruta, k) => {
    const n = k + 1; const sinComentario = bruta.replace(/%%.*$/, '').trim(); if (!sinComentario) return;
    const cab = sinComentario.match(/^(?:flowchart|graph|diagrama)\b\s*(TD|TB|LR|RL|BT)?\s*;?$/i);
    if (cab) { direccion = /LR|RL/i.test(cab[1] || '') ? 'LR' : 'TD'; return; }
    const dir = sinComentario.match(/^direcci[oó]n\s*:\s*(horizontal|vertical)$/i); if (dir) { direccion = /horizontal/i.test(dir[1]) ? 'LR' : 'TD'; return; }
    if (/^(classDef|class|style|linkStyle|click|subgraph|end)\b/.test(sinComentario)) { errores.push({ linea: n, texto: `«${sinComentario.split(/\s/)[0]}» no se admite (se ignora).` }); return; }
    for (const parte of sinComentario.split(/;\s*/).filter(Boolean)) {
      const t = trozos(parte);
      if (t.length === 1) { nodo(t[0], n); continue; }
      for (let i = 0; i + 2 < t.length; i += 2) {
        const a = nodo(t[i], n), b = nodo(t[i + 2], n);
        if (!a || !b) { if (!t[i] || !t[i + 2]) errores.push({ linea: n, texto: 'A la flecha le falta un extremo.' }); continue; }
        aristas.push({ de: a, a: b, texto: t[i + 1].texto, estilo: t[i + 1].estilo });
      }
    }
  });
  if (nodos.size > MAX_NODOS) errores.push({ linea: 0, texto: `Hay ${nodos.size} pasos: el diagrama admite hasta ${MAX_NODOS}.` });
  return { direccion, nodos: [...nodos.values()].slice(0, MAX_NODOS), aristas: aristas.filter((x) => nodos.has(x.de) && nodos.has(x.a)), errores };
}

/** Maqueta y figuras. @returns {{ W, H, figs, nodos: n, aristas: n }} */
export function maquetarFlujo(g, { tema = 'claro', tam = 15 } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const LR = g.direccion === 'LR';
  const idx = new Map(g.nodos.map((n, i) => [n.id, i])); const N = g.nodos.length;
  // ---------- Tamaños ----------
  const caj = g.nodos.map((n) => {
    const lineas = partirLineas(n.texto, tam, n.forma === 'rombo' ? 150 : 180); const tw = Math.max(...lineas.map((l) => medir(l, tam))); const th = lineas.length * tam * 1.25;
    let w = tw + 28, h = th + 18;
    if (n.forma === 'rombo') { w = tw * 1.6 + 30; h = th * 1.6 + 34; }
    if (n.forma === 'circulo') { w = h = Math.max(tw + 30, th + 30); }
    if (n.forma === 'estadio') w += h * 0.4;
    if (n.forma === 'datos') w += 24; // la inclinación del paralelogramo
    return { lineas, w: Math.max(w, 56), h: Math.max(h, 40) };
  });
  // ---------- Ciclos: DFS; la arista hacia un nodo en la pila se invierte para las capas ----------
  const ady = Array.from({ length: N }, () => []); g.aristas.forEach((e, k) => ady[idx.get(e.de)].push(k));
  const inv = new Set(), estado = new Array(N).fill(0);
  const dfs = (v) => { estado[v] = 1; for (const k of ady[v]) { const w = idx.get(g.aristas[k].a); if (w === v) { inv.add(k); continue; } if (estado[w] === 1) inv.add(k); else if (!estado[w]) dfs(w); } estado[v] = 2; };
  for (let v = 0; v < N; v++) if (!estado[v]) dfs(v);
  const dag = g.aristas.map((e, k) => (inv.has(k) ? { u: idx.get(e.a), v: idx.get(e.de), k } : { u: idx.get(e.de), v: idx.get(e.a), k })).filter((e) => e.u !== e.v);
  // ---------- Capas: camino más largo (Kahn) ----------
  const capa = new Array(N).fill(0), entra = new Array(N).fill(0); for (const e of dag) entra[e.v]++;
  const cola = []; for (let v = 0; v < N; v++) if (!entra[v]) cola.push(v);
  const sal = Array.from({ length: N }, () => []); for (const e of dag) sal[e.u].push(e);
  while (cola.length) { const u = cola.shift(); for (const e of sal[u]) { capa[e.v] = Math.max(capa[e.v], capa[u] + 1); if (!--entra[e.v]) cola.push(e.v); } }
  // ---------- Nodos ficticios en aristas largas ----------
  const V = caj.map((c, i) => ({ i, capa: capa[i], w: c.w, h: c.h, ficticio: false }));
  const tramos = []; // por arista del DAG: lista de vértices por los que pasa
  for (const e of dag) {
    // Las vueltas atrás (aristas invertidas) se dibujan por un costado: no ocupan capas ni nodos ficticios.
    if (inv.has(e.k)) { tramos.push({ e, cadena: null }); continue; }
    const cadena = [e.u]; for (let c = capa[e.u] + 1; c < capa[e.v]; c++) { V.push({ i: -1, capa: c, w: 8, h: 8, ficticio: true }); cadena.push(V.length - 1); }
    cadena.push(e.v); tramos.push({ e, cadena });
  }
  const nCapas = Math.max(0, ...V.map((x) => x.capa)) + 1;
  const capas = Array.from({ length: nCapas }, () => []); V.forEach((x, j) => capas[x.capa].push(j));
  const arriba = Array.from({ length: V.length }, () => []), abajo = Array.from({ length: V.length }, () => []);
  for (const { cadena } of tramos) if (cadena) for (let s = 0; s + 1 < cadena.length; s++) { abajo[cadena[s]].push(cadena[s + 1]); arriba[cadena[s + 1]].push(cadena[s]); }
  // ---------- Orden dentro de cada capa: baricentros, varias pasadas ----------
  const pos = new Array(V.length).fill(0); const fijar = () => capas.forEach((c) => c.forEach((j, k) => { pos[j] = k; }));
  fijar();
  const bari = (j, vec) => (vec[j].length ? vec[j].reduce((a, b) => a + pos[b], 0) / vec[j].length : pos[j]);
  for (let it = 0; it < 8; it++) {
    const bajando = it % 2 === 0;
    for (let c = bajando ? 1 : nCapas - 2; bajando ? c < nCapas : c >= 0; c += bajando ? 1 : -1) {
      const vec = bajando ? arriba : abajo; const b = new Map(capas[c].map((j) => [j, bari(j, vec)]));
      capas[c].sort((x, y) => b.get(x) - b.get(y) || pos[x] - pos[y]); capas[c].forEach((j, k) => { pos[j] = k; });
    }
  }
  // ---------- Coordenadas ----------
  // eje «a lo largo» (capas) y eje «a lo ancho» (orden). En LR se intercambian ancho y alto.
  const largo = (x) => (LR ? x.w : x.h), ancho = (x) => (LR ? x.h : x.w);
  const hayEtiq = g.aristas.some((e) => e.texto);
  const sepCapa = hayEtiq ? 70 : 52, sepNodo = 34, M = 24;
  const tamCapa = capas.map((c) => Math.max(0, ...c.map((j) => largo(V[j]))));
  const inicioCapa = []; let acc = M; for (let c = 0; c < nCapas; c++) { inicioCapa.push(acc); acc += tamCapa[c] + sepCapa; }
  const anchoCapa = capas.map((c) => c.reduce((a, j) => a + ancho(V[j]), 0) + Math.max(0, c.length - 1) * sepNodo);
  const maxAncho = Math.max(0, ...anchoCapa);
  const centro = new Array(V.length).fill(0); // centro en el eje «a lo ancho»
  capas.forEach((c, ci) => { let x = M + (maxAncho - anchoCapa[ci]) / 2; for (const j of c) { centro[j] = x + ancho(V[j]) / 2; x += ancho(V[j]) + sepNodo; } });
  // Una pasada de enderezado: cada nodo se acerca a la media de sus vecinos sin romper el orden ni la separación.
  for (let it = 0; it < 4; it++) for (const c of capas) {
    for (const j of c) { const vec = [...arriba[j], ...abajo[j]]; if (vec.length) centro[j] = vec.reduce((a, b) => a + centro[b], 0) / vec.length; }
    for (let k = 1; k < c.length; k++) { const a = c[k - 1], b = c[k]; const min = centro[a] + (ancho(V[a]) + ancho(V[b])) / 2 + sepNodo; if (centro[b] < min) centro[b] = min; }
  }
  let minX = Infinity; for (let j = 0; j < V.length; j++) minX = Math.min(minX, centro[j] - ancho(V[j]) / 2);
  for (let j = 0; j < V.length; j++) centro[j] += M - minX;
  const C = (j) => { const a = inicioCapa[V[j].capa] + tamCapa[V[j].capa] / 2; return LR ? { x: a, y: centro[j] } : { x: centro[j], y: a }; };
  let W = 0, H = 0; for (let j = 0; j < V.length; j++) { const c = C(j); W = Math.max(W, c.x + V[j].w / 2 + M); H = Math.max(H, c.y + V[j].h / 2 + M); }

  // ---------- Figuras: primero aristas, encima los nodos ----------
  const figs = [], etiquetas = [];
  const grosorDe = (ar) => (ar.estilo === 'gruesa' ? 3 : 1.6);
  const etiqueta = (m, ar) => {
    const t = ar.texto.slice(0, 40); const w = medir(t, tam * 0.8) + 10;
    etiquetas.push({ t: 'rect', x: m.x - w / 2, y: m.y - tam * 0.62, w, h: tam * 1.24, r: 4, fondo: T.fondo }, { t: 'texto', x: m.x, y: m.y + tam * 0.27, texto: t, tam: tam * 0.8, color: T.suave, ancla: 'middle' });
  };
  for (const { e, cadena } of tramos) {
    const ar = g.aristas[e.k]; const invertida = inv.has(e.k);
    if (!cadena) {
      // Vuelta atrás: sale por el costado del origen y entra por el mismo costado del destino (derecha en vertical,
      // abajo en horizontal), con una curva hacia afuera.
      const a = idx.get(ar.de), b = idx.get(ar.a); const ca = C(a), cb = C(b);
      const s = LR ? { x: ca.x, y: ca.y + V[a].h / 2 } : { x: ca.x + V[a].w / 2, y: ca.y };
      const t = LR ? { x: cb.x, y: cb.y + V[b].h / 2 } : { x: cb.x + V[b].w / 2, y: cb.y };
      const lejos = Math.abs(LR ? s.x - t.x : s.y - t.y);
      const fuera = (LR ? Math.max(s.y, t.y) : Math.max(s.x, t.x)) + 36 + lejos * 0.12;
      const d = LR ? `M${s.x.toFixed(1)} ${s.y.toFixed(1)} C${s.x.toFixed(1)} ${fuera.toFixed(1)} ${t.x.toFixed(1)} ${fuera.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`
        : `M${s.x.toFixed(1)} ${s.y.toFixed(1)} C${fuera.toFixed(1)} ${s.y.toFixed(1)} ${fuera.toFixed(1)} ${t.y.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
      const grosor = grosorDe(ar);
      figs.push({ t: 'ruta', d, borde: T.linea, grosor, ...(ar.estilo === 'punteada' ? { guiones: [5, 4] } : {}) });
      if (ar.estilo !== 'linea') figs.push({ t: 'ruta', d: LR ? punta(t.x, t.y, 0, -1, 10) : punta(t.x, t.y, -1, 0, 10), fondo: T.linea });
      // La curva llega a 3/4 de «fuera» en su punto medio.
      const m = LR ? { x: (s.x + t.x) / 2, y: (s.y + t.y) / 8 + fuera * 0.75 } : { x: (s.x + t.x) / 8 + fuera * 0.75, y: (s.y + t.y) / 2 };
      if (ar.texto) etiqueta(m, ar);
      if (LR) H = Math.max(H, fuera * 0.75 + (s.y + t.y) / 8 + tam + M); else W = Math.max(W, fuera * 0.75 + (s.x + t.x) / 8 + medir(ar.texto || '', tam * 0.8) / 2 + M);
      continue;
    }
    const p = cadena.map((j, s) => {
      const c = C(j); if (V[j].ficticio) return c;
      const media = (LR ? V[j].w : V[j].h) / 2; const signo = s === 0 ? 1 : -1;
      return LR ? { x: c.x + signo * media, y: c.y } : { x: c.x, y: c.y + signo * media };
    });
    let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
    for (let s = 0; s + 1 < p.length; s++) {
      const a = p[s], b = p[s + 1];
      if (LR) { const m = (b.x - a.x) / 2; d += ` C${(a.x + m).toFixed(1)} ${a.y.toFixed(1)} ${(b.x - m).toFixed(1)} ${b.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; }
      else { const m = (b.y - a.y) / 2; d += ` C${a.x.toFixed(1)} ${(a.y + m).toFixed(1)} ${b.x.toFixed(1)} ${(b.y - m).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; }
    }
    const grosor = grosorDe(ar);
    figs.push({ t: 'ruta', d, borde: T.linea, grosor, ...(ar.estilo === 'punteada' ? { guiones: [5, 4] } : {}) });
    if (ar.estilo !== 'linea') {
      // La punta va al destino real: al final de la cadena o, si la arista se invirtió, al principio.
      const [fin, dir] = invertida ? [p[0], LR ? [-1, 0] : [0, -1]] : [p.at(-1), LR ? [1, 0] : [0, 1]];
      figs.push({ t: 'ruta', d: punta(fin.x, fin.y, dir[0], dir[1], grosor > 2 ? 12 : 10), fondo: T.linea });
    }
    if (ar.texto) etiqueta(p.length > 2 ? p[Math.floor(p.length / 2)] : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }, ar);
  }
  figs.push(...etiquetas);
  g.nodos.forEach((n, i) => {
    const { x, y } = C(i); const { w, h, lineas } = caj[i];
    const base = { fondo: T.caja, borde: T.borde, grosor: 1.5 };
    if (n.forma === 'rombo') figs.push({ t: 'ruta', d: `M${x} ${y - h / 2}L${x + w / 2} ${y}L${x} ${y + h / 2}L${x - w / 2} ${y}Z`, ...base });
    else if (n.forma === 'circulo') figs.push({ t: 'elipse', cx: x, cy: y, rx: w / 2, ry: h / 2, ...base });
    else if (n.forma === 'datos') figs.push({ t: 'ruta', d: `M${x - w / 2 + 16} ${y - h / 2}L${x + w / 2} ${y - h / 2}L${x + w / 2 - 16} ${y + h / 2}L${x - w / 2} ${y + h / 2}Z`, ...base });
    else {
      figs.push({ t: 'rect', x: x - w / 2, y: y - h / 2, w, h, r: n.forma === 'caja' || n.forma === 'subrutina' ? 6 : n.forma === 'estadio' ? h / 2 : 14, ...base });
      if (n.forma === 'subrutina') figs.push({ t: 'ruta', d: `M${x - w / 2 + 8} ${y - h / 2}V${y + h / 2}M${x + w / 2 - 8} ${y - h / 2}V${y + h / 2}`, borde: T.borde, grosor: 1.2 });
    }
    const alto = lineas.length * tam * 1.25; lineas.forEach((l, k) => figs.push({ t: 'texto', x, y: y - alto / 2 + tam * 1.25 * k + tam * 0.95, texto: l, tam, color: T.tinta, ancla: 'middle' }));
  });
  return { W: Math.max(W, 120), H: Math.max(H, 80), figs, nodos: N, aristas: g.aristas.length };
}
