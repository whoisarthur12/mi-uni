// Mapa mental desde un esquema en Markdown (CONTEXT §9.13, ADR-020): títulos (#, ##…) y listas con sangría.
// El centro es la primera línea; las ramas de primer nivel se reparten a derecha e izquierda según su tamaño.
import { medir, partirLineas } from '../comun/helvetica.js';
import { TEMAS } from './dibujo.js';

export const MAX_NODOS = 200;

/** @returns {{ raiz: { texto, hijos: [...] }, nodos: number, errores: [] }} */
export function leerMapa(texto) {
  const errores = []; let raiz = null; const pila = []; let n = 0; // pila: [{ nivel, nodo }]
  const meter = (nivel, t) => {
    const nodo = { texto: t.replace(/\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*|`(.+?)`/g, (_, a, b, c, d) => a || b || c || d).trim(), hijos: [] };
    if (!nodo.texto) return; n++;
    if (!raiz) { raiz = nodo; pila.length = 0; pila.push({ nivel, nodo }); return; }
    while (pila.length > 1 && pila.at(-1).nivel >= nivel) pila.pop();
    if (pila.length === 1 && nivel <= pila[0].nivel) nivel = pila[0].nivel + 1; // un segundo «# Título»: rama del centro
    pila.at(-1).nodo.hijos.push(nodo); pila.push({ nivel, nodo });
  };
  let baseTitulo = 0; // las listas van debajo del último título
  for (const bruta of String(texto).split(/\r?\n/)) {
    const linea = bruta.replace(/\t/g, '    ');
    if (!linea.trim() || /^\s*(---+|```)/.test(linea)) continue;
    const t = linea.match(/^(#{1,6})\s+(.*)$/);
    if (t) { baseTitulo = t[1].length; meter(t[1].length, t[2]); continue; }
    const l = linea.match(/^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/);
    if (l) { meter(baseTitulo + 1 + Math.floor(l[1].length / 2), l[2]); continue; }
    const sangria = linea.match(/^(\s*)/)[1].length;
    meter(raiz ? baseTitulo + 1 + Math.floor(sangria / 2) : 0, linea.trim());
  }
  if (n > MAX_NODOS) errores.push({ linea: 0, texto: `Hay ${n} ideas: el mapa muestra hasta ${MAX_NODOS}.` });
  return { raiz: raiz || { texto: 'Idea central', hijos: [] }, nodos: n, errores };
}

/** Maqueta horizontal a dos lados (estilo «markmap»). */
export function maquetarMapa(mapa, { tema = 'claro', tam = 15 } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const figs = []; let cuenta = 0;
  const SEP_X = 44, SEP_Y = 10, M = 28;
  const medirNodo = (nodo, nivel) => {
    const t = nivel === 0 ? tam * 1.35 : nivel === 1 ? tam * 1.08 : tam; const neg = nivel <= 1;
    const lineas = partirLineas(nodo.texto, t, nivel === 0 ? 220 : 200, neg, 4);
    const tw = Math.max(...lineas.map((l) => medir(l, t, neg)));
    const pad = nivel === 0 ? [18, 12] : nivel === 1 ? [12, 8] : [2, 5];
    Object.assign(nodo, { nivel, t, neg, lineas, w: tw + pad[0] * 2, h: lineas.length * t * 1.25 + pad[1] * 2 });
    nodo.hijos = nodo.hijos.filter(() => ++cuenta <= MAX_NODOS);
    for (const h of nodo.hijos) medirNodo(h, nivel + 1);
  };
  medirNodo(mapa.raiz, 0);
  // Alto del subárbol (las hojas apiladas).
  const alto = (nodo) => (nodo.altoSub = nodo.hijos.length ? Math.max(nodo.h, nodo.hijos.reduce((a, h) => a + alto(h), 0) + SEP_Y * (nodo.hijos.length - 1)) : nodo.h);
  for (const h of mapa.raiz.hijos) alto(h);
  // Reparto: cada rama va al lado que lleva menos alto (empieza por la derecha); con menos de 3 ramas, todas a la derecha.
  const der = [], izq = []; let aDer = 0, aIzq = 0;
  for (const h of mapa.raiz.hijos) {
    if (mapa.raiz.hijos.length < 3 || aDer <= aIzq) { der.push(h); aDer += h.altoSub + SEP_Y; } else { izq.push(h); aIzq += h.altoSub + SEP_Y; }
  }
  mapa.raiz.hijos.forEach((h, i) => { h.rama = i; });
  const colocar = (nodo, x, yArriba, lado) => {
    // x: borde por el que entra la rama (izquierdo si lado = 1, derecho si lado = −1).
    nodo.x = lado > 0 ? x : x - nodo.w; nodo.cy = yArriba + nodo.altoSub / 2;
    let y = yArriba + (nodo.altoSub - (nodo.hijos.reduce((a, h) => a + h.altoSub, 0) + SEP_Y * Math.max(0, nodo.hijos.length - 1))) / 2;
    for (const h of nodo.hijos) { h.rama = nodo.rama; colocar(h, lado > 0 ? nodo.x + nodo.w + SEP_X : nodo.x - SEP_X, y, lado); y += h.altoSub + SEP_Y; }
  };
  const altoLado = (l) => l.reduce((a, h) => a + h.altoSub, 0) + SEP_Y * Math.max(0, l.length - 1);
  const r = mapa.raiz; const altoTotal = Math.max(r.h, altoLado(der), altoLado(izq));
  r.cy = altoTotal / 2; r.x = 0;
  let y = (altoTotal - altoLado(der)) / 2; for (const h of der) { colocar(h, r.w + SEP_X * 1.3, y, 1); y += h.altoSub + SEP_Y; }
  y = (altoTotal - altoLado(izq)) / 2; for (const h of izq) { colocar(h, -SEP_X * 1.3, y, -1); y += h.altoSub + SEP_Y; }
  // Límites y desplazamiento al margen.
  let minX = 0, maxX = r.w; const todos = []; const recorrer = (n, lado) => { todos.push([n, lado]); minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x + n.w); for (const h of n.hijos) recorrer(h, lado); };
  for (const h of der) recorrer(h, 1); for (const h of izq) recorrer(h, -1);
  const dx = M - minX, dy = M; r.x += dx; r.cy += dy; for (const [n] of todos) { n.x += dx; n.cy += dy; }
  const W = maxX - minX + 2 * M, H = altoTotal + 2 * M;
  const color = (n) => T.ramas[n.rama % T.ramas.length], claro = (n) => T.claros[n.rama % T.claros.length];
  // Uniones: del borde del padre al borde del hijo (en los nodos sin caja, a la línea de abajo).
  const borde = (n, lado, salida) => {
    const x = lado > 0 ? (salida ? n.x + n.w : n.x) : (salida ? n.x : n.x + n.w);
    const y = n.nivel >= 2 ? n.cy + n.h / 2 - 1 : n.cy; return { x, y };
  };
  const unir = (p, h, lado) => {
    const a = p === r ? { x: lado > 0 ? r.x + r.w : r.x, y: r.cy } : borde(p, lado, true); const b = borde(h, lado, false); const m = (b.x - a.x) / 2;
    figs.push({ t: 'ruta', d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} C${(a.x + m).toFixed(1)} ${a.y.toFixed(1)} ${(b.x - m).toFixed(1)} ${b.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`, borde: color(h), grosor: Math.max(1.5, 4 - h.nivel) });
  };
  for (const [n, lado] of todos) for (const h of n.hijos) unir(n, h, lado);
  for (const h of r.hijos) unir(r, h, der.includes(h) ? 1 : -1);
  const textos = (n, colorTexto, ancla = 'middle') => {
    const altoTxt = n.lineas.length * n.t * 1.25; const x = ancla === 'middle' ? n.x + n.w / 2 : n.x + 2;
    n.lineas.forEach((l, k) => figs.push({ t: 'texto', x, y: n.cy - altoTxt / 2 + n.t * 1.25 * k + n.t * 0.95, texto: l, tam: n.t, negrita: n.neg, color: colorTexto, ancla }));
  };
  figs.push({ t: 'rect', x: r.x, y: r.cy - r.h / 2, w: r.w, h: r.h, r: r.h / 2, fondo: T.tinta }); textos(r, T.fondo);
  for (const [n] of todos) {
    if (n.nivel === 1) { figs.push({ t: 'rect', x: n.x, y: n.cy - n.h / 2, w: n.w, h: n.h, r: 10, fondo: claro(n), borde: color(n), grosor: 1.6 }); textos(n, T.tinta); }
    else { figs.push({ t: 'ruta', d: `M${n.x.toFixed(1)} ${(n.cy + n.h / 2 - 1).toFixed(1)}H${(n.x + n.w).toFixed(1)}`, borde: color(n), grosor: 1.5 }); textos(n, T.tinta, 'start'); }
  }
  return { W, H, figs, nodos: todos.length + 1 };
}
