// Lienzo para dibujar la firma con el dedo, un lápiz o el ratón (Pointer Events). Trazos suavizados con curvas por
// los puntos medios; `exportar()` recorta lo vacío y devuelve un PNG transparente a 2× para que se vea nítido impreso.
import { h } from '../../core/dom.js';

export const TINTAS = { azul: '#1b2a7a', negro: '#111111' };

export function crearTrazo({ alCambiar } = {}) {
  const canvas = h('canvas.trazo', { 'aria-label': 'Zona para dibujar la firma', role: 'img' });
  const ctx = canvas.getContext('2d');
  let escala = 2, tinta = TINTAS.azul, trazos = [], actual = null;

  function medir() {
    const r = canvas.getBoundingClientRect();
    escala = Math.min(Math.max(globalThis.devicePixelRatio || 1, 2), 3);
    canvas.width = Math.round(r.width * escala); canvas.height = Math.round(r.height * escala);
    repintar();
  }
  function linea(pts) {
    ctx.strokeStyle = tinta; ctx.lineWidth = 2.6 * escala; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (pts.length === 1) { ctx.arc(pts[0][0], pts[0][1], ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fillStyle = tinta; ctx.fill(); return; }
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2; const my = (pts[i][1] + pts[i + 1][1]) / 2; ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
    const u = pts.at(-1); ctx.lineTo(u[0], u[1]); ctx.stroke();
  }
  function repintar() { ctx.clearRect(0, 0, canvas.width, canvas.height); for (const t of trazos) linea(t); }
  const punto = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * escala, (e.clientY - r.top) * escala]; };

  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); actual = [punto(e)]; trazos.push(actual); repintar(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!actual) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) actual.push(punto(ev));
    repintar();
  });
  const soltar = () => { if (actual) { actual = null; alCambiar?.(); } };
  canvas.addEventListener('pointerup', soltar); canvas.addEventListener('pointercancel', soltar);

  return {
    canvas, medir,
    vacio: () => trazos.length === 0,
    borrar() { trazos = []; repintar(); alCambiar?.(); },
    deshacer() { trazos.pop(); repintar(); alCambiar?.(); },
    tinta(c) { tinta = c; repintar(); },
    /** PNG recortado con 6 px de margen: { blob, ancho, alto } o null si está vacío. */
    async exportar() {
      if (!trazos.length) return null;
      const { width: w, height: hh } = canvas; const px = ctx.getImageData(0, 0, w, hh).data;
      let x0 = w, y0 = hh, x1 = -1, y1 = -1;
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      const m = Math.round(6 * escala); x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(hh - 1, y1 + m);
      const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      const blob = await new Promise((ok) => out.toBlob(ok, 'image/png'));
      return { blob, ancho: out.width, alto: out.height };
    },
  };
}
