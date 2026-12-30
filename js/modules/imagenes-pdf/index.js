// «Imágenes a PDF» (Caja PDF, CONTEXT §9.3): fotos o capturas → un PDF, una imagen por página, en el orden elegido.
// El trabajo pesado va en engines/pdf/imagenes-worker.js (runOnce: un worker nuevo que se termina al acabar).
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { runOnce } from '../../core/workers.js';
import { ventanaResultado } from '../../core/resultado.js';
import { MAX_IMAGENES } from '../../engines/pdf/imagenes.js';

const ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.avif';
const WORKER = new URL('../../engines/pdf/imagenes-worker.js', import.meta.url).href;
const esImagen = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name);
let ctrl = null, limpiar = [], urls = [];

const grupo = (nombre, titulo, opciones, valor) => h('div.pila', {},
  h('span', { id: `t-${nombre}` }, titulo),
  h('div.opciones', { role: 'radiogroup', 'aria-labelledby': `t-${nombre}` }, ...opciones.map(([v, txt, nota]) =>
    h('label.opcion-check.opcion', { for: `${nombre}-${v}` }, h('input', { id: `${nombre}-${v}`, type: 'radio', name: nombre, value: v, checked: v === valor }),
      h('span', {}, txt, nota ? h('span.suave.pequeno.bloque', {}, nota) : '')))));
