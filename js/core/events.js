// Bus de eventos de la app (CONTEXT §8.7, ADR-014) sobre EventTarget.
//  - Solo nombres del catálogo y payload con identificadores y metadatos (events-modelo.js).
//  - Un payload inválido NO se publica: se registra en consola y en el diagnóstico local, y el flujo sigue.
//  - Cada módulo recibe un canal (ctx.events) cuyas suscripciones se cancelan solas al desmontarlo.
//  - Los eventos no se guardan: quien no está suscrito cuando ocurre, no se entera.
import { CATALOGO, motivoRechazo } from './events-modelo.js';
import { diag } from './diag.js';

const bus = new EventTarget();

/** Publica un evento. Devuelve true si se publicó y false si se rechazó por no cumplir el contrato. */
export function publicar(tipo, detalle = {}) {
  const motivo = motivoRechazo(tipo, detalle);
  if (motivo) {
    console.error(`Evento rechazado: ${motivo}.`);
    diag('eventos:rechazado', { modulo: 'nucleo', exito: false, codigo: Object.hasOwn(CATALOGO, tipo) ? 'payload' : 'nombre' });
    return false;
  }
  bus.dispatchEvent(new CustomEvent(tipo, { detail: Object.freeze({ ...detalle }) }));
  return true;
}

/** Se suscribe a un evento del catálogo. Devuelve la función para darse de baja. */
export function suscribir(tipo, fn) {
  if (!Object.hasOwn(CATALOGO, tipo)) throw new TypeError(`«${tipo}» no está en el catálogo de eventos`);
  const oyente = (e) => {
    try { fn(e.detail); } catch (err) { console.error(err); diag('eventos:oyente', { modulo: 'nucleo', exito: false, codigo: 'excepcion' }); }
  };
  bus.addEventListener(tipo, oyente);
  return () => bus.removeEventListener(tipo, oyente);
}

/**
 * Canal de un módulo (ctx.events). `origen` se añade solo a lo que publica (si no lo trae).
 * `cerrar()` cancela todas sus suscripciones: el shell lo llama al desmontar el módulo.
 */
export function crearCanal(origen) {
  const bajas = new Set();
  let cerrado = false;
  return {
    publicar: (tipo, detalle = {}) => publicar(tipo, { origen, ...detalle }),
    suscribir(tipo, fn) {
      if (cerrado) throw new Error('El canal de eventos de este módulo ya se cerró.');
      const baja = suscribir(tipo, fn);
      const una = () => { baja(); bajas.delete(una); };
      bajas.add(una);
      return una;
    },
    cerrar() { cerrado = true; for (const b of [...bajas]) b(); },
    get suscripciones() { return bajas.size; },
  };
}
