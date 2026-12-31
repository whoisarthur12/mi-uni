// Diagramas desde texto (INSTRUCTIONS 6.2, CONTEXT §9.13, ADR-020): flujo, mapa mental y línea de tiempo con vista
// previa en vivo, ejemplos, temas claro/oscuro, exportación SVG/PNG/PDF y una biblioteca local de diagramas.
import { h } from '../../core/dom.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { confirmar, pedirTexto } from '../../core/dialogo.js';
import { leer, escribir } from '../../core/db.js';
import { ventanaResultado } from '../../core/resultado.js';
import { svgAPng, copiarPng } from '../../core/svg-png.js';
import { crearDiagrama, MODOS, EJEMPLOS } from '../../engines/diagramas/index.js';
import { aSvg, TEMAS } from '../../engines/diagramas/dibujo.js';

const CLAVE = 'diagramas';
const MAX_GUARDADOS = 100;
const TAMANOS = { pequena: ['Pequeña', 13], mediana: ['Mediana', 15], grande: ['Grande', 18] };
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `d${Date.now()}${Math.random().toString(36).slice(2)}`);

export default {
  async montar(zona) {
    const g = (await leer('ajustes', CLAVE).catch(() => null)) || {};
    let st = { modo: MODOS.some((m) => m.id === g.modo) ? g.modo : 'flujo', textos: { ...(g.textos || {}) }, tema: g.tema === 'oscuro' ? 'oscuro' : 'claro', tam: TAMANOS[g.tam] ? g.tam : 'mediana', papel: g.papel || 'ajustada', guardados: Array.isArray(g.guardados) ? g.guardados.slice(0, MAX_GUARDADOS) : [], abierto: g.abierto || null };
    for (const m of MODOS) if (typeof st.textos[m.id] !== 'string') st.textos[m.id] = EJEMPLOS[m.id][0].texto;
    const estado = h('p.suave', { role: 'status' }); const avisar = (t) => { estado.textContent = t; };
    // Guardado: 300 ms tras el último cambio, nunca más de 1 s tarde, y al salir.
    let tGuardar = 0, pendiente = 0;
    const guardarYa = () => { clearTimeout(tGuardar); if (!pendiente) return; pendiente = 0; escribir('ajustes', CLAVE, st).catch((e) => avisar(`No se pudo guardar: ${e.message}`)); };
    // Las elecciones (modo, tema, ejemplo…) se guardan en el acto; solo lo que se escribe espera.
    const guardarAhora = () => { pendiente ||= Date.now(); guardarYa(); };
    const recordar = () => { clearTimeout(tGuardar); pendiente ||= Date.now(); tGuardar = setTimeout(guardarYa, Math.max(0, Math.min(300, pendiente + 1000 - Date.now()))); };
    addEventListener('pagehide', guardarYa);

    // ---------- Modo, ayuda y ejemplos ----------
    const segModo = h('div.segmentos.auto', { role: 'radiogroup', 'aria-label': 'Tipo de diagrama' });
    const ayuda = h('p.suave.pequeno', { id: 'ayuda-diagrama' });
    const ejemplos = h('div.acciones-fila', { id: 'ejemplos-diagrama' });
    function pintarModo() {
      segModo.replaceChildren(...MODOS.map((m) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.id === st.modo), 'data-modo': m.id, on: { click: () => { st.modo = m.id; st.abierto = null; area.value = st.textos[m.id]; guardarAhora(); pintarModo(); dibujar(); } } }, m.nombre)));
      const m = MODOS.find((x) => x.id === st.modo); ayuda.textContent = m.ayuda;
      ejemplos.replaceChildren(h('span.suave.pequeno', {}, 'Ejemplos:'), ...EJEMPLOS[st.modo].map((e) => h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
        if (area.value.trim() && area.value !== e.texto && !EJEMPLOS[st.modo].some((x) => x.texto === area.value) && !(await confirmar('¿Cambiar por el ejemplo?', 'Se reemplaza el texto que escribiste (si lo quieres conservar, guárdalo antes en «Mis diagramas»).', { aceptar: 'Reemplazar' }))) return;
        area.value = st.textos[st.modo] = e.texto; st.abierto = null; guardarAhora(); dibujar();
      } } }, e.nombre)));
    }

    // ---------- Texto y vista previa en vivo ----------
    const area = h('textarea', { id: 'texto-diagrama', rows: 12, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Texto del diagrama', 'aria-describedby': 'ayuda-diagrama errores-diagrama', on: { input: () => { st.textos[st.modo] = area.value; recordar(); clearTimeout(tVista); tVista = setTimeout(dibujar, 150); } } });
    area.value = st.textos[st.modo]; let tVista = 0;
    const errores = h('ul.avisos-datos', { id: 'errores-diagrama', 'aria-live': 'polite' });
    const img = h('img.previa-grafico', { id: 'previa-diagrama', alt: '' });
    const marco = h('div.marco-grafico.marco-diagrama', {}, img);
    const cifras = h('p.suave.pequeno', { id: 'cifras-diagrama' });
    let ultimo = null, urlPrevia = null;
    const tituloDe = () => { const m = MODOS.find((x) => x.id === st.modo); const primera = (area.value.match(/^\s*#+\s*(.+)$/m) || area.value.match(/^\s*([^\n%]+)/) || [])[1]; return `${m.nombre}${primera && st.modo !== 'flujo' ? `: ${primera.trim().slice(0, 60)}` : ''}`; };
    function dibujar() {
      const t0 = performance.now();
      ultimo = crearDiagrama(st.modo, area.value, { tema: st.tema, tam: TAMANOS[st.tam][1] });
      errores.replaceChildren(...ultimo.errores.slice(0, 8).map((e) => h('li', {}, e.linea ? `Línea ${e.linea}: ${e.texto}` : e.texto)));
      const vacio = !ultimo.nodos;
      marco.hidden = acciones.hidden = vacio;
      if (vacio) { cifras.textContent = area.value.trim() ? 'Todavía no hay nada que dibujar.' : 'Escribe el diagrama (o elige un ejemplo).'; return; }
      const svg = aSvg(ultimo, { titulo: tituloDe() });
      if (urlPrevia) URL.revokeObjectURL(urlPrevia); urlPrevia = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      img.src = urlPrevia; img.alt = `${tituloDe()}, ${ultimo.nodos} ${st.modo === 'linea' ? 'hitos' : st.modo === 'mapa' ? 'ideas' : 'pasos'}.`;
      // Diagramas anchos: la vista previa no se encoge por debajo de la mitad (se desliza).
      img.style.minWidth = `${Math.min(Math.round(ultimo.W * 0.5), 900)}px`; img.style.maxWidth = `${Math.round(ultimo.W)}px`;
      cifras.textContent = `${ultimo.nodos} ${st.modo === 'linea' ? 'hitos' : st.modo === 'mapa' ? 'ideas' : 'pasos'} · ${Math.round(ultimo.W)} × ${Math.round(ultimo.H)} px · ${Math.round(performance.now() - t0)} ms`;
    }

    // ---------- Estilo ----------
    const seg = (clave, etiqueta, valores, alCambiar) => h('div.campo', {}, h('span', { id: `et-${clave}` }, etiqueta),
      h('div.segmentos.auto', { role: 'radiogroup', 'aria-labelledby': `et-${clave}` }, ...valores.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(st[clave] === v), 'data-op': clave, 'data-valor': v, on: { click: () => { st[clave] = v; guardarAhora(); for (const b of zona.querySelectorAll(`[data-op="${clave}"]`)) b.setAttribute('aria-checked', String(b.dataset.valor === v)); alCambiar?.(); } } }, t))));
    const estilo = h('div.grupo', {},
      seg('tema', 'Tema', Object.entries(TEMAS).map(([k, v]) => [k, v.nombre]), dibujar),
      seg('tam', 'Letra', Object.entries(TAMANOS).map(([k, [t]]) => [k, t]), dibujar));

    // ---------- Exportar ----------
    const resultado = h('div', { id: 'resultado-diagrama', hidden: true });
    const nombreBase = () => tituloDe().replace(/^[^:]+:\s*/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Diagrama';
    const svgActual = () => aSvg(ultimo, { titulo: tituloDe() });
    const exportar = async (formato) => {
      if (!ultimo?.nodos) return; const t0 = performance.now();
      try {
        let blob, nombre, tipo, cifra, nota;
        if (formato === 'png') { blob = await svgAPng(svgActual(), ultimo.W, ultimo.H, 2); nombre = `${nombreBase()}.png`; tipo = 'image/png'; cifra = `${Math.ceil(ultimo.W) * 2} × ${Math.ceil(ultimo.H) * 2} px`; nota = 'A 2× de resolución: nítido en un documento o una presentación.'; }
        else if (formato === 'svg') { blob = new Blob([svgActual()], { type: 'image/svg+xml' }); nombre = `${nombreBase()}.svg`; tipo = 'image/svg+xml'; nota = 'Vectorial y con el texto como texto: se amplía sin perder nitidez.'; }
        else {
          const { crearDiagramaPdf } = await import('../../engines/pdf/diagrama.js');
          blob = new Blob([await crearDiagramaPdf(ultimo, { titulo: tituloDe(), papel: st.papel })], { type: 'application/pdf' }); nombre = `${nombreBase()}.pdf`; tipo = 'application/pdf';
          nota = 'PDF vectorial. Algunos símbolos que la letra estándar del PDF no tiene se escriben con letras (≥ como >=, → como ->).';
        }
        ventanaResultado(resultado, { id: `diagrama-${formato}`, blob, nombre, tipo, tipoRecurso: 'diagrama', origen: 'diagramas', avisar, titulo: formato === 'pdf' ? 'PDF listo' : formato === 'svg' ? 'SVG listo' : 'Imagen lista', cifra, nota });
        diag('diagramas:exportar', { modulo: 'diagramas', exito: true, formato, modo: st.modo, nodos: ultimo.nodos, bytes: blob.size, duracionMs: performance.now() - t0 });
      } catch (e) { avisar(`No se pudo exportar: ${e.message}`); diag('diagramas:exportar', { modulo: 'diagramas', exito: false, formato, codigo: codigoDeError(e) }); }
    };
    const acciones = h('div.grupo.exportar-grafico', {},
      seg('papel', 'Página del PDF', [['ajustada', 'A la medida'], ['carta', 'Carta'], ['a4', 'A4']]),
      h('div.acciones-fila', {},
        h('button.pildora.pildora-prim', { type: 'button', id: 'b-png-diagrama', on: { click: () => exportar('png') } }, 'Imagen PNG'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-svg-diagrama', on: { click: () => exportar('svg') } }, 'SVG'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-pdf-diagrama', on: { click: () => exportar('pdf') } }, 'PDF'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-copiar-diagrama', on: { click: () => {
          if (!ultimo?.nodos) return;
          copiarPng(svgAPng(svgActual(), ultimo.W, ultimo.H, 2)).then(() => avisar('Copiado. Pégalo en Word, Docs o una presentación.'))
            .catch((e) => avisar(e.code === 'SIN_PORTAPAPELES' ? 'Este navegador no permite copiar imágenes: usa «Imagen PNG».' : 'No se pudo copiar (el navegador lo bloqueó). Usa «Imagen PNG».'));
        } } }, 'Copiar imagen')));

    // ---------- Mis diagramas (biblioteca local) ----------
    const lista = h('ul.lista-diagramas', { id: 'lista-diagramas' });
    const nombreModo = (id) => MODOS.find((m) => m.id === id)?.nombre || '';
    function pintarLista() {
      if (!st.guardados.length) { lista.replaceChildren(h('li.suave', {}, 'Todavía no guardaste ninguno.')); return; }
      lista.replaceChildren(...st.guardados.map((d) => h('li', {},
        h('button.enlace.enlace-boton', { type: 'button', 'data-diagrama': d.id, on: { click: () => { st.modo = d.modo; st.textos[d.modo] = d.texto; st.abierto = d.id; area.value = d.texto; guardarAhora(); pintarModo(); dibujar(); avisar(`Abierto «${d.nombre}».`); area.focus(); } } }, d.nombre),
        h('span.suave.pequeno', {}, ` · ${nombreModo(d.modo)} · ${new Date(d.fecha).toLocaleDateString('es-DO')}`),
        h('button.pildora.pildora-peligro.icono-solo', { type: 'button', 'aria-label': `Borrar «${d.nombre}»`, on: { click: async () => {
          if (!(await confirmar(`¿Borrar «${d.nombre}»?`, 'Se quita de «Mis diagramas» en este navegador.', { aceptar: 'Borrar', peligro: true }))) return;
          st.guardados = st.guardados.filter((x) => x.id !== d.id); if (st.abierto === d.id) st.abierto = null; guardarAhora(); pintarLista();
        } } }, '✕'))));
    }
    const bGuardar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-guardar-diagrama', on: { click: async () => {
      if (!area.value.trim()) { avisar('No hay nada que guardar.'); return; }
      const actual = st.guardados.find((x) => x.id === st.abierto);
      const nombre = await pedirTexto(actual ? 'Guardar los cambios' : 'Guardar en «Mis diagramas»', { etiqueta: 'Nombre', valor: actual?.nombre || nombreBase(), max: 80 }, { aceptar: 'Guardar' });
      if (!nombre) return;
      const d = { id: actual && actual.nombre === nombre.trim() ? actual.id : nuevoId(), nombre: nombre.trim(), modo: st.modo, texto: area.value, fecha: Date.now() };
      st.guardados = [d, ...st.guardados.filter((x) => x.id !== d.id)].slice(0, MAX_GUARDADOS); st.abierto = d.id; guardarAhora(); pintarLista();
      avisar(`Guardado «${d.nombre}» en «Mis diagramas».`);
    } } }, 'Guardar en «Mis diagramas»');

    zona.append(
      h('h1.par', {}, 'Diagramas. ', h('span.suave', {}, 'Esquemas a partir de texto.')),
      segModo, ayuda, ejemplos, area, errores,
      h('h2.titulo-seccion', {}, 'Vista previa'), marco, cifras, estilo, acciones, resultado,
      h('h2.titulo-seccion', {}, 'Mis diagramas'), h('div.grupo', {}, lista, h('div.acciones-fila', {}, bGuardar)),
      h('div.estado-fijo', {}, estado));
    pintarModo(); pintarLista(); dibujar();
    this.desmontar = () => { guardarYa(); removeEventListener('pagehide', guardarYa); clearTimeout(tVista); if (urlPrevia) URL.revokeObjectURL(urlPrevia); };
  },
  desmontar() {},
};
