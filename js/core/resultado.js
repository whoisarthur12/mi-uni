// Ventana «PDF listo» común a las herramientas de la Caja PDF: cifra, nombre, avisos y las acciones de siempre
// (descargar, guardar en…, compartir, guardar en un proyecto), más las que añada cada herramienta.
import { h, fmtMB, descargarBlob } from './dom.js';
import { guardarArchivo, puedeElegirDondeGuardar, puedeCompartir, compartirArchivos, comoArchivo } from './files.js';
import { guardarEnProyectoUI } from './elegir-proyecto.js';
import { enviarA, SEGUIR_PDF } from './traspaso.js';

/** Botones «Seguir con este PDF»: Comprimir, Unir… (menos la herramienta de origen). Para las ventanas propias. */
export function seguirCon(archivos, origen) {
  return h('div.seguir-con', {}, h('span.suave.pequeno', {}, archivos.length > 1 ? 'Seguir con estos PDF:' : 'Seguir con este PDF:'),
    ...SEGUIR_PDF.filter((s) => s.destino !== origen).map((s) => h('button.pildora.pildora-sec', { type: 'button', 'data-seguir': s.destino, on: { click: () => enviarA(s.destino, archivos, { origen }) } }, s.etiqueta)));
}

/**
 * Pinta la ventana en `contenedor`, lo muestra y le da el foco.
 * { id, blob, nombre, paginas, avisos?: string[], origen, avisar(texto), extra?: Element[] }
 * Para otros archivos (ZIP, imagen): titulo, tipo (MIME), cifra (texto en vez de «N páginas») y nota (o '' sin nota).
 */
export function ventanaResultado(contenedor, { id, blob, nombre, paginas, avisos = [], origen, avisar, extra = [], titulo = 'PDF listo', tipo = 'application/pdf', tipoRecurso = 'documento', seguir = true, cifra, nota = 'Se comprobó que abre y que tiene todas sus páginas. El original no se tocó.' }) {
  const archivo = comoArchivo(blob, nombre, tipo);
  contenedor.replaceChildren(h('div.ventana', { tabindex: '-1', 'aria-labelledby': `t-res-${id}` },
    h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: `t-res-${id}` }, titulo)),
    h('div.ventana-cuerpo', {},
      h('p.cifra', {}, `${cifra ?? `${paginas} ${paginas === 1 ? 'página' : 'páginas'}`} · ${fmtMB(blob.size)}`),
      h('p.suave', { id: `nombre-${id}` }, nombre),
      ...avisos.map((t) => h('p.suave.pequeno', {}, t)),
      nota ? h('p.suave.pequeno', {}, nota) : '',
      h('div.acciones', {},
        h('button.pildora.pildora-prim', { type: 'button', on: { click: () => descargarBlob(blob, nombre) } }, 'Descargar'),
        puedeElegirDondeGuardar() ? h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { if ((await guardarArchivo(blob, nombre)) === 'guardado') avisar('Guardado donde elegiste.'); } } }, 'Guardar en…') : '',
        puedeCompartir([archivo]) ? h('button.pildora.pildora-sec', { type: 'button', on: { click: () => compartirArchivos([archivo], { titulo: nombre }) } }, 'Compartir') : '',
        h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const m = await guardarEnProyectoUI([blob], [nombre], { origen, tipo: tipoRecurso }); if (m) avisar(m); } } }, 'Guardar en un proyecto'),
        ...extra),
      // Flujos conectados: el PDF pasa por el núcleo a otra herramienta (sin descargarlo ni volver a elegirlo).
      seguir && tipo === 'application/pdf' ? seguirCon([archivo], origen) : '')));
  contenedor.hidden = false;
  contenedor.firstChild.focus();
}
