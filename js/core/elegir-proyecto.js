// Diálogos compartidos por las herramientas para leer de un proyecto o guardar en él (sin acoplar módulos entre sí).
import { h, fmtMB } from './dom.js';
import { pedirTexto } from './dialogo.js';
import { listarProyectos, listarRecursos, leerRecurso, guardarRecurso, crearProyecto } from './proyectos.js';

/** Diálogo con una lista de opciones (radio). Devuelve el valor elegido o null. multiple: devuelve un array. */
export function elegirDeLista(titulo, opciones, { multiple = false, aceptar = 'Elegir' } = {}) {
  return new Promise((resolve) => {
    const nombre = 'op-' + Math.random().toString(36).slice(2);
    const items = opciones.map((o, i) => h('label.opcion', {}, h('input', { type: multiple ? 'checkbox' : 'radio', name: nombre, value: o.valor, checked: !multiple && i === 0 }),
      h('span', {}, h('span.opcion-titulo', {}, o.texto), o.detalle ? h('span.suave.pequeno', {}, o.detalle) : '')));
    const form = h('form.dialogo-cuerpo', { method: 'dialog' }, h('h2.dialogo-titulo', { id: 'dlg-l' }, titulo), h('div.opciones.lista-dialogo', {}, ...items),
      h('div.acciones', {}, h('button.pildora.pildora-prim', { type: 'submit', value: 'ok' }, aceptar), h('button.pildora.pildora-sec', { type: 'button', on: { click: () => d.close('no') } }, 'Cancelar')));
    const d = h('dialog.dialogo', { 'aria-labelledby': 'dlg-l' }, form);
    d.addEventListener('close', () => {
      const ok = d.returnValue === 'ok';
      const v = !ok ? null : multiple ? [...form.querySelectorAll('input:checked')].map((x) => x.value) : form.querySelector('input:checked')?.value || null;
      d.remove(); resolve(multiple && v && !v.length ? null : v);
    });
    document.body.append(d); d.showModal();
  });
}

const esPdf = (r) => /pdf/i.test(r.mime) || /\.pdf$/i.test(r.nombre);

/**
 * Elige recursos guardados en los proyectos que cumplan `filtro(recurso)`. Devuelve [{ blob, nombre, tipo }] (vacío si
 * cancela) o null si no hay ninguno.
 */
export async function elegirDeProyecto({ filtro, titulo, multiple = false }) {
  const ps = await listarProyectos().catch(() => []);
  const hay = [];
  for (const p of ps) for (const r of await listarRecursos(p.id)) if (filtro(r)) hay.push({ p, r });
  if (!hay.length) return null;
  const v = await elegirDeLista(titulo, hay.map(({ p, r }) => ({ valor: r.id, texto: r.nombre, detalle: `${p.nombre} · ${fmtMB(r.size)}` })), { multiple });
  if (!v) return [];
  const ids = multiple ? v : [v];
  return Promise.all(ids.map(async (id) => { const { r } = hay.find((x) => x.r.id === id); return { blob: await leerRecurso(r.id), nombre: r.nombre, tipo: r.tipo }; }));
}

/** Elige PDFs guardados en los proyectos. Devuelve [{ blob, nombre }] (vacío si cancela) o null si no hay ninguno. */
export const elegirPdfDeProyecto = ({ multiple = false } = {}) => elegirDeProyecto({ filtro: esPdf, titulo: multiple ? 'Elige los PDF' : 'Elige un PDF', multiple });

/** Guarda blobs en un proyecto existente o nuevo. Devuelve el mensaje para el usuario, o null si canceló. */
export async function guardarEnProyectoUI(blobs, nombres, { origen, tipo = 'documento' }) {
  const ps = await listarProyectos().catch(() => []);
  let pid = await elegirDeLista('Guardar en un proyecto', [...ps.map((p) => ({ valor: p.id, texto: p.nombre })), { valor: '__nuevo', texto: 'Nuevo proyecto…' }]);
  if (!pid) return null;
  try {
    if (pid === '__nuevo') {
      const n = await pedirTexto('Nuevo proyecto', { etiqueta: 'Nombre', mensajeVacio: 'Ponle un nombre al proyecto.' }, { aceptar: 'Crear' });
      if (n == null) return null;
      pid = (await crearProyecto(n)).id;
    }
    // tipo: uno para todos, o una lista (uno por archivo: p. ej., el horario y sus exportaciones).
    for (let i = 0; i < blobs.length; i++) await guardarRecurso(pid, blobs[i], { nombre: nombres[i], origen, tipo: Array.isArray(tipo) ? tipo[i] : tipo });
    return `Guardado en el proyecto (${blobs.length} ${blobs.length === 1 ? 'archivo' : 'archivos'}). Recuerda respaldarlo.`;
  } catch (e) { return `No se pudo guardar: ${e.message}`; }
}
