// Copia completa (INSTRUCTIONS Fase 1, `backup.js`): perfil, ajustes y TODOS los proyectos en un solo ZIP.
// Estructura: respaldo.json (formato, fecha, ajustes, índice) + proyectos/<n>.zip, cada uno el mismo ZIP que
// «Respaldar en ZIP» de ese proyecto (se puede sacar e importar suelto). Sin compresión y sin copiar los datos:
// la memoria es la de un proyecto a la vez. Lo que está en la papelera no entra.
// Con contraseña, el ZIP entero se cifra (cifrado.js, ADR-015) y sale como .miuni.
// Restaurar: cada proyecto se importa con importarProyecto() (verificación trozo a trozo; si ya existe, copia).
// Los ajustes de la copia reemplazan a los actuales solo si el usuario lo pide.
import { crc32Blob, buildZip, readZip } from './zip.js';
import { leerHorarioFijado, publicarHorarioFijado } from './horario-fijado.js';
import { listarProyectos, exportarProyecto, importarProyecto, marcarRespaldo } from './proyectos.js';
import { listarFuentes, importarFuentes } from './fuentes.js';
import { ajustes, cargarAjustes, reemplazarAjustes } from './ajustes.js';
import { normalizar } from './ajustes-modelo.js';
import { leer, escribir } from './db.js';
import { cifrar, descifrar, estaCifrado } from './cifrado.js';

export const FORMATO_RESPALDO = 'mi-uni-respaldo/1';
const error = (msg, code) => Object.assign(new Error(msg), { code });
export const nombreRespaldo = (fecha = new Date(), cifrada = false) => `Mi Uni - copia ${cifrada ? 'cifrada' : 'completa'} ${fecha.toISOString().slice(0, 10)}.${cifrada ? 'miuni' : 'zip'}`;
export { estaCifrado };

/** Devuelve { zip, nombre, bytes, proyectos, cifrada }. Con `contrasena`, la copia sale cifrada (cifrado.js). alAvanzar(hechos, total) por proyecto. */
export async function exportarTodo({ alAvanzar, contrasena, alCifrar } = {}) {
  await cargarAjustes();
  const ps = await listarProyectos();
  const entradas = []; const indice = [];
  for (let i = 0; i < ps.length; i++) {
    const r = await exportarProyecto(ps[i].id, { marcar: false }); // se marca solo si la copia se guarda (marcarCopia)
    const name = `proyectos/${String(i + 1).padStart(3, '0')}.zip`;
    entradas.push({ name, blob: r.zip, crc32: await crc32Blob(r.zip) });
    indice.push({ archivo: name, id: ps[i].id, bytes: r.bytes });
    alAvanzar?.(i + 1, ps.length);
  }
  const fecha = new Date();
  const man = new Blob([JSON.stringify({ formato: FORMATO_RESPALDO, exportado: fecha.toISOString(), ajustes: ajustes(), proyectos: indice, fuentes: await listarFuentes(), horarios: (await leer('ajustes', 'horarios').catch(() => null)) || undefined, horarioFijado: (await leerHorarioFijado()) || undefined }, null, 1)], { type: 'application/json' });
  let zip = buildZip([{ name: 'respaldo.json', blob: man, crc32: await crc32Blob(man) }, ...entradas]);
  if (contrasena) zip = await cifrar(zip, contrasena, { alAvanzar: alCifrar });
  return { zip, nombre: nombreRespaldo(fecha, !!contrasena), bytes: zip.size, proyectos: ps.length, cifrada: !!contrasena, ids: ps.map((p) => p.id), fecha: fecha.toISOString() };
}

/** Tras guardar de verdad la copia completa (no si se canceló): sus proyectos quedan respaldados en su fecha. */
export const marcarCopia = (r) => marcarRespaldo(r.ids || [], r.fecha);

/**
 * Lee la copia sin escribir nada: { exportado, proyectos, bytes, ajustes, cifrada } para confirmar antes de restaurar.
 * Una copia cifrada sin `contrasena` lanza code 'NECESITA_CONTRASENA'; con una errónea, 'CONTRASENA'.
 */
