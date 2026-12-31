// Única salida de red de la app (CONTEXT §8.8, ADR-004, ADR-007).
// Permite peticiones al PROPIO sitio (archivos de la app y de los módulos) y UNA excepción (ADR-007): consultar un
// DOI o un ISBN en CrossRef, Open Library o Google Books, solo a petición del usuario y enviando solo el identificador.
// tests/policy/net-guard-scope.test.mjs falla si otro archivo nombra esos hosts o usa la excepción.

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

// ---------- Excepción DOI/ISBN (ADR-007, probada en el spike S5) ----------
export const HOSTS_METADATOS = Object.freeze({
  crossref: 'https://api.crossref.org',
  openlibrary: 'https://openlibrary.org',
  googlebooks: 'https://www.googleapis.com',
});
const DOI_RE = /^10\.\d{4,9}\/[^\s"<>]+$/;

/** Acepta «10.x/y», «doi:10.x/y» o «https://doi.org/10.x/y». Devuelve el DOI limpio o null. */
export function normalizarDOI(entrada) {
  const s = String(entrada || '').trim().replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '');
  return DOI_RE.test(s) && s.length <= 200 ? s : null;
}

/** ISBN-10 o ISBN-13 con dígito de control válido → ISBN-13 sin guiones, o null. */
export function normalizarISBN(entrada) {
  const s = String(entrada || '').replace(/[\s-]/g, '').toUpperCase();
  const control13 = (d12) => (10 - ([...d12].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10;
  if (/^\d{9}[\dX]$/.test(s)) {
    if ([...s].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11) return null;
    const base = '978' + s.slice(0, 9);
    return base + control13(base);
  }
  if (/^97[89]\d{10}$/.test(s)) return control13(s.slice(0, 12)) === +s[12] ? s : null;
  return null;
}

// El usuario puede apagar las consultas externas en Ajustes › Red (CONTEXT §8.4). core/ajustes.js lo mantiene al día.
let consultasPermitidas = true;
export function permitirConsultas(si) { consultasPermitidas = si !== false; }
export const consultasActivas = () => consultasPermitidas;

/** URL de consulta: el único dato del usuario que sale es el DOI o el ISBN ya validado. */
export function urlMetadatos(tipo, id) {
  const e = encodeURIComponent;
  if (tipo === 'crossref' && normalizarDOI(id) === id) return `${HOSTS_METADATOS.crossref}/works/${e(id)}/transform/application/vnd.citationstyles.csl+json`;
  if (tipo === 'openlibrary' && normalizarISBN(id) === id) return `${HOSTS_METADATOS.openlibrary}/api/books?bibkeys=ISBN:${e(id)}&format=json&jscmd=data`;
  if (tipo === 'googlebooks' && normalizarISBN(id) === id) return `${HOSTS_METADATOS.googlebooks}/books/v1/volumes?q=isbn:${e(id)}`;
  throw Object.assign(new Error('Consulta no permitida.'), { code: 'NO_PERMITIDA' });
}

/**
 * Consulta de metadatos con las reglas de ADR-007. `porElUsuario` tiene que ser true y venir de un gesto (botón).
 * Devuelve el JSON, null si no existe (404), o lanza con code RATE_LIMIT | HTTP | TIMEOUT | NETWORK.
 */
export async function consultarMetadatos(tipo, id, { porElUsuario, tiempoMs = 10000, fetchImpl = fetch } = {}) {
  if (porElUsuario !== true) throw Object.assign(new Error('Las consultas de red solo se hacen a pedido del usuario.'), { code: 'NO_PEDIDA' });
  if (!consultasPermitidas) throw Object.assign(new Error('Las búsquedas en internet están desactivadas en Ajustes › Red. Actívalas allí o escribe la fuente a mano.'), { code: 'DESACTIVADA' });
  const url = urlMetadatos(tipo, id);
  const host = new URL(url).host;
  cuentas.permitidas++; anotar({ host, ruta: new URL(url).pathname.split('/').slice(0, 2).join('/'), bloqueada: false, externa: true });
  try {
    const res = await fetchImpl(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', mode: 'cors', redirect: 'follow', signal: AbortSignal.timeout(tiempoMs) });
    if (res.status === 404) return null;
    if (res.status === 429) throw Object.assign(new Error('El servicio está saturado; inténtalo en unos minutos o completa los datos a mano.'), { code: 'RATE_LIMIT' });
    if (!res.ok) throw Object.assign(new Error(`El servicio respondió ${res.status}.`), { code: 'HTTP' });
    return await res.json();
  } catch (e) {
    if (!e.code) throw Object.assign(new Error('Sin conexión con el servicio de metadatos. Completa los datos a mano.'), { code: e.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK' });
    throw e;
  }
}
