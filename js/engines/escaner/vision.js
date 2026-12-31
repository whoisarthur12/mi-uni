// Motor del Escáner (CONTEXT §9.2, ADR-016): detección de la hoja, corrección de perspectiva y filtros, en JS puro y
// sin dependencias (OpenCV.js exige 'unsafe-eval'). Nació del spike S2 (spikes/s2-escaner). Funciona sobre imágenes
// { data: Uint8ClampedArray RGBA, width, height } (ImageData): en el worker del escáner y en las pruebas de Node.
//
// Detección (sobre una copia reducida, lado largo ≤ 512 px):
//  1. luminancia y desenfoque;
//  2. umbral de Otsu, la hoja es lo claro; con mesas claras se corrige con un umbral local;
//  3. el fondo es lo oscuro que toca el borde (relleno desde el borde): así los huecos de las letras quedan dentro;
//  4. componente conexa más grande, su envolvente convexa y el cuadrilátero de área máxima inscrito en ella.
// Corrección: homografía de 8 incógnitas y muestreo bilineal inverso hacia el tamaño de salida.

export const LADO_DETECCION = 512;

/** Reduce una ImageData a gris (Float32) con lado largo ≤ max, promediando por cajas. */
export function grisReducido(img, max = LADO_DETECCION) {
  const f = Math.max(1, Math.max(img.width, img.height) / max);
  const w = Math.max(1, Math.round(img.width / f)), h = Math.max(1, Math.round(img.height / f));
  const g = new Float32Array(w * h), n = new Float32Array(w * h);
  const d = img.data;
  for (let y = 0; y < img.height; y++) {
    const ty = Math.min(h - 1, (y / f) | 0);
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4, t = ty * w + Math.min(w - 1, (x / f) | 0);
      g[t] += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n[t]++;
    }
  }
  for (let i = 0; i < g.length; i++) g[i] /= n[i] || 1;
  return { g, w, h, f };
}

function desenfocar(g, w, h, r = 2) {
  const t = new Float32Array(g.length), o = new Float32Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += g[y * w + xx]; c++; } } t[y * w + x] = s / c;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; c++; } } o[y * w + x] = s / c;
  }
  return o;
}

export function otsu(g) {
  const hist = new Float64Array(256);
  for (const v of g) hist[Math.max(0, Math.min(255, v | 0))]++;
  let total = g.length, suma = 0; for (let i = 0; i < 256; i++) suma += i * hist[i];
  let sB = 0, wB = 0, mejor = 0, umbral = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = total - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (suma - sB) / wF; const v = wB * wF * (mB - mF) ** 2;
    if (v > mejor) { mejor = v; umbral = t; }
  }
  return umbral;
}

