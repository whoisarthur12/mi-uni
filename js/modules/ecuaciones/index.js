// Editor de ecuaciones (INSTRUCTIONS 6.4, CONTEXT §9.15, ADR-021): LaTeX con plantillas y teclado de símbolos táctil,
// vista previa con MathJax (SVG en un worker), exportar/copiar LaTeX, MathML, SVG y PNG transparente; favoritos e historial.
import { h } from '../../core/dom.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { confirmar, pedirTexto } from '../../core/dialogo.js';
import { leer, escribir } from '../../core/db.js';
import { ventanaResultado } from '../../core/resultado.js';
import { svgAPng, copiarPng } from '../../core/svg-png.js';
import { crearClienteEcuaciones } from '../../engines/ecuaciones/cliente.js';
import { GRUPOS, insertar, siguienteCasilla, casillasVacias } from '../../engines/ecuaciones/plantillas.js';

const CLAVE = 'ecuaciones';
const MAX_HISTORIAL = 20, MAX_FAVORITOS = 60;
const TAMANOS = { 24: 'Pequeño', 36: 'Mediano', 48: 'Grande', 72: 'Muy grande' };
const COLORES = { '#000000': 'Negro', '#1f3a93': 'Azul oscuro', '#ffffff': 'Blanco' };
const EJEMPLO = String.raw`\int_{0}^{1} \frac{x^{2}}{\sqrt{1 + x^{3}}} \, dx = \frac{2}{3}\left(\sqrt{2} - 1\right)`;
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `e${Date.now()}${Math.random().toString(36).slice(2)}`);

