// Presentaciones desde Markdown (INSTRUCTIONS 6.3, CONTEXT §9.14, ADR-022): escribes, ves la diapositiva al instante,
// presentas con notas y cronómetro, y exportas un PDF vectorial del tamaño exacto o un HTML autónomo.
import { h } from '../../core/dom.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { confirmar } from '../../core/dialogo.js';
import { leer, escribir } from '../../core/db.js';
import { ajustes } from '../../core/ajustes.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { svgAPng } from '../../core/svg-png.js';
import { leerPresentacion, recursosDe } from '../../engines/presentaciones/markdown.js';
import { maquetarPresentacion, svgDiapositiva, TEMAS, ASPECTOS } from '../../engines/presentaciones/maquetar.js';
import { crearClienteEcuaciones } from '../../engines/ecuaciones/cliente.js';

const CLAVE = 'presentaciones', CLAVE_IMG = 'presentaciones-imagenes';
const MAX_LADO = 1600, MAX_IMAGENES = 40;
const EJEMPLO = `# La fotosíntesis
## Biología celular

---

# ¿Qué es?

La **fotosíntesis** convierte la *luz del sol* en energía química que la planta guarda como \`glucosa\`.

- Ocurre en los **cloroplastos**
- Necesita luz, agua y dióxido de carbono
  - La clorofila absorbe la luz roja y la azul
- Libera oxígeno

Notas:
Empezar con la pregunta: ¿de dónde sale el oxígeno que respiramos?

---

# La ecuación

$$6\\,CO_2 + 6\\,H_2O \\xrightarrow{\\text{luz}} C_6H_{12}O_6 + 6\\,O_2$$

> Sin fotosíntesis no habría oxígeno en la atmósfera.

---

# Un modelo sencillo

\`\`\`python
def tasa(luz, co2):
    # Michaelis-Menten simplificado
    return 12.5 * luz / (luz + 300) * co2
\`\`\`

---

# Conclusiones

1. La luz es la fuente de energía
2. El oxígeno es un subproducto
3. Sin plantas no hay cadena alimentaria
`;
const fechaHoy = () => new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Santo_Domingo' }).format(new Date());
const nuevoId = (imgs) => { let n = 1; while (imgs[`img-${n}`]) n++; return `img-${n}`; };

/** Reduce una imagen a lo sumo MAX_LADO px (JPEG 0,85; PNG si es pequeña o tiene transparencia) → { url, w, h }. */
async function prepararImagen(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height)); const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close?.();
  const png = /png|gif|webp/.test(file.type) && file.size < 600_000;
  const url = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85);
  return { url, w, h, nombre: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imagen' };
}
const bytesDe = (url) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));

