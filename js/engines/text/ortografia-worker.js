// Worker del Corrector (CONTEXT §9.7, ADR-018). Vive mientras la herramienta está abierta: el diccionario se carga
// una vez (~0,8 s) y después cada revisión tarda milisegundos. La página le pasa el texto del diccionario (el worker
// no tiene red: lockdown.js). Protocolo: { id, op, ...datos } → { id, type: 'done'|'error', payload }.
//   cargar { aff, dic, personal[] } · revisar { texto, ignorar[] } · sugerir { palabras[] } · añadir { w } · quitar { w }
import nspell from '../../vendor/nspell-2.1.5/nspell.mjs';
import { DOMINICANISMOS, revisar, ordenarSugerencias } from './ortografia.js';

let sp = null;
const sugeridas = new Map();

const OPS = {
  cargar({ aff, dic, personal = [] }) {
    const t0 = performance.now();
    sp = nspell({ aff, dic });
    for (const w of DOMINICANISMOS) sp.add(w);
    for (const w of personal) sp.add(w);
    return { ms: Math.round(performance.now() - t0) };
  },
  revisar({ texto, ignorar = [] }) {
    const t0 = performance.now();
    const r = revisar(sp, texto, { ignorar: new Set(ignorar.map((w) => w.toLowerCase())) });
    return { ...r, ms: Math.round(performance.now() - t0) };
  },
  sugerir({ palabras }) {
    const out = {};
    for (const w of palabras) {
      if (!sugeridas.has(w)) sugeridas.set(w, ordenarSugerencias(w, sp.suggest(w)));
      out[w] = sugeridas.get(w);
    }
    return out;
  },
  añadir({ w }) { sp.add(w); return true; },
  quitar({ w }) { sp.remove(w); return true; },
};

self.onmessage = ({ data }) => {
  const { id, op, ...datos } = data;
  try {
    if (!sp && op !== 'cargar') throw new Error('El diccionario no está cargado.');
    self.postMessage({ id, type: 'done', payload: OPS[op](datos) });
  } catch (e) {
    self.postMessage({ id, type: 'error', payload: { message: String(e?.message || e) } });
  }
};
