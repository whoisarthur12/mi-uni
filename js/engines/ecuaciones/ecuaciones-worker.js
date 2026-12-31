// Worker de ecuaciones (ADR-021): MathJax pesa 622 KB gzip y tarda en arrancar; aquí no bloquea la pantalla.
// Sin red (core/workers.js lo crea con lockdown): los componentes son módulos del propio sitio.
// Mensajes: { n, latex, op } → { n, ok, datos | error }.
import { iniciar, renderizar } from './render.js';

self.onmessage = async (e) => {
  const { n, latex, op } = e.data;
  try {
    const t0 = performance.now(); const MJ = await iniciar();
    self.postMessage({ n, ok: true, datos: { ...renderizar(MJ, latex, op), ms: performance.now() - t0 } });
  } catch (err) { self.postMessage({ n, ok: false, error: err?.message || String(err) }); }
};
