// Worker del Armador de horarios: la búsqueda puede ser larga con muchas secciones, así que no corre en la página.
// Protocolo de runOnce (core/workers.js): recibe { materias, prefs, fijadas } → { type: 'done', payload: generar() }.
import { generar } from './generar.js';

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ type: 'done', payload: generar(data.materias, data.prefs, { fijadas: data.fijadas || {} }) });
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e) } });
  }
};
