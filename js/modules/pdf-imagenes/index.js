// «PDF a imágenes» (Caja PDF, CONTEXT §9.3): páginas → PNG o JPG a un DPI elegido; varias, en un ZIP.
// Motor: engines/pdf/raster.js (pdf.js). Ver o convertir no modifica el PDF; con restricciones del autor se pregunta.
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar, pedirTexto } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar, comoArchivo, aceptaArchivo } from '../../core/files.js';
import { elegirPdfDeProyecto } from '../../core/elegir-proyecto.js';
import { crc32Blob, buildZip } from '../../core/zip.js';
import { ventanaResultado } from '../../core/resultado.js';
import { diagnosticarPdf } from '../../engines/pdf/motores.js';
import { abrirRaster, nombreImagen } from '../../engines/pdf/raster.js';

const ACCEPT = 'application/pdf,.pdf';
const pausa = () => new Promise((r) => setTimeout(r, 0));
let ctrl = null, limpiar = [], raster = null;

const grupo = (nombre, titulo, opciones, valor) => h('div.pila', {},
  h('span', { id: `t-${nombre}` }, titulo),
  h('div.opciones', { role: 'radiogroup', 'aria-labelledby': `t-${nombre}` }, ...opciones.map(([v, txt, nota]) =>
    h('label.opcion-check.opcion', { for: `${nombre}-${v}` }, h('input', { id: `${nombre}-${v}`, type: 'radio', name: nombre, value: v, checked: v === valor }),
      h('span', {}, txt, nota ? h('span.suave.pequeno.bloque', {}, nota) : '')))));

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = []; raster?.cerrar(); raster = null;
  },

  async montar(zona) {
    const st = { archivo: null, paginas: 0 };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    const leer = (n) => zona.querySelector(`input[name="${n}"]:checked`)?.value;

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

    async function cargar(f) {
      if (ctrl) return;
      if (!aceptaArchivo(f, ACCEPT)) { avisar(`«${f.name}» no es un PDF.`); return; }
      const mem = clasificarEntrada(f.size, MODELOS.cajaPdf);
      if (mem.nivel === 'bloqueo' && !(await confirmar('Demasiado grande para este teléfono', `«${f.name}» pesa ${fmtMB(f.size)}; este teléfono aguanta unos ${mem.avisoHastaMB} MB para esta tarea. Si sigues, la pestaña podría cerrarse (tus archivos no se pierden).`, { aceptar: 'Intentar de todos modos', peligro: true }))) return;
      avisar(`Abriendo «${f.name}»…`); resultado.hidden = true;
      const bytes = new Uint8Array(await f.arrayBuffer());
      let password, d;
      for (;;) {
        d = await diagnosticarPdf(bytes, password);
        if (d.estado !== 'contrasena' && d.estado !== 'contrasena-incorrecta') break;
        const pw = await pedirTexto(d.estado === 'contrasena-incorrecta' ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', { tipo: 'password', etiqueta: `Contraseña de «${f.name}»`, autocomplete: 'off', mensajeVacio: 'Escribe la contraseña.' }, { aceptar: 'Abrir' });
        if (pw == null) { avisar(`Sin la contraseña no se puede abrir «${f.name}».`); return; }
        password = pw;
      }
      if (d.estado !== 'ok') { avisar(`No se pudo abrir «${f.name}»: parece dañado.`); return; }
      if (d.restringido && !(await confirmar('PDF con restricciones', `«${f.name}» tiene restricciones de su autor (por ejemplo, no permite copiar su contenido). ¿Es tuyo o tienes permiso para sacar imágenes de sus páginas? El original no se modifica.`, { aceptar: 'Sí, tengo permiso', cancelar: 'No' }))) { avisar(`No se convirtió «${f.name}».`); return; }
      raster?.cerrar();
      try { raster = await abrirRaster(bytes, { password }); } catch (e) { avisar(`No se pudo abrir «${f.name}»: ${e.message}`); return; }
      st.archivo = { nombre: f.name, blob: f }; st.paginas = raster.paginas;
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', {}, f.name), h('span.suave.pequeno', {}, `${st.paginas} ${st.paginas === 1 ? 'página' : 'páginas'} · ${fmtMB(f.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirUno } }, 'Cambiar'));
      inDesde.max = inHasta.max = String(st.paginas); inDesde.value = '1'; inHasta.value = String(st.paginas);
      grupoRango.hidden = st.paginas === 1; elegir.hidden = true; panel.hidden = false; avisar(''); actualizar();
      diag('pdf-imagenes:abrir', { modulo: 'pdf-imagenes', exito: true, paginas: st.paginas });
    }

    // ---------- Opciones ----------
    const inDesde = h('input', { id: 'desde', type: 'number', min: '1', inputmode: 'numeric', value: '1' });
    const inHasta = h('input', { id: 'hasta', type: 'number', min: '1', inputmode: 'numeric', value: '1' });
    const filaRango = h('div.fila-rango', { hidden: true }, h('label.campo', { for: 'desde' }, h('span', {}, 'Desde la página'), inDesde), h('label.campo', { for: 'hasta' }, h('span', {}, 'Hasta la página'), inHasta));
    const grupoRango = h('div.pila', {}, grupo('paginas', 'Páginas', [['todas', 'Todas'], ['rango', 'Algunas']], 'todas'), filaRango);
    const resumen = h('p.suave', { id: 'resumen-pdf-imagenes', 'aria-live': 'polite' });
    const bConvertir = h('button.pildora.pildora-prim.ancho', { type: 'button', on: { click: convertir } }, 'Convertir');
    const panel = h('div.pila', { hidden: true }, tarjeta, grupoRango,
      grupo('dpi', 'Resolución', [['72', 'Pantalla (72 DPI)', 'Para verlas en el teléfono o en un mensaje.'], ['150', 'Normal (150 DPI)', 'Buena para casi todo.'], ['300', 'Impresión (300 DPI)', 'Nítidas al imprimir; pesan más.']], '150'),
      grupo('formato', 'Formato', [['jpg', 'JPG', 'Más liviano. Bien para fotos y escaneos.'], ['png', 'PNG', 'Sin pérdida: texto y gráficos más nítidos.']], 'jpg'),
      resumen, bConvertir);

    function elegidas() {
      if (leer('paginas') !== 'rango' || st.paginas === 1) return { desde: 1, hasta: st.paginas };
      const a = Math.trunc(Number(inDesde.value)), b = Math.trunc(Number(inHasta.value));
      if (!(a >= 1 && b >= a && b <= st.paginas)) return null;
      return { desde: a, hasta: b };
    }
    async function actualizar() {
      if (!raster) return;
      filaRango.hidden = leer('paginas') !== 'rango';
      const r = elegidas(); const dpi = Number(leer('dpi'));
      if (!r) { resumen.textContent = `Elige páginas entre 1 y ${st.paginas}, con «desde» menor o igual que «hasta».`; bConvertir.disabled = true; return; }
      const n = r.hasta - r.desde + 1; const m = await raster.medida(r.desde, dpi);
      resumen.textContent = `${n} ${n === 1 ? 'imagen' : 'imágenes'} de unos ${m.ancho} × ${m.alto} px${n > 1 ? ', en un ZIP' : ''}.`;
      bConvertir.disabled = false; bConvertir.textContent = n === 1 ? 'Convertir 1 página' : `Convertir ${n} páginas`;
    }
    panel.addEventListener('change', actualizar); panel.addEventListener('input', actualizar);

    // ---------- Convertir ----------
    const txtProg = h('p', { 'aria-live': 'polite' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const resultado = h('div', { hidden: true });

    async function convertir() {
      const r = elegidas(); if (!r || !raster || ctrl) return;
      ctrl = new AbortController(); const { signal } = ctrl; const t0 = performance.now();
      const fin = marcarTrabajo(st.archivo.blob.size, 'pdf-imagenes');
      const dpi = Number(leer('dpi')); const png = leer('formato') === 'png';
      const tipo = png ? 'image/png' : 'image/jpeg'; const ext = png ? 'png' : 'jpg';
      const base = st.archivo.nombre.replace(/\.pdf$/i, '').slice(0, 80);
      const n = r.hasta - r.desde + 1;
      progreso.hidden = false; resultado.hidden = true; bConvertir.disabled = true;
      try {
        const salidas = []; let bajadas = 0, menorDpi = dpi;
        for (let k = r.desde; k <= r.hasta; k++) {
          if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
          txtProg.textContent = `Página ${k - r.desde + 1} de ${n}…`;
          const im = await raster.imagen(k, { dpi, tipo, calidad: 0.9 });
          if (im.bajado) { bajadas++; menorDpi = Math.min(menorDpi, im.dpi); }
          salidas.push({ name: nombreImagen(base, k, st.paginas, ext), blob: im.blob });
          await pausa(); // cede el turno: la pantalla sigue respondiendo y Cancelar funciona
        }
        if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
        let blob, nombre, tipoSalida;
        if (salidas.length === 1) { ({ blob } = salidas[0]); nombre = salidas[0].name; tipoSalida = tipo; }
        else {
          txtProg.textContent = 'Juntando en un ZIP…';
          const entradas = []; for (const s of salidas) entradas.push({ ...s, crc32: await crc32Blob(s.blob) });
          blob = buildZip(entradas); nombre = `${base} (${n} imágenes, ${dpi} DPI).zip`; tipoSalida = 'application/zip';
        }
        const avisos = bajadas ? [`${bajadas === 1 ? 'Una página es' : `${bajadas} páginas son`} muy grandes para un lienzo de este teléfono: ${bajadas === 1 ? 'salió' : 'salieron'} a ${menorDpi} DPI en vez de ${dpi}.`] : [];
        diag('pdf-imagenes:fin', { modulo: 'pdf-imagenes', exito: true, duracionMs: performance.now() - t0, entrada: st.archivo.blob.size, salida: blob.size, paginas: n, dpi });
        ventanaResultado(resultado, { id: 'pdf-imagenes', blob, nombre, tipo: tipoSalida, origen: 'pdf-imagenes', avisar, avisos,
          titulo: n === 1 ? 'Imagen lista' : 'Imágenes listas', cifra: `${n} ${n === 1 ? 'imagen' : 'imágenes'} ${ext.toUpperCase()}`, nota: 'El PDF original no se tocó.' });
        avisar('');
      } catch (e) {
        if (e.name === 'AbortError') avisar('Cancelado. No se creó nada.');
        else { avisar(`No se pudo convertir: ${e.message}`); diag('pdf-imagenes:fin', { modulo: 'pdf-imagenes', exito: false, duracionMs: performance.now() - t0, codigo: codigoDeError(e) }); }
      } finally { fin(); ctrl = null; progreso.hidden = true; bConvertir.disabled = false; }
    }

    limpiar.push(zonaSoltar(zona, { accept: ACCEPT, alSoltar: ([f]) => cargar(f), alRechazar: () => avisar('Eso no es un PDF.') }));
    zona.append(
      h('h1.par', {}, 'PDF a imágenes. ', h('span.suave', {}, 'El archivo no sale de este teléfono.')),
      elegir, panel, progreso, resultado,
      h('div.estado-fijo', {}, estado),
    );
  },
};
