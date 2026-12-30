// Papelera de Proyectos (CONTEXT §8.6): restaurar o vaciar. Lo que hay aquí no aparece en listas, búsqueda ni ZIP.
import { h, fmtMB } from '../../core/dom.js';
import { confirmar } from '../../core/dialogo.js';
import { cargarAjustes } from '../../core/ajustes.js';
import { fmtFecha } from '../../core/ajustes-modelo.js';
import { listarPapelera, restaurarProyecto, restaurarRecurso, vaciarPapelera } from '../../core/proyectos.js';

export async function vistaPapelera(main) {
  const a = await cargarAjustes();
  const estado = h('p.suave', { role: 'status' });
  const avisar = (t) => { estado.textContent = t; };
  const cuerpo = h('div');
  const fecha = (x) => fmtFecha(x.papelera, a.region.zonaHoraria);

  const pintar = async () => {
    const pap = await listarPapelera();
    const fila = (titulo, detalle, restaurar) => h('li.recurso', {},
      h('span.recurso-texto', {}, h('span.recurso-nombre', {}, titulo), h('span.suave.pequeno', {}, detalle)),
      h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Restaurar ${titulo}`, on: { click: restaurar } }, 'Restaurar'));
    if (!pap.total) {
      cuerpo.replaceChildren(h('p.suave', {}, 'La papelera está vacía.'), h('p', {}, h('a.enlace', { href: '#/proyectos' }, 'Volver a Proyectos')));
      return;
    }
    cuerpo.replaceChildren(
      ...(pap.proyectos.length ? [h('h2.titulo-seccion', {}, 'Proyectos'), h('ul.lista', { role: 'list' }, ...pap.proyectos.map((p) => fila(p.nombre,
        `${p.archivos} ${p.archivos === 1 ? 'archivo' : 'archivos'} · ${fmtMB(p.bytes)} · a la papelera el ${fecha(p)}`,
        async () => { await restaurarProyecto(p.id); avisar(`«${p.nombre}» volvió a Proyectos.`); await pintar(); })))] : []),
      ...(pap.recursos.length ? [h('h2.titulo-seccion', {}, 'Archivos'), h('ul.lista', { role: 'list' }, ...pap.recursos.map((r) => fila(r.nombre,
        `${fmtMB(r.size)} · de «${r.proyectoNombre}» · a la papelera el ${fecha(r)}`,
        async () => { await restaurarRecurso(r.id); avisar(`«${r.nombre}» volvió a «${r.proyectoNombre}».`); await pintar(); })))] : []),
      h('div.acciones-fila', {}, h('button.pildora.pildora-peligro', { type: 'button', on: { click: async () => {
        if (!(await confirmar('¿Vaciar la papelera?', `Se borrará de este teléfono todo lo que hay en la papelera (${fmtMB(pap.bytes)}). No se puede deshacer. Las copias ZIP que hayas descargado no se tocan.`, { aceptar: 'Vaciar', peligro: true }))) return;
        const b = await vaciarPapelera(); avisar(`Papelera vaciada: ${fmtMB(b)} liberados.`); await pintar();
      } } }, 'Vaciar papelera')),
      h('p', {}, h('a.enlace', { href: '#/proyectos' }, 'Volver a Proyectos')),
    );
  };
  main.append(
    h('h1.par', {}, 'Papelera. ', h('span.suave', {}, 'Lo borrado espera aquí hasta que la vacíes.')),
    cuerpo, h('div.estado-fijo', {}, estado),
  );
  await pintar();
}
