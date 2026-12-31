import { h } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { buscar, indice } from '../../core/search.js';
import { cargarAjustes } from '../../core/ajustes.js';
import { listarProyectos, listarTodosRecursos } from '../../core/proyectos.js';
import { estadoRespaldo, masUrgente } from '../../core/respaldo.js';
import { marcaEstado } from './proyectos.js';
import { HERRAMIENTAS } from '../registry.js';
import { CODIGO_FUENTE } from '../../core/version.js';

function tarjeta(t) {
  const cuerpo = [icono(t.icono), h('span.tarjeta-titulo', {}, t.nombre), h('span.tarjeta-desc', {}, t.desc)];
  if (t.estado === 'disponible') {
    return h('li', {}, h('a.tarjeta.tarjeta-activa', { href: `#/m/${t.id}` }, ...cuerpo, h('span.enlace', {}, 'Abrir ', icono('flecha', { tam: 16 }))));
  }
  return h('li', {}, h('div.tarjeta.tarjeta-pronto', {}, ...cuerpo, h('span.pronto', {}, 'Próximamente')));
}

/** Aviso de respaldo (ADR-006): el proyecto más urgente, con enlace para respaldarlo. */
function aviso(urgente) {
  const { p, e } = urgente;
  const texto = e.nivel === 'nunca'
    ? `«${p.nombre}» nunca se ha respaldado. Si el navegador borra sus datos, se perdería.`
    : `«${p.nombre}» lleva ${e.diasSinRespaldo} días sin copia. Si el navegador borra sus datos, se perderían los cambios.`;
  return h('div.aviso', { role: 'status' }, icono('aviso'),
    h('div.aviso-cuerpo', {}, h('p.aviso-titulo', {}, 'Cambios sin respaldar'), h('p.suave', {}, texto),
      h('a.pildora.pildora-sec', { href: `#/proyectos/${encodeURIComponent(p.id)}` }, 'Respaldar ahora')));
}

const enlaceProy = (id, archivo) => `#/proyectos/${encodeURIComponent(id)}${archivo ? `?archivo=${encodeURIComponent(archivo)}` : ''}`;
const filaProyecto = (p, a) => h('li.fila-proy', {}, h('a', { href: enlaceProy(p.id) },
  h('span.fila-nombre', {}, p.nombre), a ? marcaEstado(estadoRespaldo(p, new Date(), a.datos.avisoRespaldoDias)) : ''));
const filaArchivo = (r, proyecto) => h('li.fila-proy', {}, h('a', { href: enlaceProy(r.proyectoId, r.id) },
  h('span.fila-nombre', {}, r.nombre), h('span.suave.pequeno', {}, proyecto)));

/**
 * Inicio con buscador global (ADR-014): sin texto muestra las herramientas y los proyectos recientes;
 * con texto, herramientas, proyectos y archivos guardados que coinciden. Todo en el dispositivo.
 */
/** Herramientas agrupadas por categoría, en el orden del registro. */
export function porCategoria(hs) {
  const m = new Map();
  for (const x of hs) { const c = x.categoria || 'Otras'; if (!m.has(c)) m.set(c, []); m.get(c).push(x); }
  return [...m];
}

export async function vistaInicio(main) {
  let ps = [], rs = [], a = null;
  try { [a, ps, rs] = await Promise.all([cargarAjustes(), listarProyectos(), listarTodosRecursos()]); } catch { /* sin almacenamiento: inicio igual */ }
  const ix = indice({ herramientas: HERRAMIENTAS, proyectos: ps, recursos: rs });
  const nombreProy = new Map(ps.map((p) => [p.id, p.nombre]));
  const urgente = a && masUrgente(ps, new Date(), a.datos.avisoRespaldoDias);

  const contador = h('p.sr', { role: 'status', 'aria-live': 'polite' });
  const zona = h('div');
  const pintar = (q = '') => {
    if (!q.trim()) {
      contador.textContent = '';
      zona.replaceChildren(
        h('h2.titulo-seccion', {}, 'Herramientas'),
        ...porCategoria(HERRAMIENTAS).flatMap(([cat, hs]) => [h('h3.titulo-cat', {}, cat), h('ul.rejilla', { role: 'list', 'aria-label': `Herramientas de ${cat}` }, ...hs.map(tarjeta))]),
        ...(ps.length ? [h('h2.titulo-seccion', {}, 'Proyectos recientes'), h('ul.lista', { role: 'list' }, ...ps.slice(0, 3).map((p) => filaProyecto(p, a)))] : []),
      );
      return;
    }
    const r = buscar(q, ix);
    const de = (t) => r.filter((e) => e.tipo === t).map((e) => e.ref);
    const [hs, pr, ar] = [de('herramienta'), de('proyecto'), de('archivo')];
    contador.textContent = r.length ? `${r.length} ${r.length === 1 ? 'resultado' : 'resultados'}` : 'Sin resultados';
    zona.replaceChildren(...(r.length ? [
      ...(hs.length ? [h('h2.titulo-seccion', {}, 'Herramientas'), h('ul.rejilla', { role: 'list' }, ...hs.map(tarjeta))] : []),
      ...(pr.length ? [h('h2.titulo-seccion', {}, 'Proyectos'), h('ul.lista', { role: 'list' }, ...pr.map((p) => filaProyecto(p, a)))] : []),
      ...(ar.length ? [h('h2.titulo-seccion', {}, 'Archivos'), h('ul.lista', { role: 'list' }, ...ar.slice(0, 20).map((x) => filaArchivo(x, nombreProy.get(x.proyectoId))))] : []),
    ] : [h('p.suave', {}, `Nada coincide con «${q.trim()}». Prueba con otra palabra, por ejemplo «comprimir» o el nombre de un proyecto.`)]));
  };
  const entrada = h('input', { type: 'search', placeholder: 'Buscar en Mi Uni', autocomplete: 'off', enterkeyhint: 'search', on: { input: (e) => pintar(e.target.value) } });
  main.append(
    h('h1.par', {}, 'Hola. ', h('span.suave', {}, 'Tus herramientas de la universidad, en este teléfono.')),
    urgente ? aviso(urgente) : '',
    h('label.buscar', {}, h('span.sr', {}, 'Buscar herramientas, proyectos y archivos'), icono('buscar', { tam: 20 }), entrada),
    contador,
    zona,
    // Aviso de privacidad breve y permanente (CONTEXT §10) y el código fuente a mano (AGPL).
    h('footer.pie.pie-inicio', {},
      h('p.suave.pequeno', { id: 'aviso-privacidad' }, 'Tus archivos no salen de tu teléfono: todo se procesa aquí, sin cuentas ni servidores.'),
      h('div.acciones-fila', {},
        h('a.enlace', { href: '#/privacidad' }, 'Privacidad'),
        h('a.enlace', { href: '#/creditos' }, 'Créditos y licencias'),
        h('a.enlace', { href: CODIGO_FUENTE, target: '_blank', rel: 'noopener noreferrer' }, 'Código fuente'))),
  );
  pintar();
}
