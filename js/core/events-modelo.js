// Catálogo de eventos y validación de payload (CONTEXT §8.7, ADR-014). Lógica pura, probada en Node.
// Un evento INFORMA de que algo ocurrió; nunca ordena. El payload lleva solo identificadores y metadatos:
// nada de nombres de archivo, textos, contenido ni datos del perfil.

/** nombre → campos permitidos en su payload (además de `origen`, que todos aceptan). */
export const CATALOGO = Object.freeze({
  'documento:importado': ['proyectoId', 'recursoId', 'tipo', 'bytes'],
  'documento:generado': ['proyectoId', 'recursoId', 'tipo', 'bytes', 'partes', 'paginas'],
  'referencia:añadida': ['proyectoId', 'recursoId'],
  'referencia:actualizada': ['proyectoId', 'recursoId'],
  'grafico:generado': ['proyectoId', 'recursoId', 'tipo'],
  'proyecto:creado': ['proyectoId', 'recursos'],
  'proyecto:exportado': ['proyectoId', 'bytes', 'recursos'],
  'perfil:actualizado': [],
  'curso:cambiado': ['cursoId'],
  'horario:fijado': ['proyectoId', 'recursoId'],
});

// Identificadores (UUID, ids de módulo como «compresor», tipos de entidad). Sin espacios: un nombre
// de archivo o una frase no pasa.
const ID = /^[A-Za-z0-9_.:-]{1,64}$/;

/** Devuelve null si el evento es válido, o un texto con el motivo del rechazo. */
export function motivoRechazo(tipo, detalle) {
  if (!Object.hasOwn(CATALOGO, tipo)) return `«${tipo}» no está en el catálogo de eventos`;
  if (detalle == null || typeof detalle !== 'object' || Array.isArray(detalle)) return 'el payload debe ser un objeto';
  if (Object.getPrototypeOf(detalle) !== Object.prototype) return 'el payload debe ser un objeto plano';
  const permitidos = CATALOGO[tipo];
  for (const [k, v] of Object.entries(detalle)) {
    if (k !== 'origen' && !permitidos.includes(k)) return `el campo «${k}» no está permitido en ${tipo}`;
    if (v === undefined || v === null || typeof v === 'boolean') continue;
    if (typeof v === 'number') { if (!Number.isFinite(v)) return `«${k}» no es un número finito`; continue; }
    if (typeof v === 'string') { if (!ID.test(v)) return `«${k}» no parece un identificador`; continue; }
    return `«${k}» debe ser un identificador, un número o un booleano`;
  }
  return null;
}

export const esId = (v) => typeof v === 'string' && ID.test(v);

/**
 * Evento que corresponde a guardar un recurso en un proyecto (null si ninguno).
 * Un documento con `origen` (un módulo) se «generó»; sin origen, el usuario lo «importó».
 */
export function eventoDeRecurso(tipo, origen) {
  if (tipo === 'documento') return origen ? 'documento:generado' : 'documento:importado';
  return { referencia: 'referencia:añadida', grafico: 'grafico:generado', diagrama: 'grafico:generado', horario: 'horario:fijado' }[tipo] || null;
}
