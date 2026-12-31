// Spike S2: detección de la hoja y corrección de perspectiva sin OpenCV (JS puro, sin dependencias).
// Funciona sobre imágenes { data: Uint8ClampedArray RGBA, width, height } (ImageData), en página o en worker.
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
  const t0 = performance.now();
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
  if (!q) return { esquinas: [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]], confianza: 0, ms: performance.now() - t0 };
  const quad = ordenar(q);
  // Confianza: cuánto de la máscara explica el cuadrilátero y cuánto ocupa de la foto.
  const aq = areaTri(quad[0], quad[1], quad[2]) + areaTri(quad[0], quad[2], quad[3]);
  const relleno = Math.min(area / aq, aq / area); const ocupa = aq / (w * h);
  // Si una esquina toca el borde de la foto, lo más probable es que la hoja siga fuera: confianza a la mitad.
  const enBorde = quad.some(([x, y]) => x < w * 0.015 || y < h * 0.015 || x > w * 0.985 || y > h * 0.985);
  const confianza = Math.max(0, Math.min(1, relleno * (ocupa > 0.12 && ocupa < 0.97 ? 1 : 0.4) * (enBorde ? 0.5 : 1)));
  return { esquinas: quad.map(([x, y]) => [x * f, y * f]), confianza, umbral, ms: performance.now() - t0 };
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
