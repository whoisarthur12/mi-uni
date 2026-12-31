// Office → PDF (INSTRUCTIONS Fase 7, ADR-023): Word, Excel y PowerPoint a PDF en el propio teléfono, con un lector
// propio de cada formato y Typst (WASM) para componer. Avisos permanentes de lo que cambia respecto a Office.
import { h, fmtMB } from '../../core/dom.js';
import { icono } from '../../core/icons.js';
import { confirmar } from '../../core/dialogo.js';
import { clasificarEntrada, marcarTrabajo, cierreAnterior } from '../../core/memoria.js';
import { MODELOS } from '../../core/memoria-modelo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { zonaSoltar } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { abrirPdfjs } from '../../engines/pdf/motores.js';
import { convertir, emojiGuardada, soltarMotor, EXTENSIONES, MB_EMOJI } from './motor.js';

const TIPOS = { docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint' };
const extension = (n) => String(n || '').toLowerCase().split('.').pop();
const nombrePdf = (n) => `${String(n || 'documento').replace(/\.(docx|xlsx|pptx)$/i, '')}.pdf`;
const FASES = { leer: 'Leyendo el documento…', fuentes: 'Preparando las fuentes…', emoji: `Descargando la fuente de emojis (${String(MB_EMOJI).replace('.', ',')} MB, solo la primera vez)…`, componer: 'Componiendo el PDF…' };

let ctrl = null;
let quitarZona = null;

export default {
  desmontar() { ctrl?.abort(); ctrl = null; quitarZona?.(); quitarZona = null; soltarMotor(); },

  async montar(zona) {
    const st = { archivo: null, nombre: '', forzar: false };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    const entrada = h('input', { type: 'file', accept: EXTENSIONES, hidden: true, id: 'entrada-office', on: { change: () => { const f = entrada.files[0]; entrada.value = ''; if (f) cargar(f); } } });
    const elegir = h('div.pila', {},
      h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-elegir-office', on: { click: () => entrada.click() } }, icono('pdf', { tam: 20 }), 'Elegir un Word, Excel o PowerPoint'),
      h('p.suave.pequeno', {}, 'Archivos .docx, .xlsx y .pptx (Office 2007 o más nuevo). Los .doc, .xls y .ppt antiguos: ábrelos y guárdalos con el formato nuevo.'),
      h('p.suave.pequeno.solo-puntero', {}, 'También puedes soltar el archivo aquí.'));
    const tarjeta = h('div.archivo', {});
    const contArchivo = h('div', { hidden: true }, tarjeta);
    const avisos = h('div.pila', { id: 'avisos-office' });
    const txtProg = h('p', { id: 'progreso-office' });
    const progreso = h('div.progreso', { hidden: true }, txtProg, h('button.pildora.pildora-sec', { type: 'button', id: 'b-cancelar-office', on: { click: () => ctrl?.abort() } }, 'Cancelar'));
    const bConvertir = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-convertir-office', hidden: true, on: { click: () => ejecutar() } }, 'Convertir a PDF');
    const previa = h('div.previa-office', { id: 'previa-office', hidden: true });
    const resultado = h('div', { hidden: true, id: 'resultado-office' });
    const detalles = h('details.plegable', { id: 'diferencias-office', hidden: true }, h('summary', {}, 'Qué cambió respecto a Office'), h('ul.lista-avisos', {}));

    quitarZona = zonaSoltar(zona, { accept: EXTENSIONES,
      alSoltar: ([f]) => { if (ctrl) { avisar('Espera a que termine la conversión o cancélala.'); return; } cargar(f); },
      alRechazar: () => avisar('Eso no es un documento de Office. Suelta un .docx, .xlsx o .pptx.') });

    function cargar(f) {
      const ext = extension(f.name);
      avisos.replaceChildren(); resultado.hidden = true; previa.hidden = true; detalles.hidden = true; st.forzar = false;
      if (['doc', 'xls', 'ppt'].includes(ext)) { avisar(`Los .${ext} antiguos no se pueden leer aquí. Ábrelo en Office, Google Docs o LibreOffice y guárdalo como .${ext}x.`); return; }
      if (!TIPOS[ext]) { avisar('Elige un archivo .docx, .xlsx o .pptx.'); return; }
      st.archivo = f; st.nombre = f.name;
      tarjeta.replaceChildren(icono('pdf'), h('span.archivo-texto', {}, h('span.archivo-nombre', { id: 'nombre-office' }, f.name), h('span.suave.pequeno', {}, `${TIPOS[ext]} · ${fmtMB(f.size)}`)),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: () => entrada.click() } }, 'Cambiar'));
      elegir.hidden = true; contArchivo.hidden = false; bConvertir.hidden = false;
      const mem = clasificarEntrada(f.size, MODELOS.office);
      if (mem.nivel === 'aviso') avisos.append(h('div.banda', {}, h('p', {}, `Documento grande para este teléfono (unos ${mem.picoMB} MB de memoria). Cierra otras apps antes de convertir.`)));
      if (mem.nivel === 'bloqueo') {
        bConvertir.hidden = true;
        const bForzar = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
          if (await confirmar('¿Intentar de todos modos?', 'Es probable que el navegador cierre la pestaña por falta de memoria. Tu archivo no se modifica.', { aceptar: 'Intentar' })) { st.forzar = true; bloqueo.remove(); bConvertir.hidden = false; }
        } } }, 'Intentar de todos modos');
        const bloqueo = h('div.estado-error', { id: 'bloqueo-office' }, h('p', {}, `Este documento (${fmtMB(f.size)}) es demasiado grande para la memoria de este dispositivo (límite estimado: ${mem.avisoHastaMB} MB). Opciones: convertirlo en un computador, o quitarle imágenes grandes antes.`), bForzar);
        avisos.append(bloqueo);
      }
      avisar('');
      bConvertir.focus();
    }

    async function ejecutar() {
      if (!st.archivo || ctrl) return;
      ctrl = new AbortController();
      bConvertir.hidden = true; resultado.hidden = true; previa.hidden = true; detalles.hidden = true; progreso.hidden = false; avisar('');
      const ext = extension(st.nombre);
      const fin = marcarTrabajo(st.archivo.size, 'office');
      try {
        const conEmoji = (await emojiGuardada()) || navigator.onLine !== false;
        const r = await convertir(st.archivo, st.nombre, { signal: ctrl.signal, conEmoji, alAvanzar: ({ fase }) => { txtProg.textContent = FASES[fase] || ''; } });
        // Guarda de salida: el PDF tiene que abrir y tener páginas. Las fuentes se pintan como trazos
        // (disableFontFace): así el navegador no instala las del PDF y Firefox no avisa de nada.
        const task = await abrirPdfjs(r.pdf.slice(), { disableFontFace: true });
        const doc = await task.promise;
        const paginas = doc.numPages;
        if (!paginas) { await task.destroy(); throw new Error('El PDF salió vacío.'); }
        const blob = new Blob([r.pdf], { type: 'application/pdf' });
        const cifra = r.tipo === 'pptx' ? `${paginas} ${paginas === 1 ? 'diapositiva' : 'diapositivas'}` : r.tipo === 'xlsx' ? `${r.cifras.hojas} ${r.cifras.hojas === 1 ? 'hoja' : 'hojas'} · ${paginas} ${paginas === 1 ? 'página' : 'páginas'}` : `${paginas} ${paginas === 1 ? 'página' : 'páginas'}`;
        ventanaResultado(resultado, { id: 'office', blob, nombre: nombrePdf(st.nombre), origen: 'office', avisar, cifra, titulo: 'PDF listo',
          nota: `Convertido en este teléfono en ${(r.ms / 1000).toFixed(1).replace('.', ',')} s. Revisa la vista previa: se parece a ${TIPOS[r.tipo]}, pero no es idéntico.` });
        pintarDiferencias(r);
        try { await pintarPrevia(doc, paginas); } finally { await task.destroy().catch(() => {}); }
        diag('office:convertir', { modulo: 'office', exito: true, formato: ext, entrada: st.archivo.size, salida: blob.size, paginas, duracionMs: r.ms, avisos: r.avisos.length });
      } catch (e) {
        if (e.name === 'AbortError') avisar('Conversión cancelada.');
        else {
          avisar('');
          avisos.append(h('div.estado-error', { id: 'error-office' }, h('p', {}, `No se pudo convertir: ${e.message}`),
            h('p.suave.pequeno', {}, 'Si el documento abre bien en Office, prueba guardarlo de nuevo (Archivo → Guardar como, mismo formato) y vuelve a intentarlo. Otra opción: «Guardar como PDF» desde Word o Google Docs.')));
          diag('office:convertir', { modulo: 'office', exito: false, formato: ext, codigo: codigoDeError(e) });
        }
        bConvertir.hidden = false;
      } finally { fin(); progreso.hidden = true; ctrl = null; }
    }

    function pintarDiferencias(r) {
      const lista = [...r.sustituciones.map((s) => `Fuente: ${s}.`), ...r.avisos];
      detalles.querySelector('ul').replaceChildren(...(lista.length ? lista : ['No se detectaron diferencias conocidas; revisa la vista previa de todos modos.']).map((t) => h('li', {}, t)));
      detalles.hidden = false; detalles.open = lista.length > 0 && lista.length <= 4;
    }

    async function pintarPrevia(doc, paginas) {
      const n = Math.min(paginas, 3);
      const lienzos = Array.from({ length: n }, (_, i) => h('canvas.pagina-office', { 'aria-label': `Página ${i + 1}`, role: 'img' }));
      previa.replaceChildren(h('h2.titulo-seccion', {}, 'Vista previa'), h('div.tira-office', {}, ...lienzos),
        paginas > n ? h('p.suave.pequeno', {}, `Se muestran las primeras ${n} de ${paginas} páginas.`) : '');
      previa.hidden = false;
      const lado = Math.min(260, Math.max(140, Math.floor((zona.clientWidth || 360) / Math.min(n, 2)) - 16));
      const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      for (let i = 0; i < n; i++) {
        try {
          const pg = await doc.getPage(i + 1); const v1 = pg.getViewport({ scale: 1 });
          const vp = pg.getViewport({ scale: (lado * dpr) / Math.max(v1.width, v1.height) });
          lienzos[i].width = Math.ceil(vp.width); lienzos[i].height = Math.ceil(vp.height);
          lienzos[i].style.width = `${Math.round(vp.width / dpr)}px`;
          await pg.render({ canvas: lienzos[i], viewport: vp }).promise; pg.cleanup();
        } catch { /* sin miniatura: el PDF ya se comprobó */ }
      }
    }

    const cierre = cierreAnterior();
    zona.append(
      h('h1.par', {}, 'Office a PDF. ', h('span.suave', {}, 'El archivo no sale de este teléfono.')),
      h('div.banda', { id: 'aviso-fidelidad' }, h('p', {}, 'Se parece al original, pero no es idéntico: se usan fuentes libres equivalentes (Times, Arial y Calibri miden igual; Garamond y otras cambian un poco) y algunas cosas no se dibujan (gráficos, SmartArt, ecuaciones de Word). Al terminar te digo qué cambió.')),
      cierre?.modulo === 'office' ? h('div.banda', {}, h('p', {}, `La última vez, convertir un documento de ${cierre.mb} MB cerró la pestaña. Desde ahora el límite de este dispositivo es menor.`)) : '',
      elegir, contArchivo, avisos, bConvertir, progreso, resultado, detalles, previa, entrada,
      h('div.estado-fijo', {}, estado),
    );
  },
};
