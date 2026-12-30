// Dividir PDF (Caja PDF, INSTRUCTIONS 2.3, CONTEXT §9.3): por rangos («1-3, 5, 8-10»), cada N páginas o por tamaño
// máximo. Las partes se arman en el worker editor (engines/pdf/editor.js), cada una pasa la guarda de salida, y el
// original no se modifica.
import { h, fmtMB, descargarBlob } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, puedeCompartir, compartirArchivos, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { elegirPdfDeProyecto, guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { crc32Blob, buildZip } from '../../core/zip.js';
import { crearEditor } from '../../engines/pdf/editor.js';
import { abrirParaEditar } from '../../engines/pdf/abrir-ui.js';
import { leerRangos, cadaN, describir, nombresPartes, leerMB } from './modelo.js';

const ACCEPT = 'application/pdf,.pdf';
const META_POR_DEFECTO = 4_800_000; // la misma meta que el Compresor
let editor = null, ctrl = null, limpiar = [];

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = []; editor?.terminar(); editor = null;
  },

  async montar(zona) {
    editor = crearEditor();
    const st = { archivo: null, paginas: 0, sig: 0 };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    // ---------- Elegir ----------
    const elegir = h('div.pila', {},
      h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: async () => { const [f] = await elegirArchivos({ accept: ACCEPT }); if (f) cargar(f); } } }, icono('pdf', { tam: 20 }), 'Elegir un PDF'),
      h('button.pildora.pildora-sec.ancho', { type: 'button', on: { click: async () => {
        const r = await elegirPdfDeProyecto();
        if (r === null) { avisar('No hay PDFs guardados en tus proyectos todavía.'); return; }
        if (r.length) cargar(comoArchivo(r[0].blob, r[0].nombre, 'application/pdf'));
      } } }, 'Usar un PDF de un proyecto'),
      h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar un PDF aquí.'));
    const tarjeta = h('div.archivo', {});
    const contArchivo = h('div.pila', { hidden: true }, tarjeta);

    async function cargar(f) {
      if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); return; }
      const mem = clasificarEntrada(f.size, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono', `«${f.name}» pesa ${fmtMB(f.size)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      if (st.archivo) editor.cerrar(st.archivo.doc);
      resultado.hidden = true; opciones.hidden = true;
      const doc = `d${++st.sig}`;
      avisar(`Abriendo «${f.name}»…`);
      let r;
      try { r = await abrirParaEditar(editor, doc, f, { avisar }); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
      if (!r) return;
      st.archivo = { doc, nombre: f.name, blob: f, restringido: r.restringido }; st.paginas = r.paginas;
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', { id: 'meta-dividir' }, `${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(f.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const [g] = await elegirArchivos({ accept: ACCEPT }); if (g) cargar(g); } } }, 'Cambiar'));
      elegir.hidden = true; contArchivo.hidden = false; opciones.hidden = false;
      if (r.paginas === 1) avisar('Este PDF tiene una sola página: no se puede dividir.'); else avisar('');
      if (!inRangos.value) inRangos.value = r.paginas > 2 ? `1-${Math.ceil(r.paginas / 2)}, ${Math.ceil(r.paginas / 2) + 1}-${r.paginas}` : '1, 2';
      previa();
    }

    // ---------- Opciones ----------
    const modoNombre = 'modo-dividir';
    const radio = (valor, titulo, detalle, marcado) => h('label.opcion', {}, h('input', { type: 'radio', name: modoNombre, value: valor, checked: marcado, on: { change: previa } }),
      h('span', {}, h('span.opcion-titulo', {}, titulo), h('span.suave.pequeno', {}, detalle)));
    const inRangos = h('input', { id: 'rangos', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '1-3, 5, 8-10', on: { input: previa } });
    const inN = h('input', { id: 'cada-n', type: 'number', inputmode: 'numeric', min: '1', value: '1', on: { input: previa } });
    const inMB = h('input', { id: 'max-mb', type: 'text', inputmode: 'decimal', value: '4,8', autocomplete: 'off', on: { input: previa } });
    const campoRangos = h('label.campo', { for: 'rangos' }, h('span', {}, 'Páginas de cada parte'), inRangos, h('span.suave.pequeno', {}, 'Separa las partes con comas. «8-» es de la 8 al final.'));
    const campoN = h('label.campo', { for: 'cada-n', hidden: true }, h('span', {}, 'Páginas por parte'), inN);
    const campoMB = h('label.campo', { for: 'max-mb', hidden: true }, h('span', {}, 'Tamaño máximo de cada parte (MB)'), inMB, h('span.suave.pequeno', {}, 'Por defecto 4,8 MB, lo que suelen aceptar el correo y las plataformas.'));
    const lista = h('ul.lista.partes-previa', { role: 'list', 'aria-label': 'Partes que saldrán' });
    const resumen = h('p.suave', { 'aria-live': 'polite', id: 'resumen-partes' });
    const bDividir = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: dividir } }, 'Dividir');
    const opciones = h('div.pila', { hidden: true },
      h('h2.titulo-seccion', { id: 't-modo-dividir' }, '¿Cómo lo quieres dividir?'),
      h('div.opciones', { role: 'radiogroup', 'aria-labelledby': 't-modo-dividir' },
        radio('rangos', 'Por rangos', 'Tú dices qué páginas van en cada parte.', true),
        radio('cada', 'Cada cierto número de páginas', 'Por ejemplo, de 5 en 5.', false),
        radio('tamano', 'Por tamaño máximo', 'Partes que no pasen de un tamaño, para enviarlas.', false)),
      campoRangos, campoN, campoMB, resumen, lista, bDividir);

    const modo = () => opciones.querySelector(`input[name=${modoNombre}]:checked`)?.value || 'rangos';
    function plan() {
      if (modo() === 'rangos') return leerRangos(inRangos.value, st.paginas);
      if (modo() === 'cada') return cadaN(st.paginas, inN.value);
      const max = leerMB(inMB.value);
      return max ? { max } : { error: 'Escribe un tamaño entre 0,05 y 2000 MB.' };
    }
    function previa() {
      campoRangos.hidden = modo() !== 'rangos'; campoN.hidden = modo() !== 'cada'; campoMB.hidden = modo() !== 'tamano';
      const p = plan();
      lista.replaceChildren();
      if (st.paginas < 2) { resumen.textContent = ''; bDividir.disabled = true; return; }
      if (p.error) { resumen.textContent = p.error; resumen.className = 'estado-error'; bDividir.disabled = true; return; }
      resumen.className = 'suave'; bDividir.disabled = false;
      if (p.max) { resumen.textContent = `Saldrán las partes que hagan falta para que ninguna pase de ${fmtMB(p.max)}. El PDF pesa ${fmtMB(st.archivo.blob.size)}.`; return; }
      resumen.textContent = `Saldrán ${p.partes.length} ${p.partes.length === 1 ? 'parte' : 'partes'}.`;
      lista.append(...p.partes.slice(0, 12).map((x, i) => h('li.recurso', {}, h('span.recurso-texto', {}, h('span.recurso-nombre', {}, `Parte ${i + 1}`), h('span.suave.pequeno', {}, `${describir(x)} · ${x.length} ${x.length === 1 ? 'página' : 'páginas'}`)))));
      if (p.partes.length > 12) lista.append(h('li.recurso', {}, h('span.suave.pequeno', {}, `y ${p.partes.length - 12} más`)));
    }

    // ---------- Dividir ----------
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function dividir() {
      const p = plan(); if (p.error || !st.archivo) return;
      ctrl = new AbortController(); const t0 = performance.now();
      const fin = marcarTrabajo(st.archivo.blob.size, 'dividir');
      progreso.hidden = false; resultado.hidden = true; bDividir.disabled = true; txtProg.textContent = 'Preparando…';
      const alProgreso = (x) => { txtProg.textContent = x.fase === 'verificar' ? 'Comprobando las partes…' : x.fase === 'medir' ? `Midiendo la parte ${x.hechas + 1}…` : `Creando la parte ${x.hechas + 1} de ${x.total}…`; };
      try {
        const titulo = st.archivo.nombre.replace(/\.pdf$/i, '');
        const salidas = p.max
          ? await editor.porTamano(st.archivo.doc, p.max, { titulo, signal: ctrl.signal, alProgreso })
          : await editor.partes(st.archivo.doc, p.partes, { titulo, signal: ctrl.signal, alProgreso });
        const nombres = nombresPartes(st.archivo.nombre, salidas.map((s) => s.indices));
        const blobs = salidas.map((s) => new Blob([s.datos], { type: 'application/pdf' }));
        diag('dividir:fin', { modulo: 'dividir', exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, partes: salidas.length, paginas: st.paginas, excede: salidas.filter((s) => s.excede).length });
        mostrar(salidas, blobs, nombres, p.max);
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; el PDF sigue como estaba.');
        else { avisar(e.message); diag('dividir:fin', { modulo: 'dividir', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bDividir.disabled = false; }
    }

    function mostrar(salidas, blobs, nombres, max) {
      const archivos = blobs.map((b, i) => comoArchivo(b, nombres[i], 'application/pdf'));
      const excede = salidas.filter((s) => s.excede);
      const zip = async () => {
        const entradas = []; for (let i = 0; i < blobs.length; i++) entradas.push({ name: nombres[i], blob: blobs[i], crc32: await crc32Blob(blobs[i]) });
        descargarBlob(buildZip(entradas), `${st.archivo.nombre.replace(/\.pdf$/i, '')} (${blobs.length} partes).zip`);
      };
      resultado.replaceChildren(h('div.ventana', { tabindex: '-1', 'aria-labelledby': 't-res-dividir' },
        h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: 't-res-dividir' }, `${blobs.length} ${blobs.length === 1 ? 'parte lista' : 'partes listas'}`)),
        h('div.ventana-cuerpo', {},
          excede.length ? h('p.estado-error', {}, `${excede.length === 1 ? 'Una página pesa' : `${excede.length} páginas pesan`} más de ${fmtMB(max)} y no se puede partir: ${excede.map((s) => describir(s.indices)).join(', ')} ${excede.length === 1 ? 'sale sola. Comprímela' : 'salen solas. Comprímelas'} con «Comprimir PDF».`) : '',
          st.archivo.restringido ? h('p.suave.pequeno', {}, 'Las restricciones del PDF original no se conservan en las partes.') : '',
          h('ul.lista', { role: 'list' }, ...salidas.map((s, i) => h('li.recurso.recurso-apilado', {},
            h('span.recurso-texto', {}, h('span.recurso-nombre', {}, nombres[i]), h('span.suave.pequeno', {}, `${s.paginas} ${s.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(blobs[i].size)}${s.excede ? ' · pasa del máximo' : ''}`)),
            h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Descargar ${nombres[i]}`, on: { click: () => descargarBlob(blobs[i], nombres[i]) } }, 'Descargar')))),
          h('p.suave.pequeno', {}, 'Se comprobó que cada parte abre y tiene sus páginas. El original no se tocó.'),
          h('div.acciones', {},
            blobs.length > 1 ? h('button.pildora.pildora-prim', { type: 'button', on: { click: zip } }, 'Descargar todas (ZIP)') : '',
            puedeCompartir(archivos) ? h('button.pildora.pildora-sec', { type: 'button', on: { click: () => compartirArchivos(archivos, { titulo: nombres[0] }) } }, 'Compartir') : '',
            h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const m = await guardarEnProyectoUI(blobs, nombres, { origen: 'dividir' }); if (m) avisar(m); } } }, 'Guardar en un proyecto')))));
      resultado.hidden = false; avisar('');
      resultado.firstChild.focus();
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => { if (!ctrl) cargar(f); }, alRechazar: () => avisar('Eso no es un PDF.') }));
    zona.append(
      h('h1.par', {}, 'Dividir PDF. ', h('span.suave', {}, 'El archivo no sale de este teléfono.')),
      elegir, contArchivo, opciones, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
  },
};