/** Máscara de la hoja: claro (≥ umbral) y no conectado con el borde por zonas oscuras. Devuelve la componente mayor. */
function mascaraHoja(g, w, h, umbral) {
  const claro = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) claro[i] = g[i] >= umbral ? 1 : 0;
  // Fondo: lo oscuro alcanzable desde el borde.
  const fondo = new Uint8Array(w * h); const pila = [];
  const sembrar = (i) => { if (!claro[i] && !fondo[i]) { fondo[i] = 1; pila.push(i); } };
  for (let x = 0; x < w; x++) { sembrar(x); sembrar((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { sembrar(y * w); sembrar(y * w + w - 1); }
  while (pila.length) { const i = pila.pop(), x = i % w, y = (i / w) | 0; if (x > 0) sembrar(i - 1); if (x < w - 1) sembrar(i + 1); if (y > 0) sembrar(i - w); if (y < h - 1) sembrar(i + w); }
  // Componentes de «no fondo» (claro + huecos interiores); la mayor es la hoja.
  const etiqueta = new Int32Array(w * h); let mejor = 0, mejorTam = 0, n = 0;
  for (let s = 0; s < w * h; s++) {
    if (fondo[s] || etiqueta[s]) continue;
    n++; let tam = 0; pila.push(s); etiqueta[s] = n;
    while (pila.length) {
      const i = pila.pop(); tam++; const x = i % w, y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !fondo[j] && !etiqueta[j]) { etiqueta[j] = n; pila.push(j); }
    }
    if (tam > mejorTam) { mejorTam = tam; mejor = n; }
  }
  const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = etiqueta[i] === mejor ? 1 : 0;
  return { m, area: mejorTam };
}

const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export function envolvente(puntos) {
  const p = [...puntos].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cruz(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && cruz(hi.at(-2), hi.at(-1), q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

const areaTri = (a, b, c) => Math.abs(cruz(a, b, c)) / 2;
/** Cuadrilátero de área máxima con vértices en la envolvente (O(n³) sobre ≤ 120 puntos). */
export function cuadMaximo(hull) {
  let H = hull; if (H.length > 120) { const paso = H.length / 120; H = Array.from({ length: 120 }, (_, i) => H[Math.floor(i * paso)]); }
  const n = H.length; if (n < 4) return null;
  let mejor = -1, q = null;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    let a1 = -1, k1 = -1; for (let k = i + 1; k < j; k++) { const a = areaTri(H[i], H[k], H[j]); if (a > a1) { a1 = a; k1 = k; } }
    let a2 = -1, k2 = -1; for (let k = j + 1; k < n + i; k++) { const kk = k % n; const a = areaTri(H[i], H[kk], H[j]); if (a > a2) { a2 = a; k2 = kk; } }
    if (k1 >= 0 && k2 >= 0 && a1 + a2 > mejor) { mejor = a1 + a2; q = [H[i], H[k1], H[j], H[k2]]; }
  }
  return q;
}

/** Ordena 4 puntos como sup-izq, sup-der, inf-der, inf-izq. */
export function ordenar(q) {
  const c = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];
  const p = [...q].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); // horario en pantalla, desde arriba-izq aprox.
  let i0 = 0; for (let i = 1; i < 4; i++) if (p[i][0] + p[i][1] < p[i0][0] + p[i0][1]) i0 = i;
  return [0, 1, 2, 3].map((k) => p[(i0 + k) % 4]);
}

/**
 * Detecta la hoja. @returns { esquinas: [[x,y]×4] en píxeles de la imagen original, confianza 0..1, ms }
 * confianza baja (< 0.5) = conviene que el usuario ajuste las esquinas (siempre puede).
 */
export function detectarHoja(img) {
  const t0 = Date.now();
  const { g: g0, w, h, f } = grisReducido(img);
  const g = desenfocar(g0, w, h, 2);
  let umbral = otsu(g);
  let { m, area } = mascaraHoja(g, w, h, umbral);
  // Si la «hoja» ocupa casi todo, el umbral tomó la mesa clara: subirlo hacia lo más claro.
  for (let intento = 0; intento < 3 && area > 0.9 * w * h; intento++) {
    const claros = Array.from(g).filter((v) => v >= umbral); umbral = otsu(claros);
    ({ m, area } = mascaraHoja(g, w, h, umbral));
  }
  const borde = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!m[i]) continue;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !m[i - 1] || !m[i + 1] || !m[i - w] || !m[i + w]) borde.push([x + 0.5, y + 0.5]);
  }
  const hull = envolvente(borde); const q = hull.length >= 4 ? cuadMaximo(hull) : null;
  if (!q) return { esquinas: [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]], confianza: 0, ms: Date.now() - t0 };
  const quad = ordenar(q);
  // Confianza: cuánto de la máscara explica el cuadrilátero y cuánto ocupa de la foto.
  const aq = areaTri(quad[0], quad[1], quad[2]) + areaTri(quad[0], quad[2], quad[3]);
  const relleno = Math.min(area / aq, aq / area); const ocupa = aq / (w * h);
  // Si una esquina toca el borde de la foto, lo más probable es que la hoja siga fuera: confianza a la mitad.
  const enBorde = quad.some(([x, y]) => x < w * 0.015 || y < h * 0.015 || x > w * 0.985 || y > h * 0.985);
  const confianza = Math.max(0, Math.min(1, relleno * (ocupa > 0.12 && ocupa < 0.97 ? 1 : 0.4) * (enBorde ? 0.5 : 1)));
  return { esquinas: quad.map(([x, y]) => [x * f, y * f]), confianza, umbral, ms: Date.now() - t0 };
}

/** Homografía que lleva src[i] → dst[i] (4 puntos). Devuelve los 9 coeficientes (h33 = 1). */
export function homografia(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gauss con pivoteo parcial
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < 8; r++) { const k = A[r][c] / A[c][c]; for (let k2 = c; k2 < 8; k2++) A[r][k2] -= k * A[c][k2]; b[r] -= k * b[c]; }
  }
  const hh = new Array(8);
  for (let r = 7; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < 8; k++) s -= A[r][k] * hh[k]; hh[r] = s / A[r][r]; }
  return [...hh, 1];
}

