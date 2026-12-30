// Cursos del perfil (CONTEXT §9.0.a): nombre, código, profesor, sección y periodo. Se archivan al terminar el semestre.
import { h } from '../../core/dom.js';
import { formulario, confirmar } from '../../core/dialogo.js';
import { cargarAjustes, ajustes, guardarAjustes } from '../../core/ajustes.js';
import { ponerCurso, quitarCurso, nombreCurso } from '../../core/ajustes-modelo.js';
import { publicar } from '../../core/events.js';

const CAMPOS = (c) => (c = c || {}, [
  { clave: 'nombre', etiqueta: 'Nombre del curso', valor: c.nombre, requerido: true, mensajeVacio: 'Ponle un nombre al curso.' },
  { clave: 'codigo', etiqueta: 'Código (opcional)', valor: c.codigo },
  { clave: 'seccion', etiqueta: 'Sección (opcional)', valor: c.seccion },
  { clave: 'profesor', etiqueta: 'Profesor o profesora (opcional)', valor: c.profesor },
  { clave: 'periodo', etiqueta: 'Periodo (opcional)', valor: c.periodo },
]);

export async function vistaCursos(main) {
  await cargarAjustes();
  const estado = h('p.suave', { role: 'status' });
  const avisar = (t) => { estado.textContent = t; };
  const cuerpo = h('div');
  const guardar = async (cursos, cursoId, texto) => {
    try { await guardarAjustes({ cursos }); publicar('curso:cambiado', { cursoId }); avisar(texto); await pintar(); }
    catch (e) { avisar(`No se pudo guardar: ${e.message}`); }
  };
  const editar = async (c) => {
    const v = await formulario(c ? 'Editar curso' : 'Nuevo curso', CAMPOS(c), { aceptar: c ? 'Guardar' : 'Añadir' });
    if (!v) return;
    const curso = { ...(c || { id: crypto.randomUUID() }), ...v };
    try { await guardar(ponerCurso(ajustes().cursos, curso), curso.id, c ? 'Curso guardado.' : `«${v.nombre.trim()}» añadido.`); } catch (e) { avisar(e.message); }
  };
  const fila = (c) => h('li.recurso.recurso-apilado', {},
    h('span.recurso-texto', {}, h('span.recurso-nombre', {}, nombreCurso(c)), h('span.suave.pequeno', {}, [c.profesor, c.periodo].filter(Boolean).join(' · ') || ' ')),
    h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Editar ${c.nombre}`, on: { click: () => editar(c) } }, 'Editar'),
    h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `${c.archivado ? 'Recuperar' : 'Archivar'} ${c.nombre}`, on: { click: () =>
      guardar(ponerCurso(ajustes().cursos, { ...c, archivado: !c.archivado }), c.id, c.archivado ? `«${c.nombre}» vuelve a estar activo.` : `«${c.nombre}» archivado.`) } }, c.archivado ? 'Recuperar' : 'Archivar'),
    c.archivado ? h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Quitar ${c.nombre}`, on: { click: async () => {
      if (!(await confirmar('¿Quitar este curso?', `«${c.nombre}» se quitará del perfil. Los proyectos ligados a él se conservan, sin curso.`, { aceptar: 'Quitar', peligro: true }))) return;
      await guardar(quitarCurso(ajustes().cursos, c.id), c.id, 'Curso quitado.');
    } } }, 'Quitar') : '');

  const pintar = async () => {
    const cs = ajustes().cursos; const activos = cs.filter((c) => !c.archivado); const arch = cs.filter((c) => c.archivado);
    cuerpo.replaceChildren(
      activos.length ? h('ul.lista', { role: 'list' }, ...activos.map(fila)) : h('p.suave', {}, 'Aún no hay cursos. Añade los de este periodo para ligarlos a tus proyectos y portadas.'),
      h('div.acciones-fila', {}, h('button.pildora.pildora-prim', { type: 'button', on: { click: () => editar(null) } }, 'Añadir curso')),
      ...(arch.length ? [h('h2.titulo-seccion', {}, 'Archivados'), h('ul.lista', { role: 'list' }, ...arch.map(fila))] : []),
      h('p', {}, h('a.enlace', { href: '#/ajustes' }, 'Volver a Ajustes')),
    );
  };
  main.append(h('h1.par', {}, 'Cursos. ', h('span.suave', {}, 'Las materias de este periodo.')), cuerpo, h('div.estado-fijo', {}, estado));
  await pintar();
}
