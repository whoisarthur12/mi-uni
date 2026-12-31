// Banco de pruebas del spike S2 (con la CSP de la app): para cada foto, reducir (lado ≤ 3500, tope de canvas de iOS),
// detectar, medir el error de las esquinas contra verdad.json, enderezar a Carta 150 ppp y B/N. window.S2 expone todo.
import { detectarHoja, enderezar, blancoNegro } from './escaner.js';

const LADO = 3500;
async function cargar(url) {
  const bm = await createImageBitmap(await (await fetch(url)).blob());
  const f = Math.min(1, LADO / Math.max(bm.width, bm.height));
  const c = new OffscreenCanvas(Math.round(bm.width * f), Math.round(bm.height * f));
  c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); const W0 = bm.width; bm.close();
  return { img: c.getContext('2d').getImageData(0, 0, c.width, c.height), f, W0 };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

window.S2 = {
  async foto(nombre, verdad) {
    const t0 = performance.now();
    const { img, f } = await cargar(`./fotos/${nombre}`);
    const tCarga = performance.now() - t0;
    const d = detectarHoja(img);
    const verd = verdad.esquinas.map(([x, y]) => [x * f, y * f]);
    const diag = Math.hypot(verd[0][0] - verd[2][0], verd[0][1] - verd[2][1]);
    const errores = d.esquinas.map((p, i) => dist(p, verd[i]) / diag * 100);
    const t1 = performance.now(); const plano = enderezar(img, d.esquinas, 1275, 1650); const tEnd = performance.now() - t1;
    const t2 = performance.now(); const bn = blancoNegro(plano); const tBN = performance.now() - t2;
    const png = async (im) => { const c = new OffscreenCanvas(im.width, im.height); c.getContext('2d').putImageData(new ImageData(im.data, im.width, im.height), 0, 0); const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 }); return [...new Uint8Array(await b.arrayBuffer())]; };
    const muestras = verdad.muestra ? { plano: await png(plano), bn: await png(bn) } : null;
    return { nombre, mesa: verdad.mesa, ancho: img.width, alto: img.height, tCarga: Math.round(tCarga), tDetectar: Math.round(d.ms), tEnderezar: Math.round(tEnd), tBN: Math.round(tBN),
      confianza: +d.confianza.toFixed(2), errorMaxPct: +Math.max(...errores).toFixed(2), fuera: verd.some(([x, y]) => x < 0 || y < 0 || x > img.width || y > img.height), muestras };
  },
  async opencv() {
    // ¿Carga OpenCV.js con la CSP de la app? (embind usa new Function → necesitaría 'unsafe-eval')
    const errores = []; const t0 = performance.now();
    addEventListener('error', (e) => errores.push(String(e.message)));
    const s = document.createElement('script'); s.src = './ocv/opencv.js';
    const fin = new Promise((ok) => { s.onload = () => ok('cargado'); s.onerror = () => ok('error de carga'); });
    document.head.append(s); const r = await fin;
    let listo = false; try { const cv = await Promise.race([window.cv instanceof Promise ? window.cv : new Promise((ok) => { if (window.cv?.Mat) ok(window.cv); else if (window.cv) window.cv.onRuntimeInitialized = () => ok(window.cv); }), new Promise((_, no) => setTimeout(() => no(new Error('no inicializó en 20 s')), 20000))]);
      const m = new cv.Mat(10, 10, cv.CV_8UC1); listo = m.rows === 10; m.delete(); } catch (e) { errores.push(String(e.message || e)); }
    return { script: r, listo, ms: Math.round(performance.now() - t0), errores: errores.slice(0, 3) };
  },
};
document.querySelector('#estado').textContent = 'Listo';
