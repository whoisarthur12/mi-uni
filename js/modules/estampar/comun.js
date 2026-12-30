// Flujo común de las herramientas que estampan sobre un PDF (Numerar páginas, Marca de agua; CONTEXT §9.3):
// elegir el PDF, vista previa REAL (se estampa una página en el worker y se pinta con pdf.js), aplicar con progreso y
// cancelar, y el resultado (descargar, guardar en…, compartir, guardar en un proyecto). El original no se toca.
import { h, fmtMB, descargarBlob } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, guardarArchivo, puedeElegirDondeGuardar, puedeCompartir, compartirArchivos, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { elegirPdfDeProyecto, guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { abrirVista } from '../../engines/pdf/motores.js';
import { crearEditor } from '../../engines/pdf/editor.js';
import { abrirParaEditar } from '../../engines/pdf/abrir-ui.js';

const ACCEPT = 'application/pdf,.pdf';
export const nombreConSufijo = (nombre, sufijo) => `${String(nombre || 'documento').replace(/\.pdf$/i, '').slice(0, 90)} (${sufijo}).pdf`;

/**
 * @param {object} cfg
 *  id ('numerar' | 'marca'), titulo, sufijo («numerado»), boton («Numerar»),
 *  opciones(alCambiar) → { nodo, leer(st) → { numeros?, marca?, imagen? } | { error }, paginaPrevia?(st) → índice 0-based }
 */
export function herramientaEstampar(cfg) {
  let editor = null, ctrl = null, limpiar = [];
  return {
    desmontar() {
      ctrl?.abort(); ctrl = null;
      for (const f of limpiar) { try { f(); } catch { /* nada */ } }
      limpiar = []; editor?.terminar(); editor = null;
    },
    async montar(zona) {
      editor = crearEditor();
      const st = { archivo: null, paginas: 0, sig: 0, previa: 0 };
      const estado = h('p.suave', { role: 'status' });
      const avisar = (t) => { estado.textContent = t; };

      // ---------- Elegir ----------
      const elegirUno = async () => { const [f] = await elegirArchivos({ accept: ACCEPT }); if (f) cargar(f); };
      const elegir = h('div.pila', {},
        h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: elegirUno } }, icono('pdf', { tam: 20 }), 'Elegir un PDF'),
        h('button.pildora.pildora-sec.ancho', { type: 'button', on: { click: async () => {
          const r = await elegirPdfDeProyecto();
          if (r === null) { avisar('No hay PDFs guardados en tus proyectos todavía.'); return; }
          if (r.length) cargar(comoArchivo(r[0].blob, r[0].nombre, 'application/pdf'));
        } } }, 'Usar un PDF de un proyecto'),
        h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar un PDF aquí.'));
      const tarjeta = h('div.archivo', {});
      const contArchivo = h('div.pila', { hidden: true }, tarjeta);

      async function cargar(f) {
        if (ctrl) return;
        if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); return; }
        const mem = clasificarEntrada(f.size, MODELOS.cajaPdf);
        if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono', `«${f.name}» pesa ${fmtMB(f.size)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
        if (st.archivo) editor.cerrar(st.archivo.doc);
        resultado.hidden = true; panel.hidden = true;
        const doc = `d${++st.sig}`;
        avisar(`Abriendo «${f.name}»…`);
        let r;
        try { r = await abrirParaEditar(editor, doc, f, { avisar }); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
        if (!r) return;
        st.archivo = { doc, nombre: f.name, blob: f, restringido: r.restringido }; st.paginas = r.paginas;
        tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', { id: `meta-${cfg.id}` }, `${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(f.size)}`)),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirUno } }, 'Cambiar'));
        inVer.max = String(r.paginas);
        st.previa = Math.min(op.paginaPrevia?.(st) ?? 0, r.paginas - 1); inVer.value = String(st.previa + 1);
        elegir.hidden = true; contArchivo.hidden = false; panel.hidden = false; avisar('');
        cambio();
      }

      // ---------- Opciones y vista previa ----------
      const op = cfg.opciones(() => cambio());
      const lienzo = h('canvas.previa-lienzo', { width: '1', height: '1', 'aria-hidden': 'true' });
      const notaPrevia = h('p.suave.pequeno', { 'aria-live': 'polite', id: `previa-${cfg.id}` });
      const inVer = h('input', { id: `ver-${cfg.id}`, type: 'number', min: '1', value: '1', inputmode: 'numeric', on: { input: () => { const n = Number(inVer.value); if (n >= 1 && n <= st.paginas) { st.previa = n - 1; cambio(); } } } });
      const error = h('p.estado-error', { hidden: true, id: `error-${cfg.id}` });
      const bAplicar = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: aplicar } }, cfg.boton);
      const marco = h('div.previa-marco', { role: 'img', 'aria-labelledby': `previa-${cfg.id}` }, lienzo);
      const panel = h('div.pila', { hidden: true },
        h('div.previa', {}, marco, h('div.pila', {}, notaPrevia, h('label.campo', { for: `ver-${cfg.id}` }, h('span', {}, 'Ver la página'), inVer))),
        op.nodo, error, bAplicar);

      let reloj = 0, trabajando = false, otraVez = false, generacion = 0;
      function cambio() {
        const s = op.leer(st);
        error.hidden = !s.error; error.textContent = s.error || ''; bAplicar.disabled = !!s.error || !st.archivo;
        if (s.error || !st.archivo) return;
        // Lo que se ve deja de valer en cuanto cambia una opción: se dice y se atenúa hasta que llega la nueva.
        notaPrevia.textContent = 'Actualizando la vista previa…'; marco.classList.add('actualizando');
        clearTimeout(reloj); reloj = setTimeout(previa, 300);
      }
      async function previa() {
        if (trabajando) { otraVez = true; return; }
        trabajando = true; const gen = ++generacion;
        const s = op.leer(st); const t0 = performance.now();
        try {
          if (s.error || !st.archivo) return;
          const r = await editor.estampar(st.archivo.doc, { ...s, indices: [st.previa] });
          const vista = await abrirVista(r.datos);
          try { await vista.pintar(1, lienzo, 320); } finally { vista.cerrar(); }
          lienzo.classList.add('pintada');
          if (gen === generacion && !otraVez) { notaPrevia.textContent = `Vista previa de la página ${st.previa + 1} de ${st.paginas}, tal como quedará.`; marco.classList.remove('actualizando'); }
          diag(`${cfg.id}:previa`, { modulo: cfg.id, exito: true, duracionMs: performance.now() - t0 });
        } catch (e) {
          notaPrevia.textContent = '';
          if (e.code === 'TEXTO' || e.code === 'IMAGEN') { error.textContent = e.message; error.hidden = false; bAplicar.disabled = true; } else notaPrevia.textContent = `No se pudo preparar la vista previa: ${e.message}`;
          if (e.name !== 'AbortError') diag(`${cfg.id}:previa`, { modulo: cfg.id, exito: false, codigo: codigoDeError(e) });
        } finally { trabajando = false; if (otraVez) { otraVez = false; previa(); } }
      }

      // ---------- Aplicar ----------
      const txtProg = h('p', { 'aria-live': 'polite' });
      const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
      const resultado = h('div', { hidden: true });

      async function aplicar() {
        const s = op.leer(st); if (s.error || !st.archivo) return;
        ctrl = new AbortController(); const t0 = performance.now();
        const fin = marcarTrabajo(st.archivo.blob.size, cfg.id);
        progreso.hidden = false; resultado.hidden = true; bAplicar.disabled = true; txtProg.textContent = 'Preparando…';
        const alProgreso = (x) => { txtProg.textContent = x.fase === 'verificar' ? 'Comprobando el PDF…' : x.fase === 'copiar' ? 'Copiando las páginas…' : 'Aplicando…'; };
        try {
          const r = await editor.estampar(st.archivo.doc, { ...s, titulo: st.archivo.nombre.replace(/\.pdf$/i, ''), signal: ctrl.signal, alProgreso });
          const blob = new Blob([r.datos], { type: 'application/pdf' });
          diag(`${cfg.id}:fin`, { modulo: cfg.id, exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, salida: blob.size, paginas: r.paginas });
          mostrar(blob, nombreConSufijo(st.archivo.nombre, cfg.sufijo), r.paginas);
        } catch (e) {
          if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; el PDF sigue como estaba.');
          else { avisar(e.message); diag(`${cfg.id}:fin`, { modulo: cfg.id, exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
        } finally { fin(); ctrl = null; progreso.hidden = true; bAplicar.disabled = false; }
      }

      function mostrar(blob, nombre, paginas) {
        const archivo = comoArchivo(blob, nombre, 'application/pdf');
        resultado.replaceChildren(h('div.ventana', { tabindex: '-1', 'aria-labelledby': `t-res-${cfg.id}` },
          h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: `t-res-${cfg.id}` }, 'PDF listo')),
          h('div.ventana-cuerpo', {},
            h('p.cifra', {}, `${paginas} ${paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(blob.size)}`),
            h('p.suave', { id: `nombre-${cfg.id}` }, nombre),
            st.archivo.restringido ? h('p.suave.pequeno', {}, 'Las restricciones del PDF original no se conservan en este.') : '',
            h('p.suave.pequeno', {}, 'Se comprobó que abre y que tiene todas sus páginas. El original no se tocó.'),
            h('div.acciones', {},
              h('button.pildora.pildora-prim', { type: 'button', on: { click: () => descargarBlob(blob, nombre) } }, 'Descargar'),
              puedeElegirDondeGuardar() ? h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { if ((await guardarArchivo(blob, nombre)) === 'guardado') avisar('Guardado donde elegiste.'); } } }, 'Guardar en…') : '',
              puedeCompartir([archivo]) ? h('button.pildora.pildora-sec', { type: 'button', on: { click: () => compartirArchivos([archivo], { titulo: nombre }) } }, 'Compartir') : '',
              h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const m = await guardarEnProyectoUI([blob], [nombre], { origen: cfg.id }); if (m) avisar(m); } } }, 'Guardar en un proyecto')))));
        resultado.hidden = false; avisar('');
        resultado.firstChild.focus();
      }

      limpiar.push(() => clearTimeout(reloj));
      limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => cargar(f), alRechazar: () => avisar('Eso no es un PDF.') }));
      zona.append(
        h('h1.par', {}, `${cfg.titulo}. `, h('span.suave', {}, 'El archivo no sale de este teléfono.')),
        elegir, contArchivo, panel, progreso, resultado,
        h('div.estado-fijo', {}, estado),
      );
    },
  };
}
