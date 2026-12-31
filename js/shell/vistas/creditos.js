// Página «Créditos y licencias» (HITO MVP; INSTRUCTIONS §8): la licencia de Mi Uni, el enlace al código fuente
// (obligación AGPL) y las librerías incluidas, generadas desde js/vendor/VERSIONS.md (tools/gen-creditos.mjs).
import { h } from '../../core/dom.js';
import { CODIGO_FUENTE, SHELL_VERSION } from '../../core/version.js';
import { CREDITOS } from '../creditos-datos.js';

const externo = (href, texto) => h('a.enlace', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);

export function vistaCreditos(main) {
  main.append(
    h('h1.par', {}, 'Créditos y licencias. ', h('span.suave', {}, 'Mi Uni es software libre.')),
    h('div.pila.texto-largo', {},
      h('p', {}, 'Mi Uni se publica con la licencia ', h('strong', {}, 'GNU AGPL-3.0'), ': puedes usarla, estudiarla, cambiarla y compartirla. Si publicas una versión modificada, también tienes que ofrecer su código fuente.'),
      h('div.acciones-fila', {},
        externo(CODIGO_FUENTE, 'Código fuente'),
        externo(`${CODIGO_FUENTE}/blob/main/LICENSE`, 'Texto de la licencia'),
        externo(`${CODIGO_FUENTE}/blob/main/LICENSES.md`, 'Fuentes y licencias de cada librería')),
      h('p.suave.pequeno', {}, `Versión del shell: ${SHELL_VERSION}. El código de esta versión está en el historial del repositorio.`)),
    h('h2.titulo-seccion', {}, 'Librerías y recursos incluidos'),
    h('p.suave', {}, 'Todo viene dentro de la app (nada se trae de otros sitios). Gracias a sus autores.'),
    h('ul.lista.lista-creditos', { id: 'creditos' }, ...CREDITOS.map((c) => h('li.credito', {},
      h('p.credito-nombre', {}, c.paquete),
      h('p.suave.pequeno', {}, `Versión ${c.version} · Licencia ${c.licencia}`),
      c.motivo ? h('p.suave.pequeno', {}, `Se usa para: ${c.motivo.charAt(0).toLowerCase()}${c.motivo.slice(1)}`) : ''))),
    h('p', {}, h('a.enlace', { href: '#/privacidad' }, 'Privacidad')),
  );
}
