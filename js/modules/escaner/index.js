// Escáner de bolsillo (INSTRUCTIONS 4.1, CONTEXT §9.2, ADR-016): fotos de páginas → PDF derecho, limpio y liviano.
// Flujo: tomar o elegir fotos → para cada una, la app propone las 4 esquinas y el usuario las ajusta (obligatorio:
// la detección puede fallar) → se endereza con el filtro elegido → lista de páginas (reordenar, girar, repetir la
// toma, quitar) → «Crear PDF», ajustado a 5 MB si se pide. Todo el trabajo pesado va en engines/escaner/escaner-worker.js
// con runOnce: un worker nuevo por foto, que se termina al acabar (una foto de 12 MP a la vez, memoria liberada).
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { runOnce } from '../../core/workers.js';
import { ventanaResultado } from '../../core/resultado.js';
import { FILTROS } from '../../engines/escaner/vision.js';

const ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.heic,.heif';
const WORKER = new URL('../../engines/escaner/escaner-worker.js', import.meta.url).href;
const MAX_PAGINAS = 60;
const OBJETIVO = 5 * 1024 * 1024 * 0.96; // «≤ 5 MB» con un 4 % de margen para las plataformas que cuentan en MB decimales
const esImagen = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
let ctrl = null, limpiar = [], urls = [];
const url = (buf, tipo = 'image/jpeg') => { const u = URL.createObjectURL(new Blob([buf], { type: tipo })); urls.push(u); return u; };
const soltar = (u) => { if (!u) return; URL.revokeObjectURL(u); urls = urls.filter((x) => x !== u); };

const grupo = (nombre, titulo, opciones, valor, alCambiar) => h('div.pila', {},
  h('span', { id: `t-${nombre}` }, titulo),
  h('div.opciones', { role: 'radiogroup', 'aria-labelledby': `t-${nombre}`, on: { change: alCambiar } }, ...opciones.map(([v, txt, nota]) =>
    h('label.opcion-check.opcion', { for: `${nombre}-${v}` }, h('input', { id: `${nombre}-${v}`, type: 'radio', name: nombre, value: v, checked: v === valor }),
      h('span', {}, txt, nota ? h('span.suave.pequeno.bloque', {}, nota) : '')))));

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Editor de las 4 esquinas sobre la vista de la foto. Cada esquina es un botón de 44 px que se arrastra (puntero o
 * dedo) o se mueve con las flechas del teclado. Resuelve con las esquinas (0..1) o null si se cancela.
 */
