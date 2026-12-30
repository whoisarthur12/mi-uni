// Firmar PDF (Caja PDF, CONTEXT §9.3): dibujar la firma con el dedo o el ratón, o subir una imagen; guardarla en este
// dispositivo; colocarla y escalarla sobre la página (arrastrando o con el teclado) en una o varias páginas.
// La firma se estampa en el worker editor (engines/pdf/estampar.js: dibujarFirma) sobre una copia; el original no se
// toca. Es una firma visible (una imagen), no una firma digital con certificado: se dice en la pantalla.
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
import { listarFirmas, guardarFirma, borrarFirma } from './firmas.js';
import { crearTrazo, TINTAS } from './trazo.js';

const ACCEPT = 'application/pdf,.pdf';
const MAX_IMAGEN = 10e6;
const W_MIN = 0.06, W_MAX = 0.9;
let editor = null, ctrl = null, limpiar = [], dialogo = null;

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    // Un diálogo modal abierto (dibujar la firma) se quedaría encima de la pantalla siguiente: se cierra.
    if (dialogo?.open) dialogo.close('no'); dialogo?.remove(); dialogo = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = []; editor?.terminar(); editor = null;
  },

  async montar(zona) {
    editor = crearEditor();
    const st = { archivo: null, paginas: 0, sig: 0, vista: null, pagina: 0, tam: { w: 1, h: 1 }, firma: null, col: new Map() };
    const urls = new Set(); limpiar.push(() => { for (const u of urls) URL.revokeObjectURL(u); });
    const url = (blob) => { const u = URL.createObjectURL(blob); urls.add(u); return u; };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    // ---------- PDF ----------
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
      st.vista?.cerrar(); st.vista = null;
      resultado.hidden = true; panel.hidden = true;
      const doc = `d${++st.sig}`;
      avisar(`Abriendo «${f.name}»…`);
      let r;
      try { r = await abrirParaEditar(editor, doc, f, { avisar }); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
      if (!r) return;
      try { st.vista = await abrirVista(new Uint8Array(await f.arrayBuffer()), { password: r.password }); }
      catch (e) { avisar(`No se puede mostrar «${f.name}»: ${e.message}`); return; }
      st.archivo = { doc, nombre: f.name, blob: f, restringido: r.restringido }; st.paginas = r.paginas; st.col.clear();
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', { id: 'meta-firmar' }, `${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(f.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirUno } }, 'Cambiar'));
      elegir.hidden = true; contArchivo.hidden = false; panel.hidden = false; avisar('');
      await irA(st.paginas - 1); // la firma suele ir en la última página
    }

    // ---------- Firma ----------
    const listaFirmas = h('div.firmas', { role: 'radiogroup', 'aria-labelledby': 't-firma' });
    async function pintarFirmas(elegirId) {
      const lista = await listarFirmas();
      const elegida = lista.find((f) => f.id === elegirId) || (!st.firma && elegirId !== null ? lista[0] : null);
      if (elegida) usar(elegida);
      listaFirmas.replaceChildren(...lista.map((f) => {
        const input = h('input', { type: 'radio', name: 'firma', value: f.id, checked: f.id === st.firma?.id, on: { change: () => usar(f) } });
        return h('div.firma-op', {},
          h('label.opcion.firma-elegir', {}, input, h('img.firma-img', { src: url(f.png), alt: 'Firma guardada' })),
          h('button.pildora.pildora-sec.pequena', { type: 'button', 'aria-label': 'Borrar esta firma del teléfono', on: { click: async () => {
            if (!(await confirmar('¿Borrar esta firma?', 'Se borra de este teléfono. Los PDF que ya firmaste no cambian.', { aceptar: 'Borrar', peligro: true }))) return;
            await borrarFirma(f.id); if (st.firma?.id === f.id) usar(null); pintarFirmas(); avisar('Firma borrada de este teléfono.');
          } } }, 'Borrar'));
      }));
      listaFirmas.hidden = !lista.length;
    }
    function usar(f) {
      st.firma = f ? { ...f, url: url(f.png) } : null;
      imgCaja.src = st.firma?.url || '';
      actualizar();
    }
    async function dibujar() {
      const trazo = crearTrazo({ alCambiar: () => { bUsar.disabled = trazo.vacio(); } });
      const guardar = h('input', { type: 'checkbox', id: 'guardar-firma', checked: true });
      const tinta = h('select', { id: 'tinta-firma', on: { change: () => trazo.tinta(TINTAS[tinta.value]) } }, h('option', { value: 'azul' }, 'Azul'), h('option', { value: 'negro' }, 'Negro'));
      const bUsar = h('button.pildora.pildora-prim', { type: 'submit', value: 'ok', disabled: true }, 'Usar esta firma');
      const form = h('form.dialogo-cuerpo', { method: 'dialog' },
        h('h2.dialogo-titulo', { id: 'dlg-firma' }, 'Dibuja tu firma'),
        h('p.suave.pequeno', {}, 'Con el dedo, un lápiz o el ratón, dentro del recuadro.'),
        trazo.canvas,
        h('div.acciones-fila', {},
          h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: () => trazo.deshacer() } }, 'Deshacer trazo'),
          h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: () => trazo.borrar() } }, 'Borrar todo')),
        h('label.campo', { for: 'tinta-firma' }, h('span', {}, 'Color'), tinta),
        h('label.opcion-check', { for: 'guardar-firma' }, guardar, h('span', {}, 'Guardarla en este teléfono para la próxima vez')),
        h('div.acciones', {}, bUsar, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => d.close('no') } }, 'Cancelar')));
      const d = h('dialog.dialogo.dialogo-ancho', { 'aria-labelledby': 'dlg-firma' }, form);
      dialogo = d; document.body.append(d); d.showModal(); trazo.medir();
      const ok = await new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }));
      const png = ok ? await trazo.exportar() : null;
      d.remove(); if (dialogo === d) dialogo = null;
      if (!png || !editor) return; // se salió de la herramienta con el diálogo abierto
      if (guardar.checked) { const lista = await guardarFirma(png.blob, png); await pintarFirmas(lista[0].id); avisar('Firma guardada en este teléfono.'); }
      else { usar({ id: null, png: png.blob, ancho: png.ancho, alto: png.alto }); listaFirmas.querySelectorAll('input').forEach((i) => { i.checked = false; }); avisar('Firma lista (no se guardó en el teléfono).'); }
    }
    async function subir() {
      const [f] = await elegirArchivos({ accept: 'image/png,image/jpeg,.png,.jpg,.jpeg' });
      if (!f) return;
      if (f.size > MAX_IMAGEN) { avisar('La imagen pesa más de 10 MB; usa una más pequeña.'); return; }
      const img = new Image(); const u = url(f);
      try { img.src = u; await img.decode(); } catch { avisar('No se pudo leer la imagen. Usa un PNG o un JPG.'); return; }
      const lista = await guardarFirma(f, { ancho: img.naturalWidth, alto: img.naturalHeight });
      await pintarFirmas(lista[0].id); avisar('Imagen de firma guardada en este teléfono. Un PNG con fondo transparente queda mejor.');
    }
    const seccionFirma = h('div.pila', {},
      h('h2.titulo-seccion', { id: 't-firma' }, 'Tu firma'),
      listaFirmas,
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', on: { click: dibujar } }, 'Dibujar una firma'),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: subir } }, 'Subir una imagen')),
      h('p.suave.pequeno', {}, 'Es una firma visible, como la de tinta. No es una firma digital con certificado.'));

    // ---------- Hoja ----------
    const lienzo = h('canvas.hoja-lienzo', { width: '1', height: '1', 'aria-hidden': 'true' });
    const imgCaja = h('img.firma-caja-img', { alt: '' });
    const asa = h('span.firma-asa', { 'aria-hidden': 'true' });
    const caja = h('div.firma-caja', { tabindex: '0', role: 'group', 'aria-roledescription': 'firma colocada', hidden: true }, imgCaja, asa);
    const hoja = h('div.hoja', {}, lienzo, caja);
    const txtPagina = h('span', { 'aria-live': 'polite', id: 'pagina-firmar' });
    const bAnt = h('button.pildora.pildora-sec.pequena', { type: 'button', 'aria-label': 'Página anterior', on: { click: () => irA(st.pagina - 1) } }, '‹ Anterior');
    const bSig = h('button.pildora.pildora-sec.pequena', { type: 'button', 'aria-label': 'Página siguiente', on: { click: () => irA(st.pagina + 1) } }, 'Siguiente ›');
    const bPoner = h('button.pildora.pildora-sec', { type: 'button', on: { click: alternar } }, 'Poner la firma en esta página');
    const bTodas = h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: enTodas } }, 'Mismo sitio en todas las páginas');
    const bMas = h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: () => escalar(1.15) } }, 'Más grande');
    const bMenos = h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: () => escalar(1 / 1.15) } }, 'Más pequeña');
    const resumen = h('p.suave', { id: 'resumen-firmar', 'aria-live': 'polite' });
    const bFirmar = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: firmarPdf } }, 'Firmar PDF');
    const seccionHoja = h('div.pila', {},
      h('h2.titulo-seccion', {}, 'Dónde va'),
      h('div.nav-hoja', {}, bAnt, txtPagina, bSig),
      hoja,
      h('p.suave.pequeno', {}, 'Arrastra la firma para moverla y la esquina para cambiar su tamaño. Con el teclado: flechas para moverla, + y − para el tamaño.'),
      h('div.acciones-fila', {}, bPoner, bMas, bMenos, bTodas),
      resumen, bFirmar);
    const panel = h('div.pila', { hidden: true }, seccionFirma, seccionHoja);

    const aspecto = () => (st.firma ? st.firma.alto / st.firma.ancho : 0.4);
    const altoFrac = (c) => c.w * aspecto() * (st.tam.w / st.tam.h);
    const limitar = (c) => {
      c.w = Math.min(W_MAX, Math.max(W_MIN, c.w));
      c.x = Math.min(1 - c.w, Math.max(0, c.x)); c.y = Math.min(1 - altoFrac(c), Math.max(0, c.y));
      return c;
    };

    async function irA(n) {
      if (!st.vista || n < 0 || n >= st.paginas) return;
      st.pagina = n;
      st.tam = await st.vista.tamano(n + 1);
      const ancho = Math.min(hoja.parentElement?.clientWidth || 340, 560) || 340;
      lienzo.classList.remove('pintada');
      await st.vista.pintar(n + 1, lienzo, Math.round(ancho * Math.max(1, st.tam.h / st.tam.w)));
      lienzo.classList.add('pintada');
      actualizar();
    }
    function actualizar() {
      const c = st.col.get(st.pagina);
      txtPagina.textContent = `Página ${st.pagina + 1} de ${st.paginas}`;
      bAnt.disabled = st.pagina === 0; bSig.disabled = st.pagina >= st.paginas - 1;
      caja.hidden = !c || !st.firma;
      bPoner.textContent = c ? 'Quitar la firma de esta página' : 'Poner la firma en esta página';
      bPoner.disabled = !st.firma; bMas.disabled = bMenos.disabled = !c; bTodas.disabled = !c || st.paginas < 2;
      if (c && st.firma) {
        limitar(c);
        caja.style.left = `${c.x * 100}%`; caja.style.top = `${c.y * 100}%`; caja.style.width = `${c.w * 100}%`; caja.style.height = `${altoFrac(c) * 100}%`;
        caja.setAttribute('aria-label', `Firma en la página ${st.pagina + 1}, a ${Math.round(c.x * 100)} % del borde izquierdo y ${Math.round(c.y * 100)} % del borde de arriba. Usa las flechas para moverla.`);
      }
      const pags = [...st.col.keys()].sort((a, b) => a - b);
      resumen.textContent = !st.firma ? 'Primero dibuja o elige tu firma.' : pags.length ? `La firma irá en ${pags.length === 1 ? 'la página' : 'las páginas'} ${pags.map((p) => p + 1).join(', ')}.` : 'Todavía no pusiste la firma en ninguna página.';
      bFirmar.disabled = !st.firma || !pags.length || !!ctrl;
      bFirmar.textContent = pags.length > 1 ? `Firmar PDF (${pags.length} páginas)` : 'Firmar PDF';
    }
    function alternar() {
      if (st.col.has(st.pagina)) st.col.delete(st.pagina);
      else st.col.set(st.pagina, limitar({ x: 0.55, y: 0.78, w: 0.3 }));
      actualizar();
      if (st.col.has(st.pagina)) caja.focus();
    }
    function enTodas() {
      const c = st.col.get(st.pagina); if (!c) return;
      for (let i = 0; i < st.paginas; i++) st.col.set(i, { ...c });
      actualizar(); avisar(`Firma puesta en las ${st.paginas} páginas, en el mismo sitio.`);
    }
    function escalar(f) {
      const c = st.col.get(st.pagina); if (!c) return;
      const cx = c.x + c.w / 2; const cy = c.y + altoFrac(c) / 2;
      c.w *= f; c.w = Math.min(W_MAX, Math.max(W_MIN, c.w)); c.x = cx - c.w / 2; c.y = cy - altoFrac(c) / 2;
      actualizar();
    }

    // Arrastrar (mover) y la esquina (tamaño), con cualquier puntero.
    let gesto = null;
    caja.addEventListener('pointerdown', (e) => {
      const c = st.col.get(st.pagina); if (!c) return;
      e.preventDefault(); caja.setPointerCapture(e.pointerId);
      const r = hoja.getBoundingClientRect();
      gesto = { modo: e.target === asa ? 'tam' : 'mover', x0: e.clientX, y0: e.clientY, r, c0: { ...c } };
      caja.classList.add('arrastrando');
    });
    caja.addEventListener('pointermove', (e) => {
      if (!gesto) return;
      // Si se soltó fuera de la ventana, Firefox no entrega el pointerup (medido): sin botones pulsados, se termina.
      if (e.pointerType === 'mouse' && e.buttons === 0) { fin(); return; }
      const c = st.col.get(st.pagina); const dx = (e.clientX - gesto.x0) / gesto.r.width; const dy = (e.clientY - gesto.y0) / gesto.r.height;
      if (gesto.modo === 'mover') { c.x = gesto.c0.x + dx; c.y = gesto.c0.y + dy; } else c.w = gesto.c0.w + dx;
      actualizar();
    });
    const fin = () => { if (gesto) { gesto = null; caja.classList.remove('arrastrando'); } };
    caja.addEventListener('pointerup', fin); caja.addEventListener('pointercancel', fin); caja.addEventListener('lostpointercapture', fin);
    caja.addEventListener('keydown', (e) => {
      const c = st.col.get(st.pagina); if (!c) return;
      const paso = e.shiftKey ? 0.05 : 0.01;
      const mov = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
      if (mov) { c.x += mov[0]; c.y += mov[1]; e.preventDefault(); actualizar(); return; }
      if (e.key === '+' || e.key === '=') { escalar(1.1); e.preventDefault(); }
      if (e.key === '-' || e.key === '−') { escalar(1 / 1.1); e.preventDefault(); }
    });

    // ---------- Firmar ----------
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function firmarPdf() {
      if (!st.firma || !st.col.size || !st.archivo) return;
      ctrl = new AbortController(); const t0 = performance.now();
      const finTrabajo = marcarTrabajo(st.archivo.blob.size, 'firmar');
      progreso.hidden = false; resultado.hidden = true; bFirmar.disabled = true; txtProg.textContent = 'Preparando…';
      const colocaciones = [...st.col.entries()].map(([indice, c]) => ({ indice, x: c.x, y: c.y, w: c.w }));
      try {
        const r = await editor.firmar(st.archivo.doc, { colocaciones, imagen: st.firma.png, titulo: st.archivo.nombre.replace(/\.pdf$/i, ''), signal: ctrl.signal,
          alProgreso: (x) => { txtProg.textContent = x.fase === 'verificar' ? 'Comprobando el PDF…' : 'Firmando…'; } });
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        const nombre = `${st.archivo.nombre.replace(/\.pdf$/i, '').slice(0, 90)} (firmado).pdf`;
        diag('firmar:fin', { modulo: 'firmar', exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, salida: blob.size, paginas: r.paginas, firmadas: colocaciones.length });
        ventanaResultado(resultado, { id: 'firmar', blob, nombre, paginas: r.paginas, origen: 'firmar', avisar,
          avisos: [`Firma en ${colocaciones.length === 1 ? 'la página' : 'las páginas'} ${colocaciones.map((c) => c.indice + 1).join(', ')}.`, ...(st.archivo.restringido ? ['Las restricciones del PDF original no se conservan en este.'] : [])] });
        avisar('');
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; el PDF sigue como estaba.');
        else { avisar(e.message); diag('firmar:fin', { modulo: 'firmar', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { finTrabajo(); ctrl = null; progreso.hidden = true; actualizar(); }
    }

    limpiar.push(() => st.vista?.cerrar());
    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => cargar(f), alRechazar: () => avisar('Eso no es un PDF.') }));
    zona.append(
      h('h1.par', {}, 'Firmar PDF. ', h('span.suave', {}, 'El archivo y tu firma no salen de este teléfono.')),
      elegir, contArchivo, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
    await pintarFirmas();
  },
};