/** Endereza: devuelve ImageData de ancho×alto con la hoja rectangular (muestreo bilineal inverso). */
export function enderezar(img, esquinas, ancho, alto) {
  const Hm = homografia([[0, 0], [ancho, 0], [ancho, alto], [0, alto]], esquinas); // salida → origen
  const out = new Uint8ClampedArray(ancho * alto * 4); const d = img.data, W = img.width, H = img.height;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const z = Hm[6] * x + Hm[7] * y + 1; const sx = (Hm[0] * x + Hm[1] * y + Hm[2]) / z, sy = (Hm[3] * x + Hm[4] * y + Hm[5]) / z;
      const o = (y * ancho + x) * 4;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) { out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = 255; continue; }
      const fx = sx - x0, fy = sy - y0; const i = (y0 * W + x0) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = (d[i + c] * (1 - fx) + d[i + 4 + c] * fx) * (1 - fy) + (d[i + W * 4 + c] * (1 - fx) + d[i + W * 4 + 4 + c] * fx) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width: ancho, height: alto };
}

/** Blanco y negro adaptativo (media local por imagen integral, ventana ≈ 1/16 del lado y margen c). */
export function blancoNegro(img, c = 12) {
  const { width: w, height: h, data: d } = img; const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let fila = 0; for (let x = 0; x < w; x++) { fila += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + fila; } }
  const r = Math.max(8, Math.round(Math.max(w, h) / 32)); const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x1 = Math.max(0, x - r), y1 = Math.max(0, y - r), x2 = Math.min(w, x + r + 1), y2 = Math.min(h, y + r + 1);
    const s = I[y2 * (w + 1) + x2] - I[y1 * (w + 1) + x2] - I[y2 * (w + 1) + x1] + I[y1 * (w + 1) + x1];
    const v = g[y * w + x] < s / ((x2 - x1) * (y2 - y1)) - c ? 0 : 255; const o = (y * w + x) * 4;
    out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255;
  }
  return { data: out, width: w, height: h };
}

const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
const nueva = (img) => ({ data: new Uint8ClampedArray(img.data.length), width: img.width, height: img.height });

/** Percentil p (0..1) de un histograma de 256 valores con n muestras. */
function percentil(hist, n, p) { let a = 0; const meta = n * p; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= meta) return v; } return 255; }

/**
 * Fondo del papel por zonas: en cada celda de ~1/24 del lado, el máximo de cada canal (el texto es oscuro, el papel
 * es lo más claro), suavizado entre celdas vecinas. Devuelve una función (x, y, c) → brillo del papel ahí.
 */
function fondoPapel(img) {
  const { width: w, height: h, data: d } = img;
  const t = Math.max(8, Math.round(Math.max(w, h) / 24)); const cw = Math.ceil(w / t), ch = Math.ceil(h / t);
  const m = new Float32Array(cw * ch * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = (((y / t) | 0) * cw + ((x / t) | 0)) * 3;
    for (let c = 0; c < 3; c++) if (d[i + c] > m[k + c]) m[k + c] = d[i + c];
  }
  // Suavizado 3×3 (una celda casi toda de texto o de un dibujo no deja un hueco oscuro).
  const s = new Float32Array(m.length);
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) for (let c = 0; c < 3; c++) {
    let v = 0, n = 0, mx = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = cy + dy, xx = cx + dx; if (yy >= 0 && yy < ch && xx >= 0 && xx < cw) { const q = m[(yy * cw + xx) * 3 + c]; v += q; n++; if (q > mx) mx = q; } }
    s[(cy * cw + cx) * 3 + c] = Math.max(v / n, mx * 0.85);
  }
  return (x, y, c) => { // bilineal entre centros de celda
    const fx = Math.min(cw - 1, Math.max(0, x / t - 0.5)), fy = Math.min(ch - 1, Math.max(0, y / t - 0.5));
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(cw - 1, x0 + 1), y1 = Math.min(ch - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    const g = (xx, yy) => s[(yy * cw + xx) * 3 + c];
    return (g(x0, y0) * (1 - ax) + g(x1, y0) * ax) * (1 - ay) + (g(x0, y1) * (1 - ax) + g(x1, y1) * ax) * ay;
  };
}