function editarEsquinas(contenedor, { vista, esquinas, detectadas, confianza, titulo }) {
  return new Promise((resolve) => {
    let q = esquinas.map((p) => [...p]);
    const img = h('img.esquinas-foto', { src: vista, alt: 'Foto de la página', draggable: false });
    const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('class', 'esquinas-trazo'); svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    const poli = document.createElementNS(SVG, 'polygon'); svg.append(poli);
    const NOMBRES = ['superior izquierda', 'superior derecha', 'inferior derecha', 'inferior izquierda'];
    const asas = NOMBRES.map((n, i) => h('button.esquina', { type: 'button', 'aria-label': `Esquina ${n}. Arrástrala o muévela con las flechas.`, dataset: { i } }));
    const lienzo = h('div.esquinas-lienzo', {}, img, svg, ...asas);
    const pintar = () => {
      poli.setAttribute('points', q.map(([x, y]) => `${x * 1000},${y * 1000}`).join(' '));
      asas.forEach((a, i) => { a.style.left = `${q[i][0] * 100}%`; a.style.top = `${q[i][1] * 100}%`; });
    };
    const mover = (i, x, y) => { q[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; pintar(); };
    let activa = -1;
    const posicion = (e) => { const r = img.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    lienzo.addEventListener('pointerdown', (e) => {
      const a = e.target.closest('.esquina');
      // Tocar fuera de una esquina lleva la más cercana a ese punto (más fácil en un teléfono).
      const p = posicion(e);
      activa = a ? Number(a.dataset.i) : q.map(([x, y], i) => [Math.hypot(x - p[0], y - p[1]), i]).sort((m, n) => m[0] - n[0])[0][1];
      lienzo.setPointerCapture(e.pointerId); if (!a) mover(activa, ...p); asas[activa].focus({ preventScroll: true }); e.preventDefault();
    });
    lienzo.addEventListener('pointermove', (e) => { if (activa >= 0) mover(activa, ...posicion(e)); });
    const fin = () => { activa = -1; };
    lienzo.addEventListener('pointerup', fin); lienzo.addEventListener('pointercancel', fin);
    lienzo.addEventListener('keydown', (e) => {
      const a = e.target.closest('.esquina'); if (!a) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      const i = Number(a.dataset.i); const paso = e.shiftKey ? 0.02 : 0.005; mover(i, q[i][0] + d[0] * paso, q[i][1] + d[1] * paso); e.preventDefault();
    });
    const cerrar = (v) => { contenedor.replaceChildren(); contenedor.hidden = true; resolve(v); };
    contenedor.replaceChildren(h('div.ventana.editor-esquinas', { tabindex: '-1', 'aria-labelledby': 't-esquinas' },
      h('div.ventana-barra', {}, h('span.ventana-puntos', { 'aria-hidden': 'true' }), h('span', { id: 't-esquinas' }, titulo)),
      h('div.ventana-cuerpo', {},
        h('p.suave.pequeno', { id: 'aviso-esquinas' }, confianza < 0.6
          ? 'No se distingue bien la hoja: arrastra cada esquina hasta la punta de la página.'
          : 'Revisa que las 4 esquinas estén en las puntas de la página. Arrástralas si hace falta.'),
        lienzo,
        h('div.acciones', {},
          h('button.pildora.pildora-prim', { type: 'button', id: 'b-esquinas-ok', on: { click: () => cerrar(q) } }, 'Usar estas esquinas'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { q = detectadas.map((p) => [...p]); pintar(); } } }, 'Las detectadas'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { q = [[0, 0], [1, 0], [1, 1], [0, 1]]; pintar(); } } }, 'Toda la foto'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => cerrar(null) } }, 'Cancelar')))));
    contenedor.hidden = false; pintar();
    contenedor.firstChild.focus({ preventScroll: false });
    contenedor.scrollIntoView?.({ block: 'start' });
  });
}

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    for (const u of urls) URL.revokeObjectURL(u);
    limpiar = []; urls = [];
  },

  async montar(zona) {
    // Cada página: { id, file, detectadas, esquinas, confianza, vista (url), rotacion, hecha: { bytes, tipo, ancho, alto, mini (url) } }
    const st = { paginas: [], filtro: 'mejorado', papel: 'carta', ocupado: false };
    let sig = 1;
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    const editor = h('div', { id: 'editor-esquinas', hidden: true });
    const resultado = h('div', { hidden: true });
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const tarea = (op, datos, transfer = []) => runOnce(WORKER, { op, ...datos }, { transfer, signal: ctrl?.signal, name: `escaner-${op}`, onProgress: (p) => { if (p.fase === 'ajustar') txtProg.textContent = `Ajustando el tamaño (paso ${p.paso} de ${p.pasos})…`; } });
    const ocupar = async (fn) => {
      if (st.ocupado) return; st.ocupado = true; ctrl = new AbortController(); botones(true);
      try { await fn(); } catch (e) { if (e.name === 'AbortError') avisar('Cancelado.'); else { avisar(e.message); diag('escaner:error', { modulo: 'escaner', exito: false, codigo: e.code || codigoDeError(e) }); } }
      finally { st.ocupado = false; ctrl = null; progreso.hidden = true; botones(false); pintar(); }
    };

    async function procesar(p) {
      const r = await tarea('procesar', { bytes: await p.file.arrayBuffer(), esquinas: p.esquinas, filtro: st.filtro, papel: st.papel, rotacion: p.rotacion });
      soltar(p.hecha?.mini);
      p.hecha = { bytes: r.bytes, tipo: r.tipo, ancho: r.ancho, alto: r.alto, mini: url(r.mini) };
    }

    /** Prepara (detecta), pide las esquinas y endereza; si `p` existe, repite la toma o reajusta. */
    async function capturar(file, p = null, { soloAjustar = false } = {}) {
      if (!soloAjustar) {
        txtProg.textContent = 'Buscando la hoja en la foto…'; progreso.hidden = false;
        const r = await tarea('preparar', { bytes: await file.arrayBuffer() });
        progreso.hidden = true;
        if (p) soltar(p.vista);
        p = Object.assign(p || { id: sig++, rotacion: 0 }, { file, detectadas: r.esquinas, esquinas: r.esquinas, confianza: r.confianza, vista: url(r.vista) });
        diag('escaner:detectar', { modulo: 'escaner', exito: true, duracionMs: r.ms, confianza: Math.round(r.confianza * 100) });
      }
      const n = st.paginas.includes(p) ? st.paginas.indexOf(p) + 1 : st.paginas.length + 1;
      const q = await editarEsquinas(editor, { vista: p.vista, esquinas: p.esquinas, detectadas: p.detectadas, confianza: p.confianza, titulo: `Página ${n}: esquinas` });
      if (!q) return false;
      p.esquinas = q;
      txtProg.textContent = 'Enderezando la página…'; progreso.hidden = false;
      await procesar(p);
      if (!st.paginas.includes(p)) st.paginas.push(p);
      return true;
    }

    async function agregar(files) {
      const buenas = files.filter(esImagen); const malas = files.length - buenas.length;
      const sitio = MAX_PAGINAS - st.paginas.length;
      if (!buenas.length) { if (malas) avisar('Eso no es una imagen.'); return; }
      resultado.hidden = true;
      await ocupar(async () => {
        let hechas = 0;
        for (const f of buenas.slice(0, sitio)) { if (await capturar(f)) hechas++; else break; pintar(); }
        const avisos = [];
        if (malas) avisos.push(`${malas === 1 ? 'Un archivo no es una imagen' : `${malas} archivos no son imágenes`} y no se añadió.`);
        if (buenas.length > sitio) avisos.push(`Caben hasta ${MAX_PAGINAS} páginas por escaneo.`);
        avisar(avisos.join(' ') || (hechas ? `${hechas === 1 ? 'Página añadida' : `${hechas} páginas añadidas`}. Toma otra foto o crea el PDF.` : ''));
      });
    }
    const tomar = async () => agregar(await elegirArchivos({ accept: 'image/*', capture: 'environment' }));
    const elegir = async () => agregar(await elegirArchivos({ accept: ACCEPT, multiple: true }));

    async function reprocesarTodas(motivo) {
      if (!st.paginas.length) return;
      resultado.hidden = true;
      await ocupar(async () => {
        progreso.hidden = false;
        for (let i = 0; i < st.paginas.length; i++) { txtProg.textContent = `${motivo}: página ${i + 1} de ${st.paginas.length}…`; await procesar(st.paginas[i]); }
        avisar('Listo.');
      });
    }

    const lista = h('ol.lista-imagenes', { id: 'paginas-escaner', 'aria-label': 'Páginas escaneadas, en el orden del PDF' });
    const resumen = h('p.suave', { id: 'resumen-escaner', 'aria-live': 'polite' });
    const ajustar5 = h('input', { type: 'checkbox', id: 'ajustar-5', checked: true });
    const bCrear = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-crear-escaneo', on: { click: crear } }, 'Crear PDF');
    const bTomar = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-tomar', on: { click: tomar } }, icono('camara', { tam: 20 }), 'Tomar foto');
    const bElegir = h('button.pildora.pildora-sec.ancho', { type: 'button', id: 'b-elegir-fotos', on: { click: elegir } }, icono('imagen', { tam: 20 }), 'Elegir fotos');
    const botones = (off) => { for (const b of [bCrear, bTomar, bElegir, ...lista.querySelectorAll('button')]) b.disabled = off; if (!off) pintar(); };
    const inicio = h('div.pila', {},
      h('p.suave.pequeno', {}, 'Pon la hoja sobre una mesa más oscura que el papel, con buena luz, y que se vea entera. Después ajustas las esquinas.'),
      h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar fotos aquí.'));
    const panel = h('div.pila', { hidden: true },
      h('h2.titulo-seccion', {}, 'Páginas'), lista,
      h('h2.titulo-seccion', {}, 'Cómo se ve'),
      grupo('filtro', 'Filtro', Object.entries(FILTROS).map(([id, f]) => [id, f.nombre, { original: 'Los colores de la foto.', mejorado: 'Papel blanco y texto oscuro, con color.', gris: 'Sin color.', bn: 'Solo blanco y negro: el más nítido para texto.' }[id]]), st.filtro,
        (e) => { st.filtro = e.target.value; reprocesarTodas('Aplicando el filtro'); }),
      grupo('papel', 'Tamaño de página', [['carta', 'Carta'], ['a4', 'A4'], ['hoja', 'El de la hoja fotografiada']], st.papel,
        (e) => { st.papel = e.target.value; reprocesarTodas('Cambiando el tamaño'); }),
      h('label.opcion-check', { for: 'ajustar-5' }, ajustar5, h('span', {}, 'Que pese 5 MB como máximo', h('span.suave.pequeno.bloque', {}, 'Si no cabe, baja la calidad de las fotos lo justo.'))),
      resumen, bCrear);

    function mover(i, d) { const j = i + d; if (j < 0 || j >= st.paginas.length) return; [st.paginas[i], st.paginas[j]] = [st.paginas[j], st.paginas[i]]; resultado.hidden = true; pintar(); lista.querySelectorAll('li')[j]?.querySelector(d < 0 ? '.subir' : '.bajar')?.focus(); }
    function quitar(i) { const [p] = st.paginas.splice(i, 1); soltar(p.vista); soltar(p.hecha?.mini); resultado.hidden = true; pintar(); }
    const girar = (p) => { p.rotacion = (p.rotacion + 1) % 4; resultado.hidden = true; ocupar(async () => { txtProg.textContent = 'Girando…'; progreso.hidden = false; await procesar(p); }); };
    const reajustar = (p) => { resultado.hidden = true; ocupar(() => capturar(p.file, p, { soloAjustar: true })); };
    const repetir = async (p) => { const [f] = await elegirArchivos({ accept: 'image/*', capture: 'environment' }); if (!f) return; resultado.hidden = true; await ocupar(() => capturar(f, p)); };

    function pintar() {
      const n = st.paginas.length;
      panel.hidden = n === 0; inicio.hidden = n > 0;
      bTomar.lastChild.textContent = n ? 'Tomar otra foto' : 'Tomar foto';
      lista.replaceChildren(...st.paginas.map((p, i) => h('li.imagen-fila.pagina-escaneada', {},
        h('img.imagen-mini', { src: p.hecha?.mini || p.vista, alt: `Página ${i + 1}`, decoding: 'async' }),
        h('span.archivo-texto', {}, h('span.archivo-nombre', {}, `Página ${i + 1}`),
          h('span.suave.pequeno', {}, p.hecha ? `${fmtMB(p.hecha.bytes.byteLength)}${p.confianza < 0.6 ? ' · revisa las esquinas' : ''}` : '')),
        h('span.imagen-botones', {},
          h('button.pildora.pildora-sec.icono-solo.subir', { type: 'button', disabled: st.ocupado || i === 0, 'aria-label': `Subir la página ${i + 1}`, on: { click: () => mover(i, -1) } }, '↑'),
          h('button.pildora.pildora-sec.icono-solo.bajar', { type: 'button', disabled: st.ocupado || i === n - 1, 'aria-label': `Bajar la página ${i + 1}`, on: { click: () => mover(i, 1) } }, '↓'),
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', disabled: st.ocupado, 'aria-label': `Girar la página ${i + 1}`, on: { click: () => girar(p) } }, '↻'),
          h('button.pildora.pildora-sec.icono-solo.ajustar', { type: 'button', disabled: st.ocupado, 'aria-label': `Ajustar las esquinas de la página ${i + 1}`, on: { click: () => reajustar(p) } }, '⌗'),
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', disabled: st.ocupado, 'aria-label': `Repetir la foto de la página ${i + 1}`, on: { click: () => repetir(p) } }, '⟲'),
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', disabled: st.ocupado, 'aria-label': `Quitar la página ${i + 1}`, on: { click: () => quitar(i) } }, '✕')))));
      const total = st.paginas.reduce((s, p) => s + (p.hecha?.bytes.byteLength || 0), 0);
      resumen.textContent = n ? `${n} ${n === 1 ? 'página' : 'páginas'} · unos ${fmtMB(total)} antes de armar el PDF.` : '';
      bCrear.textContent = `Crear PDF (${n} ${n === 1 ? 'página' : 'páginas'})`;
    }

    async function crear() {
      if (!st.paginas.length) return;
      resultado.hidden = true;
      await ocupar(async () => {
        const t0 = performance.now(); progreso.hidden = false; txtProg.textContent = 'Armando el PDF…';
        const paginas = st.paginas.map((p) => ({ bytes: p.hecha.bytes.slice(0), tipo: p.hecha.tipo, ancho: p.hecha.ancho, alto: p.hecha.alto }));
        const r = await tarea('armar', { paginas, objetivo: ajustar5.checked ? OBJETIVO : 0, titulo: 'Escaneo' }, paginas.map((p) => p.bytes));
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        const n = r.paginas; const nombre = `Escaneo (${n} ${n === 1 ? 'página' : 'páginas'}).pdf`;
        const avisos = [];
        if (r.ajuste) avisos.push(`Para que pese menos de 5 MB se bajó la calidad de las fotos${r.ajuste.escala < 1 ? ` y su resolución al ${Math.round(r.ajuste.escala * 100)} %` : ''}.`);
        if (!r.cabe) avisos.push('Aun así pesa más de 5 MB: prueba el filtro «Blanco y negro» o divide el escaneo en dos PDF.');
        diag('escaner:fin', { modulo: 'escaner', exito: true, duracionMs: performance.now() - t0, salida: blob.size, paginas: n, ajustado: !!r.ajuste, cabe: r.cabe });
        ventanaResultado(resultado, { id: 'escaner', blob, nombre, paginas: n, origen: 'escaner', avisar, avisos,
          nota: 'Se comprobó que abre y que tiene todas sus páginas. Tus fotos no se tocaron ni salieron del teléfono.' });
        avisar('');
      });
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, multiple: true, alSoltar: (fs) => agregar(fs), alRechazar: () => avisar('Eso no es una imagen.') }));
    zona.append(
      h('h1.par', {}, 'Escáner. ', h('span.suave', {}, 'Tus fotos no salen de este teléfono.')),
      h('div.pila', {}, bTomar, bElegir), inicio, editor, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
    pintar();
  },
};
