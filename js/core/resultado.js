// Ventana «PDF listo» común a las herramientas de la Caja PDF: cifra, nombre, avisos y las acciones de siempre
// (descargar, guardar en…, compartir, guardar en un proyecto), más las que añada cada herramienta.
import { h, fmtMB, descargarBlob } from './dom.js';
import { guardarArchivo, puedeElegirDondeGuardar, puedeCompartir, compartirArchivos, comoArchivo } from './files.js';
import { guardarEnProyectoUI } from './elegir-proyecto.js';

/**
 * Pinta la ventana en `contenedor`, lo muestra y le da el foco.
 * { id, blob, nombre, paginas, avisos?: string[], origen, avisar(texto), extra?: Element[] }
 */
export function ventanaResultado(contenedor, { id, blob, nombre, paginas, avisos = [], origen, avisar, extra = [] }) {
  const archivo = comoArchivo(blob, nombre, 'application/pdf');
  contenedor.replaceChildren(h('div.ventana', { tabindex: '-1', 'aria-labelledby': `t-res-${id}` },
    h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: `t-res-${id}` }, 'PDF listo')),
    h('div.ventana-cuerpo', {},
      h('p.cifra', {}, `${paginas} ${paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(blob.size)}`),
      h('p.suave', { id: `nombre-${id}` }, nombre),
      ...avisos.map((t) => h('p.suave.pequeno', {}, t)),
      h('p.suave.pequeno', {}, 'Se comprobó que abre y que tiene todas sus páginas. El original no se tocó.'),
      h('div.acciones', {},
        h('button.pildora.pildora-prim', { type: 'button', on: { click: () => descargarBlob(blob, nombre) } }, 'Descargar'),
        puedeElegirDondeGuardar() ? h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { if ((await guardarArchivo(blob, nombre)) === 'guardado') avisar('Guardado donde elegiste.'); } } }, 'Guardar en…') : '',
        puedeCompartir([archivo]) ? h('button.pildora.pildora-sec', { type: 'button', on: { click: () => compartirArchivos([archivo], { titulo: nombre }) } }, 'Compartir') : '',
        h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const m = await guardarEnProyectoUI([blob], [nombre], { origen }); if (m) avisar(m); } } }, 'Guardar en un proyecto'),
        ...extra))));
  contenedor.hidden = false;
  contenedor.firstChild.focus();
}
