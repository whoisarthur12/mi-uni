// Única salida de red de la app (CONTEXT §8.8, ADR-004, ADR-007).
// Hoy solo permite peticiones al PROPIO sitio (archivos de la app y de los módulos).
// La excepción DOI/ISBN de ADR-007 se añadirá aquí cuando exista el módulo de Fuentes (Fase 3),
// con las mismas reglas del spike S5 (solo a petición del usuario, solo el identificador).

const ORIGEN = () => self.location.origin;

/** URL absoluta del mismo origen, o error. Nunca resuelve hacia otro host. */
export function urlLocal(url, base = self.location.href) {
  const u = new URL(url, base);
  if (u.origin !== ORIGEN()) throw new Error(`Red bloqueada: ${u.host} no es este sitio.`);
  return u;
}

// Registro en memoria de esta pestaña (INSTRUCTIONS Fase 1: «envoltura de fetch con lista blanca y registro»):
// las últimas 100 peticiones y las bloqueadas, para la sección «Red» de Ajustes. Solo la ruta, nunca la consulta.
const REGISTRO_MAX = 100;
const registro = [];
const cuentas = { permitidas: 0, bloqueadas: 0 };
function anotar(e) { registro.push({ t: Date.now(), ...e }); if (registro.length > REGISTRO_MAX) registro.shift(); }
export const registroRed = () => ({ ...cuentas, ultimas: registro.slice() });

/** fetch restringido al propio sitio: sin credenciales de terceros ni Referer. */
export function fetchLocal(url, init = {}) {
  let u;
  try { u = urlLocal(url, init.base); } catch (e) {
    cuentas.bloqueadas++;
    try { anotar({ host: new URL(url, init.base || self.location.href).host, bloqueada: true }); } catch { anotar({ host: '?', bloqueada: true }); }
    throw e;
  }
  const { base, ...rest } = init;
  cuentas.permitidas++; anotar({ ruta: u.pathname, bloqueada: false });
  return fetch(u.href, { credentials: 'same-origin', referrerPolicy: 'no-referrer', ...rest });
}
