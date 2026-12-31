// Motor del Escáner (js/engines/escaner/vision.js, ADR-016): detección de la hoja en imágenes sintéticas, homografía,
// enderezado, filtros, giro, medida de salida y validación de esquinas. Sin navegador: ImageData como objetos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectarHoja, homografia, enderezar, mejorado, gris, blancoNegro, rotar, medidaSalida, esquinasValidas, otsu, PPP } from '../../js/engines/escaner/vision.js';

const dentro = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b] = [q[i], q[(i + 1) % 4]]; const c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (c !== 0) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
/** Foto sintética: mesa (color, con ruido) y una hoja clara con renglones oscuros dentro del cuadrilátero q. */
function foto(w, h, q, { mesa = [70, 50, 35], hoja = [235, 232, 222], semilla = 1 } = {}) {
  const d = new Uint8ClampedArray(w * h * 4); let r = semilla;
  const azar = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; const enHoja = dentro(q, x, y);
    const renglon = enHoja && y % 18 < 3 && x % 50 < 38; // «texto»
    const base = enHoja ? (renglon ? [40, 40, 40] : hoja) : mesa;
    const ruido = (azar() - 0.5) * 16;
    d[i] = base[0] + ruido; d[i + 1] = base[1] + ruido; d[i + 2] = base[2] + ruido; d[i + 3] = 255;
  }
  return { data: d, width: w, height: h };
}
const errorMax = (a, b) => { const diag = Math.hypot(b[0][0] - b[2][0], b[0][1] - b[2][1]); return Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))) / diag * 100; };

test('detecta la hoja girada y en perspectiva sobre mesa oscura y sobre mesa clara', () => {
  const casos = [
    { q: [[180, 90], [610, 140], [650, 560], [140, 520]], mesa: [70, 50, 35] },
    { q: [[300, 60], [700, 200], [540, 580], [120, 430]], mesa: [40, 70, 130] },
    { q: [[150, 120], [620, 100], [600, 540], [170, 560]], mesa: [178, 174, 166] }, // mesa gris clara: poco contraste
  ];
  for (const [k, c] of casos.entries()) {
    const d = detectarHoja(foto(800, 640, c.q, { mesa: c.mesa, semilla: k + 3 }));
    const e = errorMax(d.esquinas, c.q);
    assert.ok(e < 2, `caso ${k}: error ${e.toFixed(2)} % de la diagonal`);
    assert.ok(d.confianza >= 0.6, `caso ${k}: confianza ${d.confianza}`);
  }
});

test('hoja cortada por el borde: confianza baja para que el usuario revise las esquinas', () => {
  const d = detectarHoja(foto(800, 640, [[-120, 40], [500, 60], [520, 600], [-100, 620]]));
  assert.ok(d.confianza < 0.6, `confianza ${d.confianza}`);
});

test('homografía: lleva cada esquina a su sitio; enderezar da la medida pedida y la hoja llena la salida', () => {
  const src = [[10, 20], [300, 40], [280, 260], [30, 240]], dst = [[0, 0], [100, 0], [100, 150], [0, 150]];
  const H = homografia(src, dst);
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]; const z = H[6] * x + H[7] * y + 1;
    assert.ok(Math.abs((H[0] * x + H[1] * y + H[2]) / z - dst[i][0]) < 1e-6 && Math.abs((H[3] * x + H[4] * y + H[5]) / z - dst[i][1]) < 1e-6);
  }
  const q = [[180, 90], [610, 140], [650, 560], [140, 520]];
  const plana = enderezar(foto(800, 640, q, { hoja: [240, 240, 240] }), q, 170, 220);
  assert.equal(plana.width, 170); assert.equal(plana.height, 220); assert.equal(plana.data.length, 170 * 220 * 4);
  // Las 4 puntas (un poco hacia dentro) son papel o renglón, nunca mesa (marrón: R ≫ B).
  for (const [x, y] of [[3, 3], [166, 3], [166, 216], [3, 216]]) { const i = (y * 170 + x) * 4; assert.ok(Math.abs(plana.data[i] - plana.data[i + 2]) < 25, `(${x},${y}) es mesa`); }
});

test('filtros: «Mejorado» estira a papel blanco, «Gris» quita el color, B/N deja solo 0 y 255', () => {
  const img = foto(200, 160, [[-5, -5], [205, -5], [205, 165], [-5, 165]], { hoja: [200, 185, 150] }); // papel amarillento, toda la foto
  const m = mejorado(img); let blancos = 0;
  for (let i = 0; i < m.data.length; i += 4) if (m.data[i] > 240 && m.data[i + 1] > 240 && m.data[i + 2] > 240) blancos++;
  assert.ok(blancos / (m.data.length / 4) > 0.4, `papel blanco: ${blancos}`);
  const g = gris(img); for (let i = 0; i < g.data.length; i += 400) assert.ok(g.data[i] === g.data[i + 1] && g.data[i + 1] === g.data[i + 2]);
  const bn = blancoNegro(img); const vals = new Set(); for (let i = 0; i < bn.data.length; i += 4) vals.add(bn.data[i]);
  assert.deepEqual([...vals].sort((a, b) => a - b), [0, 255]);
  assert.ok(otsu(new Float32Array([10, 12, 11, 200, 210, 205])) >= 12 && otsu(new Float32Array([10, 12, 11, 200, 210, 205])) < 200);
});

test('girar 90°: cambia la medida y lleva la esquina superior izquierda a la superior derecha', () => {
  const d = new Uint8ClampedArray(3 * 2 * 4); d[0] = 255; d[3] = 255; // píxel (0,0) rojo
  const r = rotar({ data: d, width: 3, height: 2 }, 1);
  assert.equal(r.width, 2); assert.equal(r.height, 3);
  assert.equal(r.data[(0 * 2 + 1) * 4], 255, 'el rojo pasa a (1,0)');
  assert.equal(rotar({ data: d, width: 3, height: 2 }, 4).width, 3);
});

test('medida de salida a PPP: Carta, A4 y la proporción de la hoja; horizontal si la hoja es apaisada', () => {
  const vertical = [[0, 0], [85, 0], [85, 110], [0, 110]], apaisada = [[0, 0], [110, 0], [110, 85], [0, 85]];
  assert.deepEqual(medidaSalida(vertical, 'carta'), [8.5 * PPP, 11 * PPP]);
  assert.deepEqual(medidaSalida(apaisada, 'carta'), [11 * PPP, 8.5 * PPP]);
  assert.deepEqual(medidaSalida(vertical, 'a4'), [Math.round(8.27 * PPP), Math.round(11.69 * PPP)]);
  const [w, h] = medidaSalida([[0, 0], [100, 0], [100, 150], [0, 150]], 'hoja');
  assert.equal(h, Math.round(11.69 * PPP)); assert.ok(Math.abs(w / h - 100 / 150) < 0.01);
});

test('esquinas válidas: cuadrilátero convexo, dentro de la foto y de tamaño razonable', () => {
  assert.ok(esquinasValidas([[10, 10], [90, 10], [90, 90], [10, 90]], 100, 100));
  assert.ok(!esquinasValidas([[10, 10], [90, 90], [90, 10], [10, 90]], 100, 100), 'cruzado');
  assert.ok(!esquinasValidas([[10, 10], [12, 10], [12, 12], [10, 12]], 100, 100), 'diminuto');
  assert.ok(!esquinasValidas([[10, 10], [900, 10], [90, 90], [10, 90]], 100, 100), 'fuera');
  assert.ok(!esquinasValidas([[0, 0], [1, 0]], 100, 100));
});
