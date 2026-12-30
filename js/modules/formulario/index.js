// Rellenar formularios (Caja PDF, CONTEXT §9.3): campos AcroForm con @cantoo/pdf-lib (engines/pdf/formulario.js) en el
// worker editor, con opción de «aplanar». Formularios XFA y PDF sin campos: se explica qué pasa y qué hacer.
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { elegirPdfDeProyecto } from '../../core/elegir-proyecto.js';
import { ventanaResultado } from '../../core/resultado.js';
import { abrirVista } from '../../engines/pdf/motores.js';
import { crearEditor } from '../../engines/pdf/editor.js';
import { abrirParaEditar } from '../../engines/pdf/abrir-ui.js';

const ACCEPT = 'application/pdf,.pdf';
let editor = null, ctrl = null, limpiar = [];

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = []; editor?.terminar(); editor = null;
  },

  async montar(zona) {
    editor = crearEditor();
    const st = { archivo: null, paginas: 0, sig: 0, campos: [], leer: new Map() };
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
    const sinCampos = h('div.vacio', { hidden: true, id: 'sin-campos' });

    async function cargar(f) {
      if (ctrl) return;
      if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); return; }
      const mem = clasificarEntrada(f.size, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono', `«${f.name}» pesa ${fmtMB(f.size)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      if (st.archivo) editor.cerrar(st.archivo.doc);
      resultado.hidden = true; panel.hidden = true; sinCampos.hidden = true;
      const doc = `d${++st.sig}`;
      avisar(`Abriendo «${f.name}»…`);
      let r, info;
      try { r = await abrirParaEditar(editor, doc, f, { avisar }); if (r) info = await editor.campos(doc); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
      if (!r) return;
      st.archivo = { doc, nombre: f.name, blob: f, restringido: r.restringido, password: r.password, xfa: info.xfa }; st.paginas = r.paginas;
      const editables = info.campos.filter((c) => ['texto', 'casilla', 'radio', 'desplegable', 'lista'].includes(c.tipo));
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', { id: 'meta-formulario' }, `${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'} · ${editables.length} ${editables.length === 1 ? 'campo' : 'campos'}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirUno } }, 'Cambiar'));
      elegir.hidden = true; contArchivo.hidden = false; avisar('');
      diag('formulario:abrir', { modulo: 'formulario', exito: true, campos: editables.length, xfa: info.xfa ? 1 : 0 });
      if (!editables.length) {
        sinCampos.replaceChildren(info.xfa
          ? h('p', {}, 'Este formulario es de tipo XFA (hecho con Adobe LiveCycle) y aquí no se puede rellenar. Ábrelo con Adobe Acrobat Reader, o pide a quien te lo dio una versión normal.')
          : h('p', {}, 'Este PDF no tiene campos para rellenar. Si es un formulario impreso o escaneado, no hay casillas que la app pueda llenar.'));
        sinCampos.hidden = false; return;
      }
      st.campos = info.campos; pintarCampos(); panel.hidden = false;
    }

    // ---------- Campos ----------
    const lista = h('div.pila', { id: 'campos' });
    function pintarCampos() {
      st.leer.clear(); lista.replaceChildren();
      const porPagina = new Map();
      for (const c of st.campos) { const k = c.pagina ?? -1; (porPagina.get(k) || porPagina.set(k, []).get(k)).push(c); }
      let n = 0;
      for (const [pag, cs] of [...porPagina].sort((a, b) => a[0] - b[0])) {
        const bloque = h('div.pila', {}, h('h3.titulo-cat', {}, pag >= 0 ? `Página ${pag + 1}` : 'Sin página'));
        for (const c of cs) {
          const id = `campo-${n++}`;
          bloque.append(control(c, id));
        }
        lista.append(bloque);
      }
    }
    function control(c, id) {
      const ro = c.soloLectura ? h('span.suave.pequeno', {}, ' (no se puede cambiar)') : '';
      if (c.tipo === 'texto') {
        const el = c.multilinea
          ? h('textarea', { id, rows: '4', disabled: c.soloLectura, 'data-campo': c.nombre }, c.valor || '')
          : h('input', { id, type: 'text', value: c.valor || '', disabled: c.soloLectura, maxlength: c.max ? String(c.max) : null, autocomplete: 'off', 'data-campo': c.nombre });
        if (!c.soloLectura) st.leer.set(c.nombre, () => el.value);
        return h('label.campo', { for: id }, h('span', {}, c.etiqueta, ro), el, c.max ? h('span.suave.pequeno', {}, `Hasta ${c.max} caracteres.`) : '');
      }
      if (c.tipo === 'casilla') {
        const el = h('input', { id, type: 'checkbox', checked: !!c.valor, disabled: c.soloLectura, 'data-campo': c.nombre });
        if (!c.soloLectura) st.leer.set(c.nombre, () => el.checked);
        return h('label.opcion-check', { for: id }, el, h('span', {}, c.etiqueta, ro));
      }
      if (c.tipo === 'radio') {
        const nombre = `${id}-r`;
        const ops = c.opciones.map((o, k) => h('label.opcion-check', { for: `${id}-${k}` }, h('input', { id: `${id}-${k}`, type: 'radio', name: nombre, value: o, checked: c.valor === o, disabled: c.soloLectura }), h('span', {}, o)));
        const g = h('div', { role: 'radiogroup', 'aria-labelledby': `${id}-t`, 'data-campo': c.nombre }, ...ops);
        if (!c.soloLectura) st.leer.set(c.nombre, () => g.querySelector('input:checked')?.value || '');
        return h('div.pila', {}, h('span', { id: `${id}-t` }, c.etiqueta, ro), g);
      }
      if (c.tipo === 'desplegable') {
        const el = h('select', { id, disabled: c.soloLectura, 'data-campo': c.nombre }, h('option', { value: '' }, '— Sin elegir —'), ...c.opciones.map((o) => h('option', { value: o, selected: (c.valor || [])[0] === o }, o)));
        if (!c.soloLectura) st.leer.set(c.nombre, () => el.value);
        return h('label.campo', { for: id }, h('span', {}, c.etiqueta, ro), el);
      }
      if (c.tipo === 'lista') {
        const tipo = c.multiple ? 'checkbox' : 'radio';
        const ops = c.opciones.map((o, k) => h('label.opcion-check', { for: `${id}-${k}` }, h('input', { id: `${id}-${k}`, type: tipo, name: `${id}-l`, value: o, checked: (c.valor || []).includes(o), disabled: c.soloLectura }), h('span', {}, o)));
        const g = h('div', { role: c.multiple ? 'group' : 'radiogroup', 'aria-labelledby': `${id}-t`, 'data-campo': c.nombre }, ...ops);
        if (!c.soloLectura) st.leer.set(c.nombre, () => [...g.querySelectorAll('input:checked')].map((i) => i.value));
        return h('div.pila', {}, h('span', { id: `${id}-t` }, c.etiqueta, c.multiple ? h('span.suave.pequeno', {}, ' (puedes elegir varias)') : '', ro), g);
      }
      if (c.tipo === 'firma') return h('p.suave.pequeno', {}, `«${c.etiqueta}» es un campo de firma digital. Para poner tu firma visible, usa «Firmar PDF».`);
      return '';
    }

    const inAplanar = h('input', { id: 'aplanar', type: 'checkbox' });
    const bGuardar = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: guardar } }, 'Guardar el PDF relleno');
    const panel = h('div.pila', { hidden: true },
      h('h2.titulo-seccion', {}, 'Rellena los campos'), lista,
      h('label.opcion-check', { for: 'aplanar' }, inAplanar, h('span', {}, 'Aplanar: que ya no se pueda editar', h('span.suave.pequeno.bloque', {}, 'Útil para entregarlo. Los valores quedan fijos en la página.'))),
      bGuardar);

    // ---------- Guardar ----------
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function guardar() {
      if (!st.archivo) return;
      ctrl = new AbortController(); const t0 = performance.now();
      const fin = marcarTrabajo(st.archivo.blob.size, 'formulario');
      progreso.hidden = false; resultado.hidden = true; bGuardar.disabled = true; txtProg.textContent = 'Preparando…';
      const valores = Object.fromEntries([...st.leer].map(([k, f]) => [k, f()]));
      const aplanar = inAplanar.checked;
      try {
        const r = await editor.rellenar(st.archivo.doc, { valores, aplanar, titulo: st.archivo.nombre.replace(/\.pdf$/i, ''), signal: ctrl.signal,
          alProgreso: (x) => { txtProg.textContent = x.fase === 'verificar' ? 'Comprobando el PDF…' : 'Rellenando…'; } });
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        const nombre = `${st.archivo.nombre.replace(/\.pdf$/i, '').slice(0, 90)} (${aplanar ? 'relleno y aplanado' : 'relleno'}).pdf`;
        diag('formulario:fin', { modulo: 'formulario', exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, salida: blob.size, campos: r.cambiados, aplanado: aplanar ? 1 : 0 });
        const vista = h('canvas.previa-lienzo', { width: '1', height: '1', 'aria-hidden': 'true' });
        ventanaResultado(resultado, { id: 'formulario', blob, nombre, paginas: r.paginas, origen: 'formulario', avisar,
          avisos: [aplanar ? 'Aplanado: los valores ya no se pueden editar.' : 'Los campos siguen siendo editables en cualquier lector de PDF.', ...(st.archivo.restringido ? ['Las restricciones del PDF original no se conservan en este.'] : []),
            ...(st.archivo.xfa ? ['El original traía además una versión XFA del formulario; se quitó para que todos los lectores muestren lo que rellenaste.'] : [])],
          extra: [] });
        resultado.querySelector('.ventana-cuerpo').append(h('div.previa-marco', { id: 'previa-formulario' }, vista));
        avisar('');
        // Vista de la página del primer campo, tal como quedó (pdf.js pinta las apariencias de los campos).
        const pag = (st.campos.find((c) => c.pagina != null)?.pagina ?? 0) + 1;
        abrirVista(r.datos.slice()).then(async (v) => { try { await v.pintar(pag, vista, 300); vista.classList.add('pintada'); } finally { v.cerrar(); } }).catch(() => {});
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; el PDF sigue como estaba.');
        else { avisar(e.message); diag('formulario:fin', { modulo: 'formulario', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bGuardar.disabled = false; }
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => cargar(f), alRechazar: () => avisar('Eso no es un PDF.') }));
    zona.append(
      h('h1.par', {}, 'Rellenar formulario. ', h('span.suave', {}, 'El archivo no sale de este teléfono.')),
      elegir, contArchivo, sinCampos, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
  },
};