export default {
  async montar(zona) {
    const g = (await leer('ajustes', CLAVE).catch(() => null)) || {};
    const st = { md: typeof g.md === 'string' ? g.md : EJEMPLO, tema: TEMAS[g.tema] ? g.tema : 'claro', aspecto: ASPECTOS[g.aspecto] ? g.aspecto : '16:9', numeros: g.numeros !== false, portada: !!g.portada, materia: g.materia || '', actual: 0 };
    let imagenes = (await leer('ajustes', CLAVE_IMG).catch(() => null)) || {};
    // Las imágenes que ya no se usan en el texto se borran al abrir (no mientras se escribe: cortar y pegar no las pierde).
    imagenes = Object.fromEntries(Object.entries(imagenes).filter(([id]) => st.md.includes(`(${id})`)));
    const motor = crearClienteEcuaciones();
    const estado = h('p.suave', { role: 'status' }); const avisar = (t) => { estado.textContent = t; };
    let tGuardar = 0, pendiente = 0;
    const datos = () => ({ md: st.md, tema: st.tema, aspecto: st.aspecto, numeros: st.numeros, portada: st.portada, materia: st.materia });
    const guardarYa = () => { clearTimeout(tGuardar); if (!pendiente) return; pendiente = 0; escribir('ajustes', CLAVE, datos()).catch((e) => avisar(`No se pudo guardar: ${e.message}`)); };
    const guardarAhora = () => { pendiente ||= Date.now(); guardarYa(); };
    const recordar = () => { clearTimeout(tGuardar); pendiente ||= Date.now(); tGuardar = setTimeout(guardarYa, Math.max(0, Math.min(300, pendiente + 1000 - Date.now()))); };
    const guardarImagenes = () => escribir('ajustes', CLAVE_IMG, imagenes).catch((e) => avisar(`No se pudo guardar la imagen: ${e.message}`));
    addEventListener('pagehide', guardarYa);

    // ---------- Texto ----------
    const area = h('textarea', { id: 'md-pres', rows: 14, spellcheck: true, lang: 'es', autocapitalize: 'sentences', 'aria-label': 'Texto de la presentación (Markdown)', 'aria-describedby': 'ayuda-pres avisos-pres',
      on: { input: () => { st.md = area.value; recordar(); programar(); }, click: () => seguirCursor(), keyup: (e) => { if (/Arrow|Page|Home|End/.test(e.key)) seguirCursor(); } } });
    area.value = st.md;
    const insertarTexto = (t, { bloque = true } = {}) => {
      const a = area.selectionStart, b = area.selectionEnd; const antes = area.value.slice(0, a);
      const pre = bloque && antes && !antes.endsWith('\n\n') ? (antes.endsWith('\n') ? '\n' : '\n\n') : '';
      area.setRangeText(pre + t + (bloque ? '\n' : ''), a, b, 'end'); area.focus(); st.md = area.value; recordar(); programar();
    };
    const ponerImagenes = async (files) => {
      for (const f of files) {
        if (Object.keys(imagenes).length >= MAX_IMAGENES) { avisar(`Como mucho ${MAX_IMAGENES} imágenes por presentación.`); break; }
        try { const im = await prepararImagen(f); const id = nuevoId(imagenes); imagenes[id] = im; await guardarImagenes(); insertarTexto(`![${im.nombre}](${id})`); avisar(`Imagen «${im.nombre}» añadida (${im.w} × ${im.h} px).`); }
        catch { avisar(`No pude abrir «${f.name}» como imagen.`); }
      }
    };
    const barra = h('div.acciones-fila.barra-pres', {},
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-nueva-diapo', on: { click: () => insertarTexto('---\n\n# Título') } }, '+ Diapositiva'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-imagen-pres', on: { click: async () => ponerImagenes(await elegirArchivos({ accept: 'image/*', multiple: true })) } }, 'Imagen'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-formula-pres', on: { click: () => insertarTexto('$$\\frac{a}{b}$$') } }, 'Fórmula'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-codigo-pres', on: { click: () => insertarTexto('```python\nprint("Hola")\n```') } }, 'Código'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-notas-pres', on: { click: () => insertarTexto('Notas:\n') } }, 'Notas'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-ejemplo-pres', on: { click: async () => {
        if (area.value.trim() && area.value !== EJEMPLO && !(await confirmar('¿Cambiar por el ejemplo?', 'Se reemplaza lo que escribiste.', { aceptar: 'Reemplazar' }))) return;
        area.value = st.md = EJEMPLO; guardarAhora(); programar();
      } } }, 'Ejemplo'));
    zonaSoltar(area, { accept: 'image/*', multiple: true, alSoltar: ponerImagenes, alRechazar: () => avisar('Solo se pueden soltar imágenes.') });

    // ---------- Vista previa ----------
    const avisos = h('ul.avisos-datos', { id: 'avisos-pres', 'aria-live': 'polite' });
    const img = h('img.previa-pres', { id: 'previa-pres', alt: '' });
    const contador = h('span.suave', { id: 'contador-pres' });
    const bAnt = h('button.pildora.pildora-sec.icono-solo', { type: 'button', 'aria-label': 'Diapositiva anterior', on: { click: () => mostrar(st.actual - 1) } }, '‹');
    const bSig = h('button.pildora.pildora-sec.icono-solo', { type: 'button', 'aria-label': 'Diapositiva siguiente', on: { click: () => mostrar(st.actual + 1) } }, '›');
    const tira = h('div.tira-pres', { id: 'tira-pres', role: 'list', 'aria-label': 'Todas las diapositivas' });
    let ds = [], svgs = [], urls = [], fmls = {}, turno = 0, tVista = 0, pres = null;
    const programar = () => { clearTimeout(tVista); tVista = setTimeout(dibujar, 250); };
    const tinta = () => TEMAS[st.tema].tinta;
    const perfil = () => ajustes()?.perfil || {};
    const portadaOp = () => {
      if (!st.portada) return null; const t = pres?.diapositivas[0]?.bloques[0];
      return { titulo: t?.t === 'titulo' ? t.runs.map((r) => r.texto).join('') : 'Presentación', subtitulo: st.materia, nombre: perfil().nombre || '', fecha: fechaHoy() };
    };
    async function dibujar() {
      const mio = ++turno; const t0 = performance.now();
      pres = leerPresentacion(area.value); const rec = recursosDe(pres); const lista = [];
      for (const e of pres.errores) lista.push(e.linea ? `Línea ${e.linea}: ${e.texto}` : e.texto);
      // Fórmulas con MathJax (worker); las que tienen error se avisan y no se dibujan.
      const nuevas = {};
      await Promise.all(rec.formulas.map(async (tex) => {
        try { const r = await motor.renderizar(tex, { tam: 32, color: tinta(), margen: 0.1 }); if (r.error) lista.push(`Fórmula «${tex.slice(0, 40)}»: ${r.error}`); else nuevas[tex] = r; }
        catch (e) { lista.push(`No se pudo dibujar una fórmula: ${e.message}`); }
      }));
      if (mio !== turno) return;
      fmls = nuevas;
      const med = { formulas: fmls, imagenes: Object.fromEntries(Object.entries(imagenes).map(([k, v]) => [k, { w: v.w, h: v.h }])) };
      // La primera diapositiva sola que hace de portada se reemplaza si se pide la portada automática.
      const p2 = st.portada && pres.diapositivas.length ? { ...pres, diapositivas: pres.diapositivas.slice(esPortadaManual(pres) ? 1 : 0) } : pres;
      ds = maquetarPresentacion(p2, { tema: st.tema, aspecto: st.aspecto, numeros: st.numeros, portada: portadaOp(), medidas: med });
      for (const d of ds) lista.push(...d.avisos);
      avisos.replaceChildren(...lista.slice(0, 10).map((t) => h('li', {}, t)));
      const recSvg = { formulas: fmls, imagenes: Object.fromEntries(Object.entries(imagenes).map(([k, v]) => [k, { url: v.url }])) };
      svgs = ds.map((d, i) => svgDiapositiva(d, recSvg, { tema: st.tema, titulo: `Diapositiva ${i + 1}${d.tituloTexto ? `: ${d.tituloTexto}` : ''}`, id: `d${i}` }));
      for (const u of urls) URL.revokeObjectURL(u); urls = svgs.map((s) => URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })));
      tira.replaceChildren(...urls.map((u, i) => h('button.mini-pres', { type: 'button', role: 'listitem', 'aria-label': `Ir a la diapositiva ${i + 1}${ds[i].tituloTexto ? `: ${ds[i].tituloTexto}` : ''}`, 'data-diapo': String(i + 1), on: { click: () => { mostrar(i); irALinea(ds[i].linea); } } }, h('img', { src: u, alt: '' }), h('span', {}, String(i + 1)))));
      acciones.hidden = !ds.length;
      cifras.textContent = ds.length ? `${ds.length} ${ds.length === 1 ? 'diapositiva' : 'diapositivas'} · ${st.aspecto} · ${Math.round(performance.now() - t0)} ms` : 'Escribe la primera diapositiva (o pulsa «Ejemplo»).';
      mostrar(Math.min(st.actual, Math.max(0, ds.length - 1)));
      if (dlg.open) pintarPresentador();
    }
    const esPortadaManual = (p) => { const b = p.diapositivas[0]?.bloques || []; return b.length && b.every((x) => x.t === 'titulo' || x.t === 'parrafo') && b.length <= 3; };
    function mostrar(i) {
      if (!ds.length) { img.hidden = true; contador.textContent = ''; return; }
      st.actual = Math.max(0, Math.min(ds.length - 1, i)); img.hidden = false; img.src = urls[st.actual];
      img.alt = `Diapositiva ${st.actual + 1}${ds[st.actual].tituloTexto ? `: ${ds[st.actual].tituloTexto}` : ''}`;
      contador.textContent = `${st.actual + 1} / ${ds.length}`; bAnt.disabled = st.actual === 0; bSig.disabled = st.actual === ds.length - 1;
      for (const b of tira.children) b.setAttribute('aria-current', String(Number(b.dataset.diapo) === st.actual + 1));
    }
    // La vista previa sigue al cursor: la diapositiva en la que escribes.
    function seguirCursor() {
      const linea = area.value.slice(0, area.selectionStart).split('\n').length; let k = 0;
      ds.forEach((d, i) => { if (d.linea && d.linea <= linea) k = i; }); if (k !== st.actual) mostrar(k);
    }
    function irALinea(n) { if (!n) return; const pos = area.value.split('\n').slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0); area.setSelectionRange(pos, pos); }
    const cifras = h('p.suave.pequeno', { id: 'cifras-pres' });

    // ---------- Opciones ----------
    const seg = (clave, etiqueta, valores) => h('div.campo', {}, h('span', { id: `et-${clave}` }, etiqueta),
      h('div.segmentos.auto', { role: 'radiogroup', 'aria-labelledby': `et-${clave}` }, ...valores.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(st[clave] === v), 'data-op': clave, 'data-valor': v, on: { click: () => {
        st[clave] = v; guardarAhora(); for (const b of zona.querySelectorAll(`[data-op="${clave}"]`)) b.setAttribute('aria-checked', String(b.dataset.valor === v)); dibujar();
      } } }, t))));
    const check = (clave, id, texto) => h('label.opcion-check', {}, h('input', { type: 'checkbox', id, checked: st[clave], on: { change: (e) => { st[clave] = e.target.checked; guardarAhora(); campoMateria.hidden = !st.portada; dibujar(); } } }), h('span', {}, texto));
    const inputMateria = h('input', { type: 'text', id: 'materia-pres', value: st.materia, maxlength: 80, autocomplete: 'off', on: { input: (e) => { st.materia = e.target.value; recordar(); programar(); } } });
    const campoMateria = h('label.campo', { hidden: !st.portada }, h('span', {}, 'Materia o subtítulo de la portada'), inputMateria);
    const opciones = h('details.plegable', {}, h('summary', {}, 'Tema, formato y portada'), h('div.pila', {},
      seg('tema', 'Tema', Object.entries(TEMAS).map(([k, v]) => [k, v.nombre])),
      seg('aspecto', 'Formato', [['16:9', '16:9 (ancha)'], ['4:3', '4:3 (clásica)']]),
      check('numeros', 'numeros-pres', 'Número de diapositiva en el pie'),
      check('portada', 'portada-pres', 'Portada automática con mi nombre (del perfil) y la fecha de hoy'), campoMateria));

    // ---------- Exportar ----------
    const resultado = h('div', { id: 'resultado-pres', hidden: true });
    const tituloDeck = () => (ds[0]?.tituloTexto || 'Presentación').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Presentación';
    const exportar = async (formato) => {
      if (!ds.length) return; const t0 = performance.now(); avisar(formato === 'pdf' ? 'Preparando el PDF…' : 'Preparando el HTML…');
      try {
        let blob, nombre, tipo, nota;
        if (formato === 'pdf') {
          const { crearPresentacionPdf } = await import('../../engines/pdf/presentacion.js');
          const recF = {}; for (const [tex, r] of Object.entries(fmls)) recF[tex] = { png: new Uint8Array(await (await svgAPng(r.svg, r.ancho, r.alto, 3)).arrayBuffer()) };
          const recI = Object.fromEntries(Object.entries(imagenes).map(([k, v]) => [k, { bytes: bytesDe(v.url), tipo: v.url.slice(5, v.url.indexOf(';')) }]));
          const r = await crearPresentacionPdf(ds, { formulas: recF, imagenes: recI }, { tema: st.tema, titulo: tituloDeck(), autor: perfil().nombre || '' });
          blob = new Blob([r.bytes], { type: 'application/pdf' }); nombre = `${tituloDeck()}.pdf`; tipo = 'application/pdf';
          const [W, H] = ASPECTOS[st.aspecto];
          nota = `${ds.length} páginas de ${W} × ${H} pt (${st.aspecto}), con el texto vectorial: se ve igual en cualquier proyector o computadora.${r.avisos.length ? ` ${r.avisos.join(' ')}` : ''}`;
        } else {
          const { presentacionHtml } = await import('../../engines/presentaciones/html.js');
          blob = new Blob([presentacionHtml(svgs, { titulo: tituloDeck(), notas: ds.map((d) => d.notas), fondo: st.tema === 'oscuro' ? '#000' : '#111', aspecto: st.aspecto })], { type: 'text/html' });
          nombre = `${tituloDeck()}.html`; tipo = 'text/html';
          nota = 'Un solo archivo que funciona sin internet: ábrelo en cualquier navegador. Flechas o toques para avanzar, F para pantalla completa.';
        }
        ventanaResultado(resultado, { id: `pres-${formato}`, blob, nombre, tipo, origen: 'presentaciones', avisar, titulo: formato === 'pdf' ? 'PDF listo' : 'HTML listo', cifra: `${ds.length} diapositivas`, nota });
        diag('presentaciones:exportar', { modulo: 'presentaciones', exito: true, formato, diapositivas: ds.length, bytes: blob.size, duracionMs: performance.now() - t0 });
      } catch (e) { avisar(`No se pudo exportar: ${e.message}`); diag('presentaciones:exportar', { modulo: 'presentaciones', exito: false, formato, codigo: codigoDeError(e) }); }
    };
    const acciones = h('div.grupo', { hidden: true }, h('div.acciones-fila', {},
      h('button.pildora.pildora-prim', { type: 'button', id: 'b-presentar', on: { click: () => abrirPresentador(false) } }, 'Presentar'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-presentador', on: { click: () => abrirPresentador(true) } }, 'Modo presentador'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-pdf-pres', on: { click: () => exportar('pdf') } }, 'PDF'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-html-pres', on: { click: () => exportar('html') } }, 'HTML')));

    // ---------- Presentar / modo presentador ----------
    const dImg = h('img.pres-actual', { alt: '' }); const dSig = h('img.pres-siguiente', { alt: '' }); const dNotas = h('div.pres-notas', { id: 'notas-presentador' });
    const dReloj = h('span.pres-reloj', { id: 'reloj-presentador', 'aria-label': 'Tiempo transcurrido' }, '00:00'); const dCont = h('span.pres-contador', { 'aria-live': 'polite' });
    const lado = h('div.pres-lado', {}, h('p.pres-etiqueta', {}, 'Siguiente'), dSig, h('p.pres-etiqueta', {}, 'Notas'), dNotas);
    const dlg = h('dialog.presentador', { id: 'presentador', 'aria-label': 'Presentación' },
      h('div.pres-escena', {}, dImg, lado),
      h('div.pres-controles', {},
        h('button.pres-boton', { type: 'button', 'aria-label': 'Anterior', on: { click: () => pasar(-1) } }, '‹'), dCont,
        h('button.pres-boton', { type: 'button', 'aria-label': 'Siguiente', on: { click: () => pasar(1) } }, '›'), dReloj,
        h('button.pres-boton.pres-salir', { type: 'button', on: { click: () => dlg.close() } }, 'Salir')));
    let t0Reloj = 0, tReloj = 0, conNotas = false, enPantallaCompleta = false;
    // Escape sale primero de la pantalla completa (Firefox, Safari): al salir de ella, se cierra también la presentación.
    const alCambiarPantalla = () => { if (!document.fullscreenElement && enPantallaCompleta && dlg.open) { enPantallaCompleta = false; dlg.close(); } };
    document.addEventListener('fullscreenchange', alCambiarPantalla);
    const pasar = (d) => { mostrar(st.actual + d); pintarPresentador(); };
    function pintarPresentador() {
      dImg.src = urls[st.actual] || ''; dImg.alt = img.alt;
      const sig = urls[st.actual + 1]; dSig.hidden = !sig; if (sig) dSig.src = sig;
      dNotas.textContent = ds[st.actual]?.notas || 'Sin notas en esta diapositiva.'; dCont.textContent = `${st.actual + 1} / ${ds.length}`;
    }
    const teclas = (e) => {
      if (['ArrowRight', 'PageDown'].includes(e.key) || ([' ', 'Enter'].includes(e.key) && !e.target.closest?.('button'))) { e.preventDefault(); pasar(1); }
      else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); pasar(-1); }
      else if (e.key === 'Home') { mostrar(0); pintarPresentador(); } else if (e.key === 'End') { mostrar(ds.length - 1); pintarPresentador(); }
    };
    let x0 = null;
    dImg.addEventListener('click', (e) => pasar(e.offsetX > dImg.clientWidth / 3 ? 1 : -1));
    dlg.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    dlg.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) pasar(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });
    dlg.addEventListener('keydown', teclas);
    dlg.addEventListener('close', () => { clearInterval(tReloj); enPantallaCompleta = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    function abrirPresentador(notas) {
      if (!ds.length) return; conNotas = notas; dlg.classList.toggle('con-notas', conNotas); lado.hidden = !conNotas; dReloj.hidden = !conNotas;
      mostrar(0); pintarPresentador(); dlg.showModal(); enPantallaCompleta = false;
      document.documentElement.requestFullscreen?.().then(() => { enPantallaCompleta = true; }).catch(() => {});
      t0Reloj = Date.now(); clearInterval(tReloj); dReloj.textContent = '00:00';
      tReloj = setInterval(() => { const s = Math.floor((Date.now() - t0Reloj) / 1000); dReloj.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 1000);
      diag('presentaciones:presentar', { modulo: 'presentaciones', exito: true, notas, diapositivas: ds.length });
    }

    zona.append(
      h('h1.par', {}, 'Presentaciones. ', h('span.suave', {}, 'Diapositivas desde texto.')),
      h('p.suave.pequeno', { id: 'ayuda-pres' }, 'Escribe en Markdown: «---» separa diapositivas, «# » es el título, «- » una viñeta, **negrita**, *cursiva*, $$fórmula$$ y ```código```. «Notas:» empieza las notas del orador. Puedes soltar imágenes en el texto.'),
      barra, area, avisos,
      h('h2.titulo-seccion', {}, 'Vista previa'),
      h('div.marco-pres', {}, img), h('div.acciones-fila.nav-pres', {}, bAnt, contador, bSig), cifras, tira,
      opciones, acciones, resultado, dlg,
      h('div.estado-fijo', {}, estado));
    await guardarImagenes(); await dibujar();
    this.desmontar = () => { guardarYa(); removeEventListener('pagehide', guardarYa); clearTimeout(tVista); clearInterval(tReloj); document.removeEventListener('fullscreenchange', alCambiarPantalla); motor.cerrar(); for (const u of urls) URL.revokeObjectURL(u); if (dlg.open) dlg.close(); };
  },
  desmontar() {},
};