const leer = (zona, nombre) => zona.querySelector(`input[name="${nombre}"]:checked`)?.value;

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    for (const u of urls) URL.revokeObjectURL(u);
    limpiar = []; urls = [];
  },

  async montar(zona) {
    const st = { lista: [] }; // [{ file, url }]
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    const agregar = async (files) => {
      if (ctrl) return;
      const buenas = files.filter(esImagen); const malas = files.length - buenas.length;
      const sitio = MAX_IMAGENES - st.lista.length;
      for (const f of buenas.slice(0, sitio)) { const url = URL.createObjectURL(f); urls.push(url); st.lista.push({ file: f, url }); }
      const avisos = [];
      if (malas) avisos.push(`${malas === 1 ? 'Un archivo no es una imagen y no se añadió' : `${malas} archivos no son imágenes y no se añadieron`}.`);
      if (buenas.length > sitio) avisos.push(`Caben hasta ${MAX_IMAGENES} imágenes por PDF; las demás no se añadieron.`);
      avisar(avisos.join(' '));
      resultado.hidden = true; pintar();
    };
    const elegir = async () => agregar(await elegirArchivos({ accept: ACCEPT, multiple: true }));

    const lista = h('ol.lista-imagenes', { id: 'lista-imagenes', 'aria-label': 'Imágenes, en el orden del PDF' });
    const resumen = h('p.suave', { id: 'resumen-imagenes', 'aria-live': 'polite' });
    const bCrear = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: crear } }, 'Crear PDF');
    const vacio = h('div.pila', {},
      h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: elegir } }, icono('imagen', { tam: 20 }), 'Elegir imágenes'),
      h('p.suave.pequeno', {}, 'JPG, PNG, WebP o GIF. Una imagen por página, en el orden que elijas.'),
      h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar imágenes aquí.'));
    const panel = h('div.pila', { hidden: true },
      h('h2.titulo-seccion', {}, 'Orden'), lista,
      h('button.pildora.pildora-sec', { type: 'button', on: { click: elegir } }, 'Añadir más imágenes'),
      h('h2.titulo-seccion', {}, 'Página'),
      grupo('papel', 'Tamaño', [['carta', 'Carta'], ['a4', 'A4'], ['imagen', 'Del tamaño de cada imagen']], 'carta'),
      grupo('orientacion', 'Orientación', [['auto', 'Automática', 'Horizontal si la imagen es apaisada.'], ['vertical', 'Vertical'], ['horizontal', 'Horizontal']], 'auto'),
      grupo('margen', 'Margen', [['sin', 'Sin margen'], ['pequeno', 'Pequeño'], ['normal', 'Normal']], 'pequeno'),
      grupo('calidad', 'Calidad', [['original', 'Original', 'Las fotos JPG van tal cual, sin perder nitidez.'], ['reducida', 'Más liviano', 'Para subirlo a la plataforma: hasta 2000 px por lado.']], 'original'),
      resumen, bCrear);

    function mover(i, d) { const j = i + d; if (j < 0 || j >= st.lista.length) return; [st.lista[i], st.lista[j]] = [st.lista[j], st.lista[i]]; pintar(); lista.querySelectorAll('li')[j]?.querySelector(d < 0 ? '.subir' : '.bajar')?.focus(); }
    function quitar(i) { const [x] = st.lista.splice(i, 1); URL.revokeObjectURL(x.url); urls = urls.filter((u) => u !== x.url); pintar(); }
    function pintar() {
      const n = st.lista.length;
      vacio.hidden = n > 0; panel.hidden = n === 0;
      lista.replaceChildren(...st.lista.map((x, i) => h('li.imagen-fila', {},
        h('img.imagen-mini', { src: x.url, alt: '', loading: 'lazy', decoding: 'async' }),
        h('span.archivo-texto', {}, h('span.archivo-nombre', {}, `${i + 1}. ${x.file.name}`), h('span.suave.pequeno', {}, fmtMB(x.file.size))),
        h('span.imagen-botones', {},
          h('button.pildora.pildora-sec.icono-solo.subir', { type: 'button', disabled: i === 0, 'aria-label': `Subir ${x.file.name}`, on: { click: () => mover(i, -1) } }, '↑'),
          h('button.pildora.pildora-sec.icono-solo.bajar', { type: 'button', disabled: i === n - 1, 'aria-label': `Bajar ${x.file.name}`, on: { click: () => mover(i, 1) } }, '↓'),
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', 'aria-label': `Quitar ${x.file.name}`, on: { click: () => quitar(i) } }, '✕')))));
      const total = st.lista.reduce((s, x) => s + x.file.size, 0);
      resumen.textContent = n ? `${n} ${n === 1 ? 'imagen' : 'imágenes'} · ${fmtMB(total)} → ${n} ${n === 1 ? 'página' : 'páginas'}.` : '';
      bCrear.textContent = `Crear PDF (${n} ${n === 1 ? 'página' : 'páginas'})`;
    }

    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function crear() {
      if (ctrl || !st.lista.length) return;
      const total = st.lista.reduce((s, x) => s + x.file.size, 0);
      const mem = clasificarEntrada(total, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiadas imágenes para este teléfono', `Entre todas pesan ${fmtMB(total)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Prueba con «Más liviano» o en dos PDF. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      ctrl = new AbortController(); const t0 = performance.now(); const fin = marcarTrabajo(total, 'imagenes-pdf');
      const opciones = { papel: leer(zona, 'papel'), orientacion: leer(zona, 'orientacion'), margen: leer(zona, 'margen'), calidad: leer(zona, 'calidad') };
      const n = st.lista.length;
      progreso.hidden = false; resultado.hidden = true; bCrear.disabled = true; txtProg.textContent = 'Leyendo las imágenes…';
      const base = st.lista[0].file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Imágenes';
      try {
        const imagenes = []; for (const x of st.lista) imagenes.push({ nombre: x.file.name, bytes: await x.file.arrayBuffer() });
        const r = await runOnce(WORKER, { imagenes, opciones, titulo: base }, {
          transfer: imagenes.map((x) => x.bytes), signal: ctrl.signal, name: 'imagenes-pdf',
          onProgress: (p) => { txtProg.textContent = `Imagen ${p.hechas} de ${p.total}…`; } });
        const blob = new Blob([r.datos], { type: 'application/pdf' });
        const nombre = n === 1 ? `${base}.pdf` : `${base} (${n} imágenes).pdf`;
        const avisos = [];
        if (r.saltadas.length) avisos.push(`No se pudieron leer ${r.saltadas.length === 1 ? 'esta imagen' : `estas ${r.saltadas.length} imágenes`} y no están en el PDF: ${r.saltadas.join(', ')}. Si son HEIC del iPhone: Ajustes › Cámara › Formatos › «Más compatible», o compártelas como JPG.`);
        if (r.sinDatos) avisos.push(`Se quitaron de ${r.sinDatos === 1 ? 'la foto' : `${r.sinDatos} fotos`} los datos de la cámara y de ubicación (EXIF).`);
        diag('imagenes-pdf:fin', { modulo: 'imagenes-pdf', exito: true, duracionMs: performance.now() - t0, entrada: total, salida: blob.size, imagenes: n, saltadas: r.saltadas.length, recomprimidas: r.recomprimidas });
        ventanaResultado(resultado, { id: 'imagenes-pdf', blob, nombre, paginas: r.paginas, origen: 'imagenes-pdf', avisar, avisos,
          nota: 'Se comprobó que abre y que tiene todas sus páginas. Tus imágenes no se tocaron.' });
        avisar('');
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada.');
        else { avisar(e.message); diag('imagenes-pdf:fin', { modulo: 'imagenes-pdf', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bCrear.disabled = false; }
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, multiple: true, alSoltar: (fs) => agregar(fs), alRechazar: () => avisar('Eso no es una imagen.') }));
    zona.append(
      h('h1.par', {}, 'Imágenes a PDF. ', h('span.suave', {}, 'Tus fotos no salen de este teléfono.')),
      vacio, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
  },
};
