// Shell: cabecera, pestañas, router por hash y montaje de vistas y módulos.
import { h, $, $$ } from '../core/dom.js';
import { startRouter } from '../core/router.js';
import { temaActual, fijarTema, siguienteTema, NOMBRE_TEMA, alCambiarTema } from '../core/theme.js';
import { registrarSW, aplicarActualizacion } from '../core/sw-client.js';
import { diag, codigoDeError } from '../core/diag.js';
import { vistaInicio } from './vistas/inicio.js';
import { vistaModulo } from './vistas/modulo.js';
// Las demás vistas se cargan al abrirlas (INSTRUCTIONS §2: el arranque solo trae Inicio y el marco de módulo).

const RUTAS = [
  { pattern: '/', name: 'inicio' }, { pattern: '/proyectos', name: 'proyectos' },
  { pattern: '/ajustes', name: 'ajustes' }, { pattern: '/m/:id', name: 'modulo' },
  { pattern: '/proyectos/papelera', name: 'papelera' }, // antes de :id
  { pattern: '/proyectos/:id', name: 'proyecto' }, { pattern: '/ajustes/diagnostico', name: 'diagnostico' },
  { pattern: '/ajustes/cursos', name: 'cursos' }, { pattern: '/privacidad', name: 'privacidad' }, { pattern: '/creditos', name: 'creditos' },
  { pattern: '/ajustes/:seccion', name: 'ajustes' }, // después de cursos y diagnóstico
];

export function iniciarShell({ version, extras = {} } = {}) {
  const main = $('#contenido');
  const banda = $('#actualizacion');
  let actual = null, primera = true, turno = 0;
  const turnoDe = {}; // id de herramienta → último turno que empezó a montarla
  const ctx = { version, mostrarActualizacion: () => { banda.hidden = false; }, ...extras };

  const bTema = $('.tema');
  const pintarTema = (t) => { $('.tema-texto').textContent = NOMBRE_TEMA[t]; bTema.setAttribute('aria-label', `Tema: ${NOMBRE_TEMA[t].toLowerCase()}. Cambiar tema`); };
  bTema.addEventListener('click', () => fijarTema(siguienteTema(temaActual())));
  alCambiarTema(pintarTema); fijarTema(temaActual());

  $('#aplicar-actualizacion').addEventListener('click', aplicarActualizacion);
  registrarSW({ alHaberActualizacion: ctx.mostrarActualizacion }).catch((e) => diag('sw:error', { modulo: 'nucleo', exito: false, codigo: codigoDeError(e) }));

  startRouter(window, RUTAS, async (r) => {
    const mio = ++turno;
    try { actual?.desmontar?.(); } catch (e) { diag('modulo:desmontar', { modulo: 'nucleo', exito: false, codigo: codigoDeError(e) }); }
    // Un diálogo abierto de la pantalla anterior (p. ej., pedir contraseña) se cierra como «Cancelar».
    for (const d of document.querySelectorAll('dialog.dialogo[open]')) d.close('no');
    actual = null;
    // Cada ruta pinta en su propio contenedor: si el usuario navega mientras una vista carga,
    // la vista vieja escribe en un nodo ya desconectado y no mezcla contenido.
    const zona = h('div');
    main.replaceChildren(zona);
    const enModulo = r.name === 'modulo';
    $('.volver').hidden = !enModulo; $('.marca').hidden = enModulo;
    const pest = enModulo ? 'inicio' : r.name === 'proyecto' || r.name === 'papelera' ? 'proyectos' : ['diagnostico', 'cursos', 'privacidad', 'creditos'].includes(r.name) ? 'ajustes' : r.name;
    $$('.pestanas a').forEach((a) => (a.dataset.pest === pest ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (r.name === 'inicio') await vistaInicio(zona, ctx);
    else if (r.name === 'proyectos') await (await import('./vistas/proyectos.js')).vistaProyectos(zona, ctx);
    else if (r.name === 'ajustes') await (await import('./vistas/ajustes.js')).vistaAjustes(zona, ctx, r.params.seccion);
    else if (r.name === 'proyecto') await (await import('./vistas/proyecto.js')).vistaProyecto(zona, ctx, r.params.id, { resaltar: r.query.archivo });
    else if (r.name === 'diagnostico') await (await import('./vistas/diagnostico.js')).vistaDiagnostico(zona, ctx);
    else if (r.name === 'papelera') await (await import('./vistas/papelera.js')).vistaPapelera(zona, ctx);
    else if (r.name === 'cursos') await (await import('./vistas/cursos.js')).vistaCursos(zona, ctx);
    else if (r.name === 'privacidad') (await import('./vistas/privacidad.js')).vistaPrivacidad(zona, ctx);
    else if (r.name === 'creditos') (await import('./vistas/creditos.js')).vistaCreditos(zona, ctx);
    else if (enModulo) {
      turnoDe[r.params.id] = mio;
      const m = await vistaModulo(zona, ctx, r.params.id);
      // El usuario ya navegó a otra parte. Los módulos son únicos (estado a nivel de módulo): si un turno más nuevo
      // ya montó esta misma herramienta, desmontar la vieja rompería la nueva (medido en Firmar: mataba su editor).
      if (mio !== turno) { if (turnoDe[r.params.id] === mio) m?.desmontar?.(); return; }
      actual = m;
    } else zona.append(h('h1.par', {}, 'No encontrado. ', h('span.suave', {}, 'Esa página no existe.')), h('a.enlace', { href: '#/' }, 'Volver al inicio'));
    if (mio !== turno) return;
    const h1 = zona.querySelector('h1');
    document.title = `${h1 ? h1.firstChild.textContent.replace(/\.\s*$/, '').trim() : 'Mi Uni'} — Mi Uni`;
    if (!primera) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
    primera = false;
  });
}