export default {
  async montar(zona) {
    const g = (await leer('ajustes', CLAVE).catch(() => null)) || {};
    const st = {
      latex: typeof g.latex === 'string' ? g.latex : EJEMPLO, grupo: GRUPOS.some((x) => x.id === g.grupo) ? g.grupo : 'basico',
      display: g.display !== false, tam: TAMANOS[g.tam] ? Number(g.tam) : 48, color: COLORES[g.color] ? g.color : '#000000', fondo: g.fondo === 'blanco' ? 'blanco' : 'transparente',
      favoritos: Array.isArray(g.favoritos) ? g.favoritos.slice(0, MAX_FAVORITOS) : [], historial: Array.isArray(g.historial) ? g.historial.slice(0, MAX_HISTORIAL) : [],
    };
    const motor = crearClienteEcuaciones();
    const estado = h('p.suave', { role: 'status' }); const avisar = (t) => { estado.textContent = t; };
    let tGuardar = 0, pendiente = 0;
    const guardarYa = () => { clearTimeout(tGuardar); if (!pendiente) return; pendiente = 0; escribir('ajustes', CLAVE, st).catch((e) => avisar(`No se pudo guardar: ${e.message}`)); };
    const guardarAhora = () => { pendiente ||= Date.now(); guardarYa(); };
    const recordar = () => { clearTimeout(tGuardar); pendiente ||= Date.now(); tGuardar = setTimeout(guardarYa, Math.max(0, Math.min(300, pendiente + 1000 - Date.now()))); };
    addEventListener('pagehide', guardarYa);

    // ---------- Vista previa ----------
    const img = h('img.previa-ecuacion', { id: 'previa-ecuacion', alt: '' });
    const marco = h('div.marco-ecuacion', { id: 'marco-ecuacion' }, img);
    const error = h('p.error-ecuacion', { id: 'error-ecuacion', 'aria-live': 'polite', hidden: true });
    const cifras = h('p.suave.pequeno', { id: 'cifras-ecuacion' });
    let ultimo = null, urlPrevia = null, turno = 0, tVista = 0;
    const opcionesRender = () => ({ display: st.display, tam: st.tam, color: st.color, fondo: st.fondo === 'blanco' ? '#ffffff' : null });
    async function dibujar() {
      const mio = ++turno; const latex = area.value;
      try {
        const r = await motor.renderizar(latex, opcionesRender()); if (mio !== turno) return;
        ultimo = r.vacio || r.error ? null : { ...r, latex };
        error.hidden = !r.error; error.textContent = r.error || '';
        marco.classList.toggle('con-error', !!r.error); marco.classList.toggle('oscuro', st.color === '#ffffff' && st.fondo !== 'blanco'); acciones.hidden = !ultimo;
        const quedan = casillasVacias(latex);
        bCasilla.hidden = !quedan;
        if (r.vacio) { cifras.textContent = 'Escribe una fórmula o elige una plantilla.'; img.hidden = true; return; }
        if (r.error) { cifras.textContent = 'Se muestra la última versión correcta.'; return; }
        if (urlPrevia) URL.revokeObjectURL(urlPrevia); urlPrevia = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }));
        img.hidden = false; img.src = urlPrevia; img.alt = `Fórmula: ${latex}`;
        // En pantalla, a lo sumo el ancho disponible; la letra no pasa de 48 px para que quepa en un celular.
        const k = Math.min(1, 48 / st.tam); img.style.width = `${Math.round(r.ancho * k)}px`;
        cifras.textContent = `${r.ancho} × ${r.alto} px${quedan ? ` · quedan ${quedan} ${quedan === 1 ? 'casilla' : 'casillas'} por llenar (⬚)` : ''}`;
      } catch (e) { if (mio === turno && e.name !== 'AbortError') { error.hidden = false; error.textContent = `No se pudo dibujar: ${e.message}`; } }
    }

    // ---------- Texto LaTeX ----------
    const area = h('textarea', { id: 'latex-ecuacion', rows: 3, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', 'aria-label': 'Fórmula en LaTeX', 'aria-describedby': 'error-ecuacion cifras-ecuacion',
      on: { input: () => { st.latex = area.value; recordar(); clearTimeout(tVista); tVista = setTimeout(dibujar, 120); },
        keydown: (e) => { if (e.key === 'Tab' && !e.shiftKey && casillasVacias(area.value)) { e.preventDefault(); irACasilla(); } } } });
    area.value = st.latex;
    const irACasilla = () => { const s = siguienteCasilla(area.value, area.selectionEnd); if (s) { area.focus(); area.setSelectionRange(s[0], s[1]); } };
    const bCasilla = h('button.pildora.pildora-sec', { type: 'button', id: 'b-casilla', hidden: true, on: { pointerdown: (e) => e.preventDefault(), click: irACasilla } }, 'Siguiente casilla ⬚');
    const bBorrar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-borrar-ecuacion', on: { click: () => { area.value = st.latex = ''; recordar(); dibujar(); area.focus(); } } }, 'Borrar');

    // ---------- Plantillas y teclado de símbolos ----------
    const pestanas = h('div.segmentos.auto.pestanas-ecuacion', { role: 'tablist', 'aria-label': 'Grupos de plantillas' });
    const teclas = h('div.teclado-ecuacion', { id: 'teclado-ecuacion', role: 'tabpanel' });
    const tinta = () => getComputedStyle(document.body).color.replace(/^rgb\((\d+), (\d+), (\d+)\)$/, (_, r, g2, b) => `#${[r, g2, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`);
    async function pintarTeclas() {
      pestanas.replaceChildren(...GRUPOS.map((gr) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(gr.id === st.grupo), 'data-grupo': gr.id, on: { click: () => { st.grupo = gr.id; guardarAhora(); pintarTeclas(); } } }, gr.nombre)));
      const grupo = GRUPOS.find((x) => x.id === st.grupo); const color = /^#[0-9a-f]{6}$/.test(tinta()) ? tinta() : '#000000';
      const botones = grupo.items.map(([etiqueta, ins, nombre]) => {
        const im = h('img', { alt: '' });
        const b = h('button.tecla-ecuacion', { type: 'button', 'aria-label': nombre, title: nombre, 'data-latex': ins, on: { pointerdown: (e) => e.preventDefault(), click: () => {
          const r = insertar(area.value, area.selectionStart, area.selectionEnd, ins);
          area.value = st.latex = r.texto; area.focus(); area.setSelectionRange(r.seleccion[0], r.seleccion[1]); recordar(); dibujar();
        } } }, im);
        motor.renderizar(etiqueta, { display: false, tam: 20, color, margen: 0.1 }).then((r) => { if (r.svg) { im.src = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })); im.style.width = `${Math.min(r.ancho, 150)}px`; im.addEventListener('load', () => URL.revokeObjectURL(im.src), { once: true }); } else b.append(nombre); }).catch(() => b.append(nombre));
        return b;
      });
      teclas.replaceChildren(...botones);
    }

    // ---------- Opciones ----------
    const seg = (clave, etiqueta, valores, alCambiar) => h('div.campo', {}, h('span', { id: `et-${clave}` }, etiqueta),
      h('div.segmentos.auto', { role: 'radiogroup', 'aria-labelledby': `et-${clave}` }, ...valores.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(String(st[clave]) === String(v)), 'data-op': clave, 'data-valor': String(v), on: { click: () => {
        st[clave] = typeof st[clave] === 'number' ? Number(v) : typeof st[clave] === 'boolean' ? v === 'true' : v; guardarAhora();
        for (const b of zona.querySelectorAll(`[data-op="${clave}"]`)) b.setAttribute('aria-checked', String(b.dataset.valor === String(v))); alCambiar?.();
      } } }, t))));
    const opciones = h('details.plegable', {}, h('summary', {}, 'Tamaño, color y fondo'), h('div.pila', {},
      seg('display', 'Estilo', [['true', 'En bloque (centrada)'], ['false', 'En línea (más compacta)']], dibujar),
      seg('tam', 'Tamaño de la imagen', Object.entries(TAMANOS), dibujar),
      seg('color', 'Color', Object.entries(COLORES), dibujar),
      seg('fondo', 'Fondo', [['transparente', 'Transparente'], ['blanco', 'Blanco']], dibujar)));

    // ---------- Exportar y copiar ----------
    const resultado = h('div', { id: 'resultado-ecuacion', hidden: true });
    const alHistorial = () => { if (!ultimo) return; st.historial = [ultimo.latex, ...st.historial.filter((x) => x !== ultimo.latex)].slice(0, MAX_HISTORIAL); guardarAhora(); pintarListas(); };
    const avisoCasillas = () => (casillasVacias(ultimo?.latex) ? ' Ojo: quedan casillas ⬚ sin llenar.' : '');
    const copiarTexto = async (texto, que) => {
      try { await navigator.clipboard.writeText(texto); avisar(`${que} copiado.${avisoCasillas()}`); alHistorial(); }
      catch { avisar(`El navegador no dejó copiar. Selecciona el texto de la fórmula y cópialo a mano.`); }
    };
    const exportar = async (formato) => {
      if (!ultimo) return; const t0 = performance.now();
      try {
        let blob, nombre, tipo, cifra, nota;
        if (formato === 'png') { blob = await svgAPng(ultimo.svg, ultimo.ancho, ultimo.alto, 2); nombre = 'Ecuación.png'; tipo = 'image/png'; cifra = `${ultimo.ancho * 2} × ${ultimo.alto * 2} px`; nota = `A 2× de resolución${st.fondo === 'transparente' ? ', con fondo transparente' : ''}. En Word: Insertar → Imagen.`; }
        else { blob = new Blob([ultimo.svg], { type: 'image/svg+xml' }); nombre = 'Ecuación.svg'; tipo = 'image/svg+xml'; nota = 'Vectorial: se amplía sin perder nitidez (Word 365, Google Docs y presentaciones lo aceptan).'; }
        ventanaResultado(resultado, { id: `ecuacion-${formato}`, blob, nombre, tipo, tipoRecurso: 'grafico', origen: 'ecuaciones', avisar, titulo: formato === 'png' ? 'Imagen lista' : 'SVG listo', cifra, nota: nota + avisoCasillas() });
        alHistorial();
        diag('ecuaciones:exportar', { modulo: 'ecuaciones', exito: true, formato, bytes: blob.size, duracionMs: performance.now() - t0 });
      } catch (e) { avisar(`No se pudo exportar: ${e.message}`); diag('ecuaciones:exportar', { modulo: 'ecuaciones', exito: false, formato, codigo: codigoDeError(e) }); }
    };
    const acciones = h('div.grupo', { hidden: true },
      h('div.acciones-fila', {},
        h('button.pildora.pildora-prim', { type: 'button', id: 'b-copiar-png-ecuacion', on: { click: () => {
          if (!ultimo) return; copiarPng(svgAPng(ultimo.svg, ultimo.ancho, ultimo.alto, 2)).then(() => { avisar(`Imagen copiada: pégala en Word, Docs o una presentación.${avisoCasillas()}`); alHistorial(); })
            .catch((e) => avisar(e.code === 'SIN_PORTAPAPELES' ? 'Este navegador no permite copiar imágenes: usa «Imagen PNG».' : 'No se pudo copiar (el navegador lo bloqueó). Usa «Imagen PNG».'));
        } } }, 'Copiar imagen'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-copiar-latex', on: { click: () => ultimo && copiarTexto(ultimo.latex, 'LaTeX') } }, 'Copiar LaTeX'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-copiar-mathml', on: { click: () => ultimo && copiarTexto(ultimo.mathml, 'MathML') } }, 'Copiar MathML')),
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-png-ecuacion', on: { click: () => exportar('png') } }, 'Imagen PNG'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-svg-ecuacion', on: { click: () => exportar('svg') } }, 'SVG'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-favorito', on: { click: async () => {
          if (!ultimo) return;
          const nombre = await pedirTexto('Guardar en favoritos', { etiqueta: 'Nombre', valor: '', max: 60, mensajeVacio: 'Ponle un nombre para encontrarla.' }, { aceptar: 'Guardar' });
          if (!nombre) return;
          st.favoritos = [{ id: nuevoId(), nombre: nombre.trim(), latex: ultimo.latex }, ...st.favoritos].slice(0, MAX_FAVORITOS); guardarAhora(); pintarListas(); avisar(`«${nombre.trim()}» está en tus favoritos.`);
        } } }, '★ Favorito')),
      h('p.suave.pequeno', {}, 'Para Word: «Copiar imagen» y pegar es lo seguro. «Copiar MathML» y pegar suele volverse una ecuación editable en Word para Windows; si aparece como texto, usa la imagen.'));

    // ---------- Favoritos e historial ----------
    const favoritos = h('ul.lista-ecuaciones', { id: 'favoritos-ecuacion' });
    const historial = h('ul.lista-ecuaciones', { id: 'historial-ecuacion' });
    const usar = (latex) => { area.value = st.latex = latex; guardarAhora(); dibujar(); area.focus(); avisar('Fórmula cargada en el editor.'); };
    function pintarListas() {
      favoritos.replaceChildren(...(st.favoritos.length ? st.favoritos.map((f) => h('li', {},
        h('button.enlace.enlace-boton', { type: 'button', 'data-favorito': f.id, title: f.latex, on: { click: () => usar(f.latex) } }, f.nombre),
        h('code.pequeno', {}, f.latex.length > 48 ? `${f.latex.slice(0, 47)}…` : f.latex),
        h('button.pildora.pildora-peligro.icono-solo', { type: 'button', 'aria-label': `Quitar «${f.nombre}» de favoritos`, on: { click: async () => {
          if (!(await confirmar(`¿Quitar «${f.nombre}»?`, 'Se borra de tus favoritos en este navegador.', { aceptar: 'Quitar', peligro: true }))) return;
          st.favoritos = st.favoritos.filter((x) => x.id !== f.id); guardarAhora(); pintarListas();
        } } }, '✕'))) : [h('li.suave', {}, 'Guarda aquí las fórmulas que más usas (botón «★ Favorito»).')]));
      historial.replaceChildren(...(st.historial.length ? st.historial.map((l) => h('li', {},
        h('button.enlace.enlace-boton.codigo', { type: 'button', title: l, on: { click: () => usar(l) } }, l.length > 60 ? `${l.slice(0, 59)}…` : l))) : [h('li.suave', {}, 'Aquí aparecen las fórmulas que copias o descargas.')]));
    }

    zona.append(
      h('h1.par', {}, 'Ecuaciones. ', h('span.suave', {}, 'Fórmulas para tus trabajos.')),
      marco, error, cifras,
      area, h('div.acciones-fila', {}, bCasilla, bBorrar),
      h('h2.titulo-seccion', {}, 'Plantillas y símbolos'), pestanas, teclas,
      opciones, acciones, resultado,
      h('h2.titulo-seccion', {}, 'Favoritos'), h('div.grupo', {}, favoritos),
      h('h2.titulo-seccion', {}, 'Historial'), h('div.grupo', {}, historial),
      h('p.suave.pequeno', {}, 'Escribe en LaTeX, el idioma de las fórmulas: \\frac{a}{b} es una fracción, x^2 una potencia, \\sqrt{x} una raíz. Las plantillas lo escriben por ti; «⬚» marca lo que falta llenar (Tab o «Siguiente casilla» salta a la próxima).'),
      h('div.estado-fijo', {}, estado));
    pintarTeclas(); pintarListas(); dibujar();
    this.desmontar = () => { guardarYa(); removeEventListener('pagehide', guardarYa); clearTimeout(tVista); motor.cerrar(); if (urlPrevia) URL.revokeObjectURL(urlPrevia); };
  },
  desmontar() {},
};
