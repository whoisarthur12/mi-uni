// Página «Privacidad» (HITO MVP; CONTEXT §1.4, §8.4 y §8.8). Dice qué se queda en el teléfono, qué se conecta y cómo
// comprobarlo. Debe decir la verdad del código: si cambia la red o el almacenamiento, se cambia esta página.
import { h } from '../../core/dom.js';
import { HOSTS_METADATOS, consultasActivas } from '../../core/net-guard.js';
import { CODIGO_FUENTE } from '../../core/version.js';

const externo = (href, texto) => h('a.enlace', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);
const seccion = (titulo, ...hijos) => [h('h2.titulo-seccion', {}, titulo), h('div.pila.texto-largo', {}, ...hijos)];
const lista = (...items) => h('ul.lista-texto', {}, ...items.map((t) => h('li', {}, t)));

export function vistaPrivacidad(main) {
  const hosts = Object.values(HOSTS_METADATOS).map((u) => new URL(u).host);
  main.append(
    h('h1.par', {}, 'Privacidad. ', h('span.suave', {}, 'Tus archivos no salen de tu teléfono.')),
    ...seccion('Qué se queda en tu teléfono',
      h('p', {}, 'Todo lo que haces en Mi Uni se procesa y se guarda en este navegador, en este teléfono o computador:'),
      lista('Los PDF, imágenes y textos que abres, y los archivos que crea la app.', 'Tus proyectos, tu perfil, tus materias y tus ajustes.', 'Tus firmas y tus fuentes y bibliografías.', 'El diagnóstico, si lo activas.'),
      h('p', {}, 'No hay cuentas ni servidor propio: nadie más puede ver esos datos. Por eso también conviene hacer la «Copia de todo» de Ajustes: si borras los datos del navegador o pierdes el teléfono, solo esa copia los recupera.')),
    ...seccion('Qué se conecta a internet',
      h('p', {}, `La app se descarga de ${location.host} (GitHub Pages), como cualquier página web: GitHub ve tu dirección IP al descargarla, pero no recibe tus archivos ni tus datos. Las herramientas pesadas se bajan de ese mismo sitio solo cuando las abres o pulsas «Descargar».`),
      h('p', {}, 'Única excepción: en «Citas y bibliografía», al pulsar «Buscar» con un DOI o un ISBN, se envía solo ese número a:'),
      lista(...hosts),
      h('p', {}, `Sin cookies, sin decirles desde qué página llegas y sin nada más tuyo. Ahora están ${consultasActivas() ? 'activadas' : 'desactivadas'}; puedes apagarlas en `, h('a.enlace', { href: '#/ajustes/red' }, 'Ajustes › Red'), '.')),
    ...seccion('Qué no hay',
      lista('Analítica, publicidad ni rastreadores.', 'Letras, librerías o imágenes traídas de otros sitios: todo viene de este.', 'Envío automático de errores: el diagnóstico es local, opcional y viene apagado; copiarlo para mandarlo lo decides tú.')),
    ...seccion('Cómo comprobarlo',
      h('p', {}, 'El navegador aplica una regla de seguridad (CSP) que bloquea cualquier conexión a otros sitios que no sean este y los tres de arriba. En ', h('a.enlace', { href: '#/ajustes/red' }, 'Ajustes › Red'), ' ves cuántas peticiones hizo la app en esta sesión, y en un computador puedes mirarlas todas en las herramientas de desarrollo del navegador (pestaña «Red»).'),
      h('p', {}, 'El código es abierto (AGPL-3.0): cualquiera puede revisarlo. ', externo(CODIGO_FUENTE, 'Ver el código fuente'), '.')),
    h('p', {}, h('a.enlace', { href: '#/creditos' }, 'Créditos y licencias')),
  );
}
