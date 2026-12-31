// Worker del Contador: analiza el texto fuera del hilo principal para que 100.000 palabras no congelen la pantalla
// (CONTEXT §9.8). Lo lanza core/workers.js → runOnce (blob: + lockdown, ADR-004).
// Entrada: { texto, opciones } · Salida: done { …analizar(), ms } · error { message }
import { analizar } from './analisis.js';

self.onmessage = ({ data }) => {
  try {
    const t0 = performance.now();
    const r = analizar(data.texto, data.opciones || {});
    self.postMessage({ type: 'done', payload: { ...r, ms: Math.round(performance.now() - t0) } });
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e) } });
  }
};
