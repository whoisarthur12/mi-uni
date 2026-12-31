// Worker del Comparador: compara fuera del hilo principal para que dos documentos largos no congelen la pantalla
// (CONTEXT §9.9). Lo lanza core/workers.js → runOnce (blob: + lockdown, ADR-004).
// Entrada: { a, b, opciones } · Salida: done { …comparar(), ms } · error { message }
import { comparar } from './diff.js';

self.onmessage = ({ data }) => {
  try {
    const t0 = performance.now();
    const r = comparar(data.a, data.b, data.opciones || {});
    self.postMessage({ type: 'done', payload: { ...r, ms: Math.round(performance.now() - t0) } });
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e) } });
  }
};
