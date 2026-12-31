// Contrato «horario fijado» (CONTEXT §8.7): Horarios lo escribe y otras herramientas lo leen (Plantillas, para el
// horario en blanco) sin tocar el almacén interno de Horarios. Solo lleva lo necesario para dibujar las clases.
import { leer, escribir } from './db.js';

export const CLAVE_HORARIO_FIJADO = 'horario-fijado';
const CAMPOS = ['dia', 'ini', 'fin', 'materia', 'codigo', 'color', 'seccion', 'profesor', 'aula'];

/** Deja solo los campos del contrato y descarta bloques que no tengan día y horas válidos. */
export function limpiarBloques(bloques) {
  if (!Array.isArray(bloques)) return [];
  return bloques
    .filter((b) => b && Number.isInteger(b.dia) && b.dia >= 0 && b.dia <= 6 && Number.isFinite(b.ini) && Number.isFinite(b.fin) && b.fin > b.ini)
    .map((b) => Object.fromEntries(CAMPOS.filter((k) => b[k] !== undefined && b[k] !== null && b[k] !== '').map((k) => [k, typeof b[k] === 'string' ? b[k].slice(0, 120) : b[k]])));
}

/** Lo llama Horarios cada vez que guarda: los bloques del horario fijado, o null si no hay ninguno. */
export function publicarHorarioFijado(bloques) {
  const bs = limpiarBloques(bloques);
  return escribir('ajustes', CLAVE_HORARIO_FIJADO, bs.length ? { v: 1, bloques: bs, modificado: new Date().toISOString() } : null);
}

/** Bloques del horario fijado, o null si no hay. */
export async function leerHorarioFijado() {
  const v = await leer('ajustes', CLAVE_HORARIO_FIJADO).catch(() => null);
  if (v?.v !== 1) return null;
  const bs = limpiarBloques(v.bloques);
  return bs.length ? bs : null;
}