export async function leerRespaldo(file, { contrasena } = {}) {
  const cifrada = await estaCifrado(file);
  if (cifrada && !contrasena) throw error('Esta copia está cifrada: hace falta su contraseña.', 'NECESITA_CONTRASENA');
  if (cifrada) file = await descifrar(file, contrasena);
  let ents; try { ents = await readZip(file); } catch (e) { throw error(`El archivo no es un ZIP válido (${e.message}).`, 'NO_RESPALDO'); }
  const me = ents.find((e) => e.name === 'respaldo.json');
  if (!me) {
    if (ents.some((e) => e.name === 'proyecto.json')) throw error('Este ZIP es la copia de un solo proyecto: impórtalo desde Proyectos.', 'ES_PROYECTO');
    throw error('Este ZIP no es una copia completa de Mi Uni (falta respaldo.json).', 'NO_RESPALDO');
  }
  let man; try { man = JSON.parse(await (await me.blob()).text()); } catch { throw error('El respaldo.json del ZIP está dañado.', 'ZIP_INVALIDO'); }
  if (man.formato !== FORMATO_RESPALDO) throw error(`Formato de copia no reconocido: ${man.formato}`, 'NO_RESPALDO');
  const porNombre = new Map(ents.map((e) => [e.name, e]));
  for (const p of man.proyectos || []) if (!porNombre.has(p.archivo)) throw error(`Falta ${p.archivo} en la copia.`, 'ZIP_INVALIDO');
  return { cifrada, exportado: man.exportado, proyectos: (man.proyectos || []).length, fuentes: Array.isArray(man.fuentes) ? man.fuentes.length : 0, bytes: (man.proyectos || []).reduce((a, p) => a + (p.bytes || 0), 0), ajustes: normalizar(man.ajustes), _ents: porNombre, _man: man };
}

/**
 * Restaura una copia completa. Los proyectos se añaden (si uno ya existe, entra como copia); si `conAjustes`,
 * el perfil y los ajustes de la copia reemplazan a los actuales. Si un proyecto falla, los ya importados se
 * quedan y el error dice cuál falló. Devuelve { proyectos, copias, bytes, ajustes }.
 */
export async function importarTodo(fileOInfo, { conAjustes = false, alAvanzar, contrasena } = {}) {
  // Acepta lo que devolvió leerRespaldo() (así una copia cifrada no se descifra dos veces) o el archivo.
  const r = fileOInfo?._man ? fileOInfo : await leerRespaldo(fileOInfo, { contrasena });
  let copias = 0, bytes = 0, hechos = 0;
  for (const p of r._man.proyectos) {
    const e = r._ents.get(p.archivo);
    try {
      const res = await importarProyecto(await e.blob(), { alAvanzar: alAvanzar && ((b) => alAvanzar(bytes + b, r.bytes)) });
      if (res.copia) copias++; bytes += res.bytes; hechos++;
    } catch (x) {
      throw error(`Se restauraron ${hechos} de ${r.proyectos} proyectos. Falló ${p.archivo}: ${x.message}`, x.code || 'ZIP_INVALIDO');
    }
  }
  // Fuentes (bloque 16): se suman a la biblioteca; las que ya están (mismo id, DOI, ISBN o título y año) no se duplican.
  const fu = Array.isArray(r._man.fuentes) ? await importarFuentes(r._man.fuentes, { conservarIds: true }) : { nuevas: 0 };
  // Materias y secciones del armador de horarios: con los ajustes, o si aquí no hay ninguna todavía.
  if (r._man.horarios && typeof r._man.horarios === 'object' && Array.isArray(r._man.horarios.materias) && (conAjustes || !(await leer('ajustes', 'horarios').catch(() => null))?.materias?.length)) {
    await escribir('ajustes', 'horarios', r._man.horarios); // el armador lo normaliza al abrirlo
    // El contrato del horario fijado (para Plantillas). Las copias anteriores no lo traen: Horarios lo publica al abrirse.
    await publicarHorarioFijado(r._man.horarioFijado || null);
  }
  if (conAjustes) await reemplazarAjustes(r.ajustes); // publica perfil:actualizado
  return { proyectos: hechos, copias, bytes, ajustes: conAjustes, fuentes: fu.nuevas };
}
