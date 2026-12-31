// Worker de citas (ADR-008): el motor CSL tarda hasta 1,3 s en crearse; aquí no bloquea la pantalla y se reutiliza
// mientras la herramienta esté abierta. Sin red (core/workers.js lo crea con lockdown): los .csl y locales los manda la página.
// Mensajes: { n, op: 'bib' | 'citas', estilo: { id, styleXml?, lang }, locales?, items, citas? } → { n, ok, datos | error }.
import { crearMotor } from './cite.js';

const motores = new Map(); // id de estilo → { motor, firma }
let locales = null;

self.onmessage = (e) => {
  const { n, op, estilo, items } = e.data;
  try {
    const t0 = performance.now();
    if (e.data.locales) locales = e.data.locales;
    let m = motores.get(estilo.id);
    if (!m) {
      if (!estilo.styleXml || !locales) throw Object.assign(new Error('Falta el estilo o el idioma.'), { code: 'SIN_ESTILO' });
      m = { motor: crearMotor({ styleXml: estilo.styleXml, locales, lang: estilo.lang }), firma: '' };
      motores.set(estilo.id, m);
    }
    const firma = JSON.stringify(items);
    if (firma !== m.firma) { m.motor.ponerItems(items); m.firma = firma; }
    let datos;
    if (op === 'bib') datos = m.motor.bibliografia();
    else if (op === 'citas') datos = (e.data.citas || []).map((c) => ({ id: c.id, parentetica: m.motor.cita(c.id, c), narrativa: m.motor.cita(c.id, { ...c, narrativa: true }) }));
    else throw new Error(`Operación desconocida: ${op}`);
    self.postMessage({ n, ok: true, datos, ms: Math.round(performance.now() - t0), necesitaEstilo: false });
  } catch (err) {
    self.postMessage({ n, ok: false, error: String(err?.message || err), code: err?.code || 'CITAS' });
  }
};
