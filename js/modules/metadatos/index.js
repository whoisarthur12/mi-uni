// «Metadatos» (Caja PDF, CONTEXT §9.3: ver, editar y limpiar). Motor: engines/pdf/metadatos.js en el worker editor.
// Un PDF suele llevar datos que el estudiante no ve: el nombre de la cuenta del ordenador como autor, el programa,
// las fechas o datos XMP. Aquí se ven, se cambian y se quitan.
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { elegirPdfDeProyecto } from '../../core/elegir-proyecto.js';
import { ventanaResultado } from '../../core/resultado.js';
import { ajustes } from '../../core/ajustes.js';
import { crearEditor } from '../../engines/pdf/editor.js';
import { abrirParaEditar } from '../../engines/pdf/abrir-ui.js';

const ACCEPT = 'application/pdf,.pdf';
const ETIQUETAS = { Title: 'Título', Author: 'Autor', Subject: 'Asunto', Keywords: 'Palabras clave', Creator: 'Programa con que se hizo', Producer: 'Programa que creó el PDF', CreationDate: 'Creado', ModDate: 'Modificado', Trapped: 'Reventado (imprenta)' };
const FECHA = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santo_Domingo' });
const mostrar = (k, v) => (/Date$/.test(k) && !Number.isNaN(Date.parse(v)) ? FECHA.format(new Date(v)) : v);
let editor = null, ctrl = null, limpiar = [];

