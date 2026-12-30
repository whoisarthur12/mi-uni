// Diagnóstico local (CONTEXT §8.8, ADR-014): modelo puro, probado en Node.
// Un registro resume UNA operación: { t, evento, modulo, duracionMs, exito, codigo, versionApp, dispositivo, …cifras }.
// Nunca guarda texto libre: ni mensajes de error (pueden llevar nombres de archivo), ni nombres, ni contenido.
// Las cadenas solo pasan si parecen un código («compresor», «QuotaExceededError»); el resto se descarta.

export const MAX_REGISTROS = 500;
const CODIGO = /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,39}$/;
const CLAVE_CIFRA = /^[a-zA-Z]{1,24}$/;
const RESERVADAS = new Set(['t', 'evento', 'modulo', 'duracionMs', 'exito', 'codigo', 'versionApp', 'dispositivo']);
const MAX_CIFRAS = 8;

const codigo = (v) => (typeof v === 'string' && CODIGO.test(v) ? v : undefined);

/** Código corto de un error para el registro: e.code, si no e.name, si no «error». Nunca e.message. */
export function codigoDeError(e) {
  return codigo(e?.code) || (e?.name && e.name !== 'Error' ? codigo(e.name) : undefined) || 'error';
}

/** Devuelve el registro saneado, o null si el evento no tiene un nombre válido. */
export function sanear(evento, datos = {}, { versionApp = null, dispositivo = null, ahora = new Date() } = {}) {
  if (!codigo(evento)) return null;
  const d = datos && typeof datos === 'object' ? datos : {};
  const r = { t: ahora.toISOString(), evento };
  if (codigo(d.modulo)) r.modulo = d.modulo;
  if (Number.isFinite(d.duracionMs) && d.duracionMs >= 0) r.duracionMs = Math.round(d.duracionMs);
  if (typeof d.exito === 'boolean') r.exito = d.exito;
  if (codigo(d.codigo)) r.codigo = d.codigo;
  let n = 0;
  for (const [k, v] of Object.entries(d)) {
    if (RESERVADAS.has(k) || !CLAVE_CIFRA.test(k) || n >= MAX_CIFRAS) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) { r[k] = v; n++; }
  }
  if (versionApp != null) r.versionApp = versionApp;
  if (dispositivo) r.dispositivo = dispositivo;
  return r;
}

/** Descripción genérica del equipo: tipo, familia de motor y RAM aproximada. Nunca el user agent completo. */
export function dispositivoGenerico({ userAgent = '', deviceMemory, maxTouchPoints = 0 } = {}) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const tipo = ios || /Mobi|Android/.test(userAgent) ? 'movil' : 'escritorio';
  // En iOS todos los navegadores usan WebKit, aunque se anuncien como Chrome (CriOS) o Firefox (FxiOS).
  const motor = ios ? 'webkit' : /Firefox\//.test(userAgent) ? 'gecko' : /Chrom(e|ium)\/|Edg\//.test(userAgent) ? 'chromium' : /AppleWebKit\//.test(userAgent) ? 'webkit' : 'otro';
  return { tipo, motor, ramGB: Number.isFinite(deviceMemory) ? deviceMemory : null };
}

const percentil = (ordenados, p) => ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)];

/** Por módulo: operaciones con resultado, éxitos, tasa de éxito y tiempos (mediana y p90). */
export function estadisticas(registros) {
  const por = new Map();
  for (const r of registros) {
    if (typeof r.exito !== 'boolean') continue;
    const m = r.modulo || 'app';
    const e = por.get(m) || { modulo: m, n: 0, exitos: 0, tiempos: [] };
    e.n++; if (r.exito) e.exitos++;
    if (Number.isFinite(r.duracionMs)) e.tiempos.push(r.duracionMs);
    por.set(m, e);
  }
  return [...por.values()].map(({ tiempos, ...e }) => {
    const o = tiempos.sort((a, b) => a - b);
    return { ...e, tasa: e.exitos / e.n, medianaMs: o.length ? percentil(o, 50) : null, p90Ms: o.length ? percentil(o, 90) : null };
  }).sort((a, b) => b.n - a.n || a.modulo.localeCompare(b.modulo));
}

/** Indicador de integración: de los proyectos con recursos, cuántos usan 2 o más herramientas (orígenes). */
export function integracion(recursos) {
  const por = new Map();
  for (const r of recursos) {
    if (!por.has(r.proyectoId)) por.set(r.proyectoId, new Set());
    if (r.origen) por.get(r.proyectoId).add(r.origen);
  }
  const conRecursos = por.size;
  const conVarios = [...por.values()].filter((s) => s.size >= 2).length;
  return { conRecursos, conVarios, pct: conRecursos ? Math.round((conVarios / conRecursos) * 100) : null };
}

/** Texto que el usuario puede copiar y compartir si quiere. Solo contiene lo que ya está en el registro. */
export function reporte(registros, { versionApp = null, dispositivo = null, integ = null, ahora = new Date() } = {}) {
  const ls = [
    'Mi Uni — reporte de diagnóstico local',
    `Generado: ${ahora.toISOString()}`,
    `Versión de la app: ${versionApp ?? '?'}`,
    `Dispositivo: ${dispositivo ? `${dispositivo.tipo}, ${dispositivo.motor}, RAM ${dispositivo.ramGB ?? '?'} GB` : '?'}`,
    `Registros: ${registros.length}`,
  ];
  if (integ && integ.conRecursos) ls.push(`Proyectos con 2 o más herramientas: ${integ.conVarios} de ${integ.conRecursos} (${integ.pct} %)`);
  ls.push('', 'Por herramienta (operaciones · éxito · mediana · p90):');
  for (const e of estadisticas(registros)) {
    ls.push(`- ${e.modulo}: ${e.n} · ${Math.round(e.tasa * 100)} % · ${e.medianaMs ?? '—'} ms · ${e.p90Ms ?? '—'} ms`);
  }
  ls.push('', 'Registros (JSON, del más antiguo al más reciente):', JSON.stringify(registros));
  return ls.join('\n');
}