/**
 * «Mejorado»: el papel queda blanco y parejo aunque la luz no lo sea (cada píxel se divide por el fondo del papel en
 * su zona, que además corrige el tono amarillento) y luego se estiran los negros hasta el percentil 1 %.
 */
export function mejorado(img) {
  const { width: w, height: h, data: d } = img; const out = nueva(img); const fondo = fondoPapel(img);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) out.data[i + c] = (d[i + c] / Math.max(24, fondo(x, y, c))) * 255;
    out.data[i + 3] = 255;
  }
  const hist = new Uint32Array(256); const n = d.length / 4;
  for (let i = 0; i < out.data.length; i += 4) hist[lum(out.data, i) | 0]++;
  const lo = percentil(hist, n, 0.01);
  if (lo > 0 && lo < 200) for (let i = 0; i < out.data.length; i += 4) for (let c = 0; c < 3; c++) out.data[i + c] = ((out.data[i + c] - lo) * 255) / (255 - lo);
  return out;
}

/** Escala de grises (luminancia), con los niveles estirados como en «Mejorado». */
export function gris(img) {
  const { data: d } = img; const out = nueva(img); const hist = new Uint32Array(256); const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) hist[lum(d, i) | 0]++;
  const lo = percentil(hist, n, 0.01), hi = Math.max(lo + 1, percentil(hist, n, 0.99));
  for (let i = 0; i < d.length; i += 4) { const v = ((lum(d, i) - lo) * 255) / (hi - lo); out.data[i] = out.data[i + 1] = out.data[i + 2] = v; out.data[i + 3] = 255; }
  return out;
}

export const FILTROS = {
  original: { nombre: 'Original', aplicar: (img) => img },
  mejorado: { nombre: 'Mejorado', aplicar: mejorado },
  gris: { nombre: 'Gris', aplicar: gris },
  bn: { nombre: 'Blanco y negro', aplicar: (img) => blancoNegro(img) },
};

/** Gira 90°·k en sentido horario. */
export function rotar(img, k) {
  k = ((k % 4) + 4) % 4; if (!k) return img;
  const { width: w, height: h, data: d } = img; const W = k % 2 ? h : w, H = k % 2 ? w : h;
  const out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = k === 1 ? [h - 1 - y, x] : k === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const i = (y * w + x) * 4, o = (Y * W + X) * 4; out[o] = d[i]; out[o + 1] = d[i + 1]; out[o + 2] = d[i + 2]; out[o + 3] = d[i + 3];
  }
  return { data: out, width: W, height: H };
}

export const PPP = 200; // resolución de la página enderezada: nítida al imprimir y liviana
export const PAPEL_PULGADAS = { carta: [8.5, 11], a4: [8.27, 11.69] };

/**
 * Medida en píxeles de la página enderezada. «carta» y «a4» fijan la proporción del papel (en vertical u horizontal
 * según la hoja); «hoja» respeta la proporción medida de las esquinas. Lado largo ≤ 11,69 pulgadas a PPP.
 */
export function medidaSalida(esquinas, papel = 'carta', ppp = PPP) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const ancho = (d(esquinas[0], esquinas[1]) + d(esquinas[3], esquinas[2])) / 2;
  const alto = (d(esquinas[0], esquinas[3]) + d(esquinas[1], esquinas[2])) / 2;
  const apaisada = ancho > alto;
  if (PAPEL_PULGADAS[papel]) {
    const [a, b] = PAPEL_PULGADAS[papel].map((x) => Math.round(x * ppp));
    return apaisada ? [b, a] : [a, b];
  }
  const largo = Math.round(11.69 * ppp), r = Math.min(ancho, alto) / Math.max(ancho, alto);
  return apaisada ? [largo, Math.round(largo * r)] : [Math.round(largo * r), largo];
}

/** Esquinas razonables: 4 puntos dentro de la imagen y un cuadrilátero convexo de área ≥ 1 % (para no enderezar basura). */
export function esquinasValidas(q, w, h) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every((p) => Array.isArray(p) && p.every(Number.isFinite))) return false;
  if (!q.every(([x, y]) => x >= -1 && y >= -1 && x <= w + 1 && y <= h + 1)) return false;
  const signos = q.map((p, i) => Math.sign(cruz(p, q[(i + 1) % 4], q[(i + 2) % 4])));
  if (!signos.every((s) => s === signos[0] && s !== 0)) return false;
  return areaTri(q[0], q[1], q[2]) + areaTri(q[0], q[2], q[3]) >= 0.01 * w * h;
}
