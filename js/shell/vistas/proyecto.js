// Panel de un proyecto: archivos, respaldo ZIP, herramientas sugeridas, curso, renombrar y papelera (CONTEXT §9.0.b).
import { h, fmtMB, descargarBlob } from '../../core/dom.js';
import { confirmar, pedirTexto, formulario } from '../../core/dialogo.js';
import { cargarAjustes } from '../../core/ajustes.js';
import { fmtFecha, nombreCurso } from '../../core/ajustes-modelo.js';
import { plantilla } from '../../core/plantillas.js';
import { obtenerProyecto, listarRecursos, leerRecurso, aPapeleraRecurso, aPapeleraProyecto, renombrarProyecto, cambiarCursoProyecto } from '../../core/proyectos.js';
import { estadoRespaldo, fraseRespaldo } from '../../core/respaldo.js';
import { marcaEstado, respaldar, subtituloProyecto } from './proyectos.js';
import { icono } from '../../core/icons.js';
import { herramienta } from '../registry.js';
import { guardarArchivo, puedeElegirDondeGuardar, puedeCompartir, compartirArchivos, comoArchivo } from '../../core/files.js';

const nombreOrigen = (o) => herramienta(o)?.nombre || o; // id del módulo → nombre visible

export async function vistaProyecto(main, ctx, id, { resaltar } = {}) {
  const a = await cargarAjustes();
  const estado = h('p.suave', { role: 'status' });
  const avisar = (t) => { estado.textContent = t; };
  const cuerpo = h('div');
  main.append(cuerpo, h('div.estado-fijo', {}, estado));

  const pintar = async () => {
    const p = await obtenerProyecto(id).catch(() => null);
    if (!p || p.importando || p.papelera) {
      cuerpo.replaceChildren(h('h1.par', {}, 'No encontrado. ', h('span.suave', {}, 'Ese proyecto no existe o se borró.')), h('a.enlace', { href: '#/proyectos' }, 'Ver proyectos'));
      return;
    }
    const rs = await listarRecursos(id);
    // Blobs armados de antemano (sin copiar datos): la hoja de compartir exige el gesto del usuario sin esperas antes.
    const blobs = new Map(await Promise.all(rs.map(async (x) => [x.id, await leerRecurso(x.id)])));
    const compartible = rs.length > 0 && puedeCompartir([comoArchivo(new Blob([]), 'x.pdf', 'application/pdf')]);
    const e = estadoRespaldo(p, new Date(), a.datos.avisoRespaldoDias);
    const filas = rs.map((r) => h('li.recurso.recurso-apilado', r.id === resaltar ? { 'aria-current': 'true', tabindex: '-1' } : {},
      h('span.recurso-texto', {}, h('span.recurso-nombre', {}, r.nombre), h('span.suave.pequeno', {}, `${fmtMB(r.size)} · ${fmtFecha(r.creado, a.region.zonaHoraria)}${r.origen ? ` · ${nombreOrigen(r.origen)}` : ''}`)),
      h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Descargar ${r.nombre}`, on: { click: async () => { const b = await leerRecurso(r.id); descargarBlob(b, r.nombre); } } }, 'Descargar'),
      // Compartir y «Guardar en…» deben abrirse con el gesto del usuario: se usa el Blob ya leído (leerRecurso no copia datos).
      compartible ? h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Compartir ${r.nombre}`, on: { click: () => compartirArchivos([comoArchivo(blobs.get(r.id), r.nombre, r.mime)]) } }, 'Compartir') : '',
      puedeElegirDondeGuardar() ? h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Guardar ${r.nombre} en…`, on: { click: async () => {
        if ((await guardarArchivo(blobs.get(r.id), r.nombre, { tipo: r.mime })) === 'guardado') avisar(`«${r.nombre}» guardado donde elegiste.`);
      } } }, 'Guardar en…') : '',
      h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Quitar ${r.nombre}`, on: { click: async () => {
        await aPapeleraRecurso(r.id); avisar(`«${r.nombre}» está en la papelera de Proyectos. Puedes restaurarlo desde ahí.`); await pintar();
      } } }, 'Quitar'),
    ));
    const sug = plantilla(p.plantilla).sugiere.map(herramienta).filter(Boolean);
    const sub = subtituloProyecto(p, a.cursos);
    cuerpo.replaceChildren(
      h('h1.par', {}, `${p.nombre}. `, h('span.suave', {}, `${rs.length} ${rs.length === 1 ? 'archivo' : 'archivos'}, ${fmtMB(rs.reduce((s, r) => s + r.size, 0))}.`)),
      sub ? h('p.suave', {}, sub) : '',
      h('div.banda', {},
        h('p', {}, fraseRespaldo(p, a.region.zonaHoraria), ' ', marcaEstado(e)),
        h('button.pildora.pildora-prim', { type: 'button', on: { click: async (ev) => { ev.target.disabled = true; try { avisar(await respaldar(id)); await pintar(); } catch (x) { avisar(x.message); ev.target.disabled = false; } } } }, 'Respaldar en ZIP'),
      ),
      h('h2.titulo-seccion', {}, 'Archivos'),
      rs.length ? h('ul.lista', { role: 'list' }, ...filas)
        : h('p.suave', {}, 'Sin archivos todavía. Al terminar en una herramienta (por ejemplo, Comprimir PDF), elige «Guardar en un proyecto».'),
      ...(sug.length ? [h('h2.titulo-seccion', {}, 'Herramientas sugeridas'),
        h('ul.lista', { role: 'list' }, ...sug.map((t) => h('li.fila-proy', {}, t.estado === 'disponible'
          ? h('a', { href: `#/m/${t.id}` }, h('span.fila-nombre', {}, t.nombre), icono('flecha', { tam: 16 }))
          : h('span.fila-pronto', {}, h('span.fila-nombre', {}, t.nombre), h('span.suave.pequeno', {}, 'Próximamente')))))] : []),
      h('h2.titulo-seccion', {}, 'Proyecto'),
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
          const n = await pedirTexto('Cambiar nombre', { etiqueta: 'Nombre', valor: p.nombre }, { aceptar: 'Guardar' });
          if (n == null) return;
          try { await renombrarProyecto(id, n); avisar('Nombre cambiado.'); await pintar(); } catch (x) { avisar(x.message); }
        } } }, 'Cambiar nombre'),
        a.cursos.length ? h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
          const v = await formulario('Curso del proyecto', [{ clave: 'cursoId', etiqueta: 'Curso', tipo: 'select', valor: p.cursoId || '',
            opciones: [['', 'Sin curso'], ...a.cursos.filter((c) => !c.archivado || c.id === p.cursoId).map((c) => [c.id, nombreCurso(c)])] }]);
          if (!v) return;
          await cambiarCursoProyecto(id, v.cursoId || null); avisar('Curso cambiado.'); await pintar();
        } } }, 'Cambiar curso') : '',
        h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
          const ok = await confirmar('¿Mover el proyecto a la papelera?', `«${p.nombre}» y sus ${rs.length} ${rs.length === 1 ? 'archivo' : 'archivos'} irán a la papelera de Proyectos. Seguirán ocupando espacio hasta que la vacíes, y puedes restaurarlos.`, { aceptar: 'Mover a la papelera' });
          if (!ok) return;
          await aPapeleraProyecto(id); location.hash = '#/proyectos';
        } } }, 'Mover a la papelera'),
      ),
      h('p', {}, h('a.enlace', { href: '#/proyectos' }, 'Todos los proyectos')),
    );
  };
  await pintar();
  // Desde el buscador: lleva la vista al archivo elegido (solo la primera vez).
  const marcado = resaltar && cuerpo.querySelector('.recurso[aria-current]');
  if (marcado) requestAnimationFrame(() => { marcado.scrollIntoView({ block: 'center' }); marcado.focus({ preventScroll: true }); });
  resaltar = null;
}