/** Filas «qué dice el PDF» para una lista de definición. */
function filas(m) {
  const out = [];
  for (const k of ['Title', 'Author', 'Subject', 'Keywords']) out.push([ETIQUETAS[k], m.campos[k] || '—']);
  for (const [k, v] of Object.entries(m.otros)) out.push([ETIQUETAS[k] || k, mostrar(k, v)]);
  if (m.extra.length) out.push(['Otros datos', m.extra.join(', ')]);
  out.push(['Datos XMP ocultos', m.xmp ? `Sí (${m.xmp} ${m.xmp === 1 ? 'bloque' : 'bloques'})` : 'No']);
  if (m.piece) out.push(['Datos privados de programas', `Sí (${m.piece})`]);
  return out;
}
const lista = (id, pares) => h('dl.datos', { id }, ...pares.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = []; editor?.terminar(); editor = null;
  },

  async montar(zona) {
    editor = crearEditor();
    const st = { archivo: null, sig: 0, antes: null };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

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
    const contAntes = h('div.pila', {});

    async function cargar(f) {
      if (ctrl) return;
      if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); return; }
      const mem = clasificarEntrada(f.size, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono', `«${f.name}» pesa ${fmtMB(f.size)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      if (st.archivo) editor.cerrar(st.archivo.doc);
      resultado.hidden = true; panel.hidden = true;
      const doc = `d${++st.sig}`;
      avisar(`Abriendo «${f.name}»…`);
      let r, m;
      try { r = await abrirParaEditar(editor, doc, f, { avisar }); if (r) m = await editor.metadatos(doc); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
      if (!r) return;
      st.archivo = { doc, nombre: f.name, blob: f, restringido: r.restringido }; st.antes = m;
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', {}, `${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(f.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirUno } }, 'Cambiar'));
      contAntes.replaceChildren(h('h2.titulo-seccion', {}, 'Lo que dice ahora'), lista('meta-antes', filas(m)));
      for (const k of Object.keys(entradas)) entradas[k].value = m.campos[k] || '';
      elegir.hidden = true; panel.hidden = false; avisar('');
      diag('metadatos:abrir', { modulo: 'metadatos', exito: true, xmp: m.xmp, extra: m.extra.length });
    }

    // ---------- Editar ----------
    const entradas = {
      Title: h('input', { id: 'm-titulo', type: 'text', autocomplete: 'off', maxlength: '300' }),
      Author: h('input', { id: 'm-autor', type: 'text', autocomplete: 'off', maxlength: '300' }),
      Subject: h('input', { id: 'm-asunto', type: 'text', autocomplete: 'off', maxlength: '300' }),
      Keywords: h('input', { id: 'm-claves', type: 'text', autocomplete: 'off', maxlength: '300' }),
    };
    const campo = (k, id, ayuda) => h('label.campo', { for: id }, h('span', {}, ETIQUETAS[k]), entradas[k], ayuda ? h('span.suave.pequeno', {}, ayuda) : '');
    const bMiNombre = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
      const n = ajustes()?.perfil?.nombre?.trim();
      if (n) { entradas.Author.value = n; entradas.Author.focus(); } else avisar('Todavía no escribiste tu nombre en Ajustes › Mi perfil.');
    } } }, 'Usar mi nombre del perfil');
    const inLimpiar = h('input', { id: 'limpiar', type: 'checkbox', checked: true });
    const bGuardar = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: guardar } }, 'Guardar el PDF');
    const panel = h('div.pila', { hidden: true }, tarjeta, contAntes,
      h('h2.titulo-seccion', {}, 'Cómo quieres que quede'),
      h('p.suave.pequeno', {}, 'Deja un campo vacío para quitarlo.'),
      campo('Title', 'm-titulo'), campo('Author', 'm-autor'), bMiNombre, campo('Subject', 'm-asunto'), campo('Keywords', 'm-claves', 'Sepáralas con comas.'),
      h('label.opcion-check', { for: 'limpiar' }, inLimpiar, h('span', {}, 'Quitar también los datos ocultos',
        h('span.suave.pequeno.bloque', {}, 'El programa, las fechas y los datos XMP. Útil antes de entregar o compartir.'))),
      bGuardar);

    // ---------- Guardar ----------
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function guardar() {
      if (!st.archivo || ctrl) return;
      ctrl = new AbortController(); const t0 = performance.now();
      const fin = marcarTrabajo(st.archivo.blob.size, 'metadatos');
      progreso.hidden = false; resultado.hidden = true; bGuardar.disabled = true; txtProg.textContent = 'Preparando…';
      const campos = Object.fromEntries(Object.entries(entradas).map(([k, el]) => [k, el.value]));
      try {
        const r = await editor.guardarMetadatos(st.archivo.doc, { campos, limpiar: inLimpiar.checked, signal: ctrl.signal,
          alProgreso: (x) => { txtProg.textContent = x.fase === 'verificar' ? 'Comprobando el PDF…' : 'Guardando…'; } });
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        const avisos = [];
        const ocultos = r.quitado.info + r.quitado.xmp + r.quitado.piece;
        if (inLimpiar.checked) avisos.push(ocultos ? `Se quitaron ${ocultos} ${ocultos === 1 ? 'dato oculto' : 'datos ocultos'}.` : 'No tenía datos ocultos.');
        if (st.archivo.restringido) avisos.push('Las restricciones del PDF original no se conservan en este.');
        diag('metadatos:fin', { modulo: 'metadatos', exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, salida: blob.size, limpiar: inLimpiar.checked ? 1 : 0, quitados: ocultos });
        ventanaResultado(resultado, { id: 'metadatos', blob, nombre: st.archivo.nombre, paginas: r.paginas, origen: 'metadatos', avisar, avisos,
          extra: [] });
        // Lo que de verdad quedó (el worker volvió a leer el PDF nuevo).
        resultado.querySelector('.ventana-cuerpo').append(h('h3.titulo-cat', {}, 'Así quedó'), lista('meta-despues', filas(r.despues)));
        avisar('');
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; el PDF sigue como estaba.');
        else { avisar(e.message); diag('metadatos:fin', { modulo: 'metadatos', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bGuardar.disabled = false; }
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => cargar(f), alRechazar: () => avisar('Eso no es un PDF.') }));
    zona.append(
      h('h1.par', {}, 'Datos del PDF. ', h('span.suave', {}, 'Mira y limpia los datos escondidos de un PDF.')),
      elegir, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
  },
};
