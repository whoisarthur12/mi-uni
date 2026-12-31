// Unir y ordenar PDF (Caja PDF, INSTRUCTIONS 2.3, CONTEXT §9.3): juntar varios PDFs, reordenar arrastrando o con
// botones, girar, duplicar, quitar y extraer páginas. Todo en el dispositivo:
//  - las miniaturas salen de pdf.js (engines/pdf/motores.js: abrirVista), perezosas y una a la vez;
//  - el PDF nuevo se arma en un worker (engines/pdf/editor.js) con la guarda de salida de ADR-010;
//  - los originales nunca se modifican.
import { h, fmtMB, descargarBlob } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, guardarArchivo, puedeElegirDondeGuardar, puedeCompartir, compartirArchivos, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { seguirCon } from '../../core/resultado.js';
import { recoger } from '../../core/traspaso.js';
import { elegirPdfDeProyecto, guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { abrirVista } from '../../engines/pdf/motores.js';
import { crearEditor } from '../../engines/pdf/editor.js';
import { abrirParaEditar } from '../../engines/pdf/abrir-ui.js';
import { mover, moverA, girar, duplicar, quitar, etiquetaPagina, nombreSalida, MAX_ARCHIVOS } from './modelo.js';

const MAX_MINIATURAS = 48; // ≈ 15 MB de canvas como mucho, además de las tarjetas a la vista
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
    const st = { archivos: [], paginas: [], sel: new Set(), historial: [], sig: 0 };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    // `${doc}:${indice}` → canvas con la página pintada (se copia a cada tarjeta). LRU de MAX_MINIATURAS: al expulsar
    // una se libera su memoria (CONTEXT §9.3: «las que salen de pantalla se liberan»). Unos 0,3 MB cada una.
    const miniaturas = new Map();
    const pendientes = new Map(); // mismo key → promesa de pintado

    // ---------- Añadir PDFs ----------
    const bAnadir = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: async () => anadir(await elegirArchivos({ accept: ACCEPT, multiple: true })) } }, icono('pdf', { tam: 20 }), 'Añadir PDF');
    const bProyecto = h('button.pildora.pildora-sec.ancho', { type: 'button', on: { click: async () => {
      const r = await elegirPdfDeProyecto({ multiple: true });
      if (r === null) { avisar('No hay PDFs guardados en tus proyectos todavía.'); return; }
      anadir(r.map((x) => comoArchivo(x.blob, x.nombre, 'application/pdf')));
    } } }, 'Usar PDF de un proyecto');
    const listaArchivos = h('ul.lista.archivos-unir', { role: 'list', 'aria-label': 'PDF añadidos' });
    const avisos = h('div.pila', {});

    async function anadir(files) {
      if (!files?.length) return;
      for (const f of files) {
        if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); continue; }
        if (st.archivos.length >= MAX_ARCHIVOS) { avisar(`Se pueden unir hasta ${MAX_ARCHIVOS} PDF a la vez.`); break; }
        await anadirUno(f);
      }
      pintar();
    }

    async function anadirUno(f) {
      // Memoria (ADR-003 extendido por ADR-010): se cuenta todo lo que ya está abierto.
      const total = st.archivos.reduce((a, x) => a + x.blob.size, 0) + f.size;
      const mem = clasificarEntrada(total, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono',
        `Con «${f.name}» serían ${fmtMB(total)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`,
        { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      const doc = `d${++st.sig}`;
      const letra = String.fromCharCode(65 + (st.sig - 1) % 26);
      avisar(`Abriendo «${f.name}»…`);
      let r;
      try { r = await abrirParaEditar(editor, doc, f, { avisar }); }
      catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); diag('unir:abrir', { modulo: 'unir', exito: false, codigo: codigoDeError(e) }); return; }
      if (!r) return;
      const { password } = r;
      let vista = null;
      try { vista = await abrirVista(new Uint8Array(await f.arrayBuffer()), { password }); } catch (e) { diag('unir:vista', { modulo: 'unir', exito: false, codigo: codigoDeError(e) }); } // sin miniaturas: se ve el número
      st.archivos.push({ doc, letra, nombre: f.name, blob: f, paginas: r.paginas, tamanos: r.tamanos, vista, restringido: r.restringido });
      guardarHistorial();
      for (let i = 0; i < r.paginas; i++) st.paginas.push({ k: `${doc}-${i}-${st.sig}-${Math.random().toString(36).slice(2, 7)}`, doc, indice: i, giro: 0 });
      avisar(`«${f.name}» añadido: ${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'}.`);
    }

    async function quitarArchivo(a) {
      guardarHistorial();
      st.paginas = st.paginas.filter((p) => p.doc !== a.doc);
      st.archivos = st.archivos.filter((x) => x !== a);
      for (const k of [...st.sel]) if (!st.paginas.some((p) => p.k === k)) st.sel.delete(k);
      a.vista?.cerrar(); editor.cerrar(a.doc);
      st.historial = st.historial.filter((hh) => hh.every((p) => p.doc !== a.doc)); // no se puede deshacer hacia un PDF quitado
      avisar(`«${a.nombre}» quitado.`); pintar();
    }

    // ---------- Historial (deshacer) ----------
    function guardarHistorial() { st.historial.push(st.paginas.map((p) => ({ ...p }))); if (st.historial.length > 50) st.historial.shift(); }
    function cambiar(nuevo, mensaje) { guardarHistorial(); st.paginas = nuevo; avisar(mensaje); pintar(); }
    function deshacer() {
      const prev = st.historial.pop(); if (!prev) return;
      st.paginas = prev; for (const k of [...st.sel]) if (!prev.some((p) => p.k === k)) st.sel.delete(k);
      avisar('Deshecho.'); pintar();
    }

    // ---------- Barra de acciones ----------
    const cuenta = h('span.suave.pequeno', { 'aria-live': 'polite' });
    const btn = (texto, f, extra = {}) => h('button.pildora.pildora-sec.pequena', { type: 'button', on: { click: f }, ...extra }, texto);
    const sel = () => st.paginas.filter((p) => st.sel.has(p.k));
    const bAntes = btn('Mover antes', () => cambiar(mover(st.paginas, st.sel, -1), 'Movidas una posición antes.'));
    const bDespues = btn('Mover después', () => cambiar(mover(st.paginas, st.sel, +1), 'Movidas una posición después.'));
    const bGirar = btn('Girar', () => cambiar(girar(st.paginas, st.sel), 'Giradas 90° a la derecha.'));
    const bDuplicar = btn('Duplicar', () => { const r = duplicar(st.paginas, st.sel); st.sel = r.nuevas; cambiar(r.paginas, 'Duplicadas. Las copias quedan seleccionadas.'); });
    const bQuitar = btn('Quitar', () => { const n = st.sel.size; const r = quitar(st.paginas, st.sel); st.sel.clear(); cambiar(r, `${n} ${n === 1 ? 'página quitada' : 'páginas quitadas'}. Puedes deshacerlo.`); });
    const bExtraer = btn('Crear PDF con estas', () => crear(sel(), true));
    const bTodas = btn('Seleccionar todas', () => { if (st.sel.size === st.paginas.length) st.sel.clear(); else st.paginas.forEach((p) => st.sel.add(p.k)); pintar(); });
    const bDeshacer = btn('Deshacer', deshacer);
    const accionesSel = [bAntes, bDespues, bGirar, bDuplicar, bQuitar, bExtraer];
    const barra = h('div.barra-paginas', { role: 'toolbar', 'aria-label': 'Acciones con las páginas seleccionadas' }, cuenta, h('div.acciones-fila', {}, bTodas, ...accionesSel, bDeshacer));

    // ---------- Cuadrícula ----------
    const rejilla = h('ul.paginas', { role: 'list', 'aria-label': 'Páginas del PDF nuevo, en orden' });
    // Se dibujan al acercarse a la pantalla y se vacían al alejarse (el canvas de la tarjeta vuelve a 1×1 px). Solo se
    // pinta lo que sigue cerca: al desplazarse rápido no se encolan las páginas por las que se pasó de largo (medido:
    // sin esto, 85 de 100 quedaban pintadas al llegar al final).
    const cerca = new Set();
    const visor = new IntersectionObserver((ents) => {
      for (const e of ents) {
        if (e.isIntersecting) cerca.add(e.target);
        else { cerca.delete(e.target); if (e.target.classList.contains('pintada')) liberar(e.target); }
      }
      bombear();
    }, { rootMargin: '400px 0px' });
    let bombeando = false;
    async function bombear() {
      if (bombeando) return; bombeando = true;
      try {
        for (;;) {
          const li = [...cerca].find((x) => !x.classList.contains('pintada') && !x.dataset.sinMiniatura);
          if (!li) break;
          await dibujar(li);
        }
      } finally { bombeando = false; }
    }
    limpiar.push(() => visor.disconnect());

    function miniatura(doc, indice) {
      const key = `${doc}:${indice}`;
      if (miniaturas.has(key)) { const c = miniaturas.get(key); miniaturas.delete(key); miniaturas.set(key, c); return Promise.resolve(c); }
      if (!pendientes.has(key)) {
        const a = st.archivos.find((x) => x.doc === doc);
        const c = document.createElement('canvas');
        pendientes.set(key, (a?.vista ? a.vista.pintar(indice + 1, c, 120) : Promise.reject(new Error('sin vista')))
          .then(() => { guardarMiniatura(key, c); pendientes.delete(key); return c; })
          .catch((e) => { diag('unir:miniatura', { modulo: 'unir', exito: false, codigo: codigoDeError(e) }); pendientes.delete(key); return null; }));
      }
      return pendientes.get(key);
    }
    function guardarMiniatura(key, c) {
      miniaturas.set(key, c);
      for (const [k, v] of miniaturas) { if (miniaturas.size <= MAX_MINIATURAS) break; miniaturas.delete(k); v.width = v.height = 0; }
    }
    function liberar(li) {
      const c = li.querySelector('canvas'); if (c) { c.width = 1; c.height = 1; }
      li.classList.remove('pintada');
    }
    async function dibujar(li) {
      if (li.classList.contains('pintada')) return;
      let c = await miniatura(li.dataset.doc, Number(li.dataset.indice));
      if (c && !c.width) c = await miniatura(li.dataset.doc, Number(li.dataset.indice)); // la expulsó la LRU mientras esperaba
      const destino = li.querySelector('canvas');
      if (!c || !c.width || !destino) { li.dataset.sinMiniatura = '1'; return; } // se ve el número de página
      if (!cerca.has(li)) return; // se alejó mientras se pintaba: queda en la caché
      destino.width = c.width; destino.height = c.height;
      destino.getContext('2d').drawImage(c, 0, 0);
      li.classList.add('pintada');
    }

    function tarjeta(p, i) {
      const a = st.archivos.find((x) => x.doc === p.doc);
      const t = a.tamanos[p.indice] || { w: 1, h: 1, giro: 0 };
      const giroTotal = (t.giro + p.giro) % 360;
      const elegida = st.sel.has(p.k);
      const b = h('button.pagina-btn', { type: 'button', 'aria-pressed': String(elegida), 'aria-label': `Posición ${i + 1}: ${etiquetaPagina(p, a, st.archivos.length > 1)}${p.giro ? `, girada ${p.giro}°` : ''}` },
        h('span.pagina-marco', { 'aria-hidden': 'true' },
          h('canvas', { width: '1', height: '1' }),
          h('span.pagina-num', {}, String(p.indice + 1))),
        h('span.pagina-pie', { 'aria-hidden': 'true' }, h('span', {}, String(i + 1)), st.archivos.length > 1 ? h('span.pagina-letra', {}, `${a.letra}${p.indice + 1}`) : ''));
      const li = h('li.pagina', { 'data-k': p.k, 'data-doc': p.doc, 'data-indice': String(p.indice), 'data-giro': String(giroTotal) }, b);
      if (p.giro) b.querySelector('canvas').style.transform = `rotate(${p.giro}deg)`; // CSSOM: la CSP no deja atributos style
      b.addEventListener('click', (e) => { if (arrastre.recienSoltado) { e.preventDefault(); return; } if (st.sel.has(p.k)) st.sel.delete(p.k); else st.sel.add(p.k); actualizarSeleccion(); });
      prepararArrastre(li, b, p);
      return li;
    }

    function actualizarSeleccion() {
      for (const li of rejilla.children) li.firstChild.setAttribute('aria-pressed', String(st.sel.has(li.dataset.k)));
      const n = st.sel.size;
      cuenta.textContent = n ? `${n} ${n === 1 ? 'seleccionada' : 'seleccionadas'}` : 'Toca páginas para elegirlas';
      for (const x of accionesSel) x.disabled = !n;
      bTodas.textContent = n && n === st.paginas.length ? 'Quitar selección' : 'Seleccionar todas';
      bDeshacer.disabled = !st.historial.length;
    }

    // ---------- Arrastrar (ratón: al moverse; dedo: tras mantener 350 ms) ----------
    const arrastre = { activo: null, recienSoltado: false };
    function prepararArrastre(li, b, p) {
      let x0 = 0, y0 = 0, temporizador = 0, id = null, tipo = '';
      const empezar = () => {
        arrastre.activo = { p, li }; li.classList.add('arrastrando'); rejilla.classList.add('ordenando');
        if (!st.sel.has(p.k)) { st.sel.clear(); st.sel.add(p.k); actualizarSeleccion(); }
        try { b.setPointerCapture(id); } catch { /* sin captura */ }
        navigator.vibrate?.(10);
      };
      b.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        x0 = e.clientX; y0 = e.clientY; id = e.pointerId; tipo = e.pointerType;
        if (tipo !== 'mouse') temporizador = setTimeout(empezar, 350);
      });
      b.addEventListener('pointermove', (e) => {
        const d = Math.hypot(e.clientX - x0, e.clientY - y0);
        if (!arrastre.activo) {
          if (tipo !== 'mouse' && d > 8) clearTimeout(temporizador); // el dedo se movió: es desplazamiento, no arrastre
          if (tipo === 'mouse' && e.buttons === 1 && d > 8) empezar();
          return;
        }
        li.style.transform = `translate(${e.clientX - x0}px, ${e.clientY - y0}px)`;
        marcarDestino(e.clientX, e.clientY);
      });
      const soltar = (e, cancelado) => {
        clearTimeout(temporizador);
        if (!arrastre.activo) return;
        const destino = cancelado ? null : destinoEn(e.clientX, e.clientY);
        li.style.transform = ''; li.classList.remove('arrastrando'); rejilla.classList.remove('ordenando');
        for (const x of rejilla.querySelectorAll('.antes, .despues')) x.classList.remove('antes', 'despues');
        arrastre.activo = null; arrastre.recienSoltado = true; setTimeout(() => { arrastre.recienSoltado = false; }, 50);
        if (destino) cambiar(moverA(st.paginas, st.sel, destino.k, destino.lado), 'Páginas movidas.');
      };
      b.addEventListener('pointerup', (e) => soltar(e, false));
      b.addEventListener('pointercancel', (e) => soltar(e, true));
      b.addEventListener('touchmove', (e) => { if (arrastre.activo) e.preventDefault(); }, { passive: false });
      b.addEventListener('contextmenu', (e) => { if (tipo !== 'mouse') e.preventDefault(); });
    }
    function destinoEn(x, y) {
      const el = document.elementsFromPoint(x, y).map((n) => n.closest?.('li.pagina')).find((n) => n && !n.classList.contains('arrastrando'));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { k: el.dataset.k, lado: x < r.left + r.width / 2 ? 'antes' : 'despues', el };
    }
    function marcarDestino(x, y) {
      for (const n of rejilla.querySelectorAll('.antes, .despues')) n.classList.remove('antes', 'despues');
      const d = destinoEn(x, y); if (d) d.el.classList.add(d.lado);
    }

    // ---------- Crear el PDF ----------
    const bCrear = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: () => crear(st.paginas, false) } }, 'Crear PDF');
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function crear(paginas, soloSeleccion) {
      if (!paginas.length) return;
      const usados = st.archivos.filter((a) => paginas.some((p) => p.doc === a.doc));
      const entrada = usados.reduce((s, a) => s + a.blob.size, 0);
      ctrl = new AbortController(); const t0 = performance.now();
      const fin = marcarTrabajo(entrada, 'unir');
      progreso.hidden = false; resultado.hidden = true; bCrear.disabled = true;
      txtProg.textContent = 'Preparando…';
      const fases = { copiar: (x) => `Copiando páginas: ${x.hechas} de ${x.total}`, guardar: () => 'Guardando el PDF…', verificar: () => 'Comprobando el resultado…' };
      try {
        const nombre = nombreSalida(usados.map((a) => a.nombre), soloSeleccion);
        const r = await editor.armar(paginas.map(({ doc, indice, giro }) => ({ doc, indice, giro })), { titulo: nombre.replace(/\.pdf$/i, ''), signal: ctrl.signal, alProgreso: (x) => { txtProg.textContent = fases[x.fase]?.(x) || ''; } });
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        diag('unir:fin', { modulo: 'unir', exito: true, duracionMs: performance.now() - t0, archivos: usados.length, paginas: r.paginas, entrada, salida: blob.size });
        mostrarResultado(blob, nombre, r.paginas, usados);
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada; tus PDF siguen como estaban.');
        else { avisar(e.message); diag('unir:fin', { modulo: 'unir', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e), entrada }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bCrear.disabled = false; }
    }

    function mostrarResultado(blob, nombre, paginas, usados) {
      const archivo = comoArchivo(blob, nombre, 'application/pdf');
      resultado.replaceChildren(h('div.ventana', { tabindex: '-1', 'aria-labelledby': 't-res-unir' },
        h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: 't-res-unir' }, 'PDF listo')),
        h('div.ventana-cuerpo', {},
          h('p.cifra', {}, `${paginas} ${paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(blob.size)}`),
          h('p.suave', { id: 'nombre-salida' }, nombre),
          usados.some((a) => a.restringido) ? h('p.suave.pequeno', {}, 'Las restricciones del PDF original no se conservan en este.') : '',
          h('p.suave.pequeno', {}, 'Se comprobó que abre y que tiene todas sus páginas. Los originales no se tocaron.'),
          h('div.acciones', {},
            h('button.pildora.pildora-prim', { type: 'button', on: { click: () => descargarBlob(blob, nombre) } }, 'Descargar'),
            puedeElegirDondeGuardar() ? h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { if ((await guardarArchivo(blob, nombre)) === 'guardado') avisar('Guardado donde elegiste.'); } } }, 'Guardar en…') : '',
            puedeCompartir([archivo]) ? h('button.pildora.pildora-sec', { type: 'button', on: { click: () => compartirArchivos([archivo], { titulo: nombre }) } }, 'Compartir') : '',
            h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const m = await guardarEnProyectoUI([blob], [nombre], { origen: 'unir' }); if (m) avisar(m); } } }, 'Guardar en un proyecto'),
            h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { resultado.hidden = true; } } }, 'Seguir editando')),
          seguirCon([archivo], 'unir'))));
      resultado.hidden = false; avisar('');
      resultado.firstChild.focus();
    }

    // ---------- Pintar ----------
    const vacio = h('div.vacio', {}, h('p', {}, 'Añade uno o varios PDF. Podrás ordenar, girar, duplicar y quitar páginas antes de crear el PDF nuevo.'), h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar los PDF aquí.'));
    const editorZona = h('div', { hidden: true }, h('h2.titulo-seccion', { id: 't-paginas' }, 'Páginas'),
      h('p.suave.pequeno', {}, 'Toca para elegir. Mantén pulsada una página y arrástrala para cambiarla de sitio.'), barra, rejilla, h('div.pila', {}, bCrear, progreso));

    function pintar() {
      listaArchivos.replaceChildren(...st.archivos.map((a) => h('li.recurso', {},
        h('span.archivo-letra', { 'aria-hidden': 'true' }, a.letra),
        h('span.recurso-texto', {}, h('span.recurso-nombre', {}, a.nombre), h('span.suave.pequeno', {}, `${a.paginas} ${a.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(a.blob.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', 'aria-label': `Quitar ${a.nombre}`, on: { click: () => quitarArchivo(a) } }, 'Quitar'))));
      listaArchivos.hidden = !st.archivos.length; vacio.hidden = !!st.archivos.length;
      editorZona.hidden = !st.archivos.length;
      bProyecto.textContent = st.archivos.length ? 'Añadir PDF de un proyecto' : 'Usar PDF de un proyecto';
      bAnadir.lastChild.textContent = st.archivos.length ? 'Añadir otro PDF' : 'Añadir PDF';
      visor.disconnect(); cerca.clear();
      rejilla.replaceChildren(...st.paginas.map(tarjeta));
      for (const li of rejilla.children) visor.observe(li); // el observador avisa enseguida de las que ya están a la vista
      bCrear.textContent = `Crear PDF (${st.paginas.length} ${st.paginas.length === 1 ? 'página' : 'páginas'})`;
      bCrear.disabled = !st.paginas.length;
      actualizarSeleccion();
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, multiple: true, alSoltar: (fs) => { if (!ctrl) anadir(fs); }, alRechazar: (n) => avisar(n === 1 ? 'Eso no es un PDF.' : `${n} archivos no son PDF y no se añadieron.`) }));
    limpiar.push(() => { for (const a of st.archivos) a.vista?.cerrar(); });

    zona.append(
      h('h1.par', {}, 'Unir y ordenar PDF. ', h('span.suave', {}, 'Los archivos no salen de este teléfono.')),
      h('div.pila', {}, bAnadir, bProyecto), listaArchivos, vacio, avisos, editorZona, resultado,
      h('div.estado-fijo', {}, estado),
    );
    pintar();
    // Flujo conectado: llega un PDF de otra herramienta (p. ej. la portada) y se añade como el primero.
    const llegado = recoger('unir');
    if (llegado) { await anadir(llegado.archivos); avisar(`${llegado.archivos.length === 1 ? 'Llegó' : 'Llegaron'} de otra herramienta: añade el PDF con el que quieras unirlo.`); }
  },
};
