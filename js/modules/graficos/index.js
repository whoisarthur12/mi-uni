// Gráficos desde datos pegados (INSTRUCTIONS 6.1, CONTEXT §9.12, ADR-019): pegar de Excel/Sheets, CSV o JSON →
// columnas y separador decimal (detectado y confirmado) → gráfico SVG con vista previa → PNG 2×/3×, SVG o copiar.
import { h } from '../../core/dom.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { leer, escribir } from '../../core/db.js';
import { elegirArchivos } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { leerTabla, columnas } from '../../engines/graficos/datos.js';
import { grafico, TIPOS, PALETAS, formato } from '../../engines/graficos/svg.js';

const CLAVE = 'graficos';
const MAX_GUARDADO = 300_000; // los datos pegados se recuerdan si no son enormes
const EJEMPLO = 'Mes\tIngresos\tGastos\nEnero\t12.450,50\t9.870,25\nFebrero\t13.100,00\t10.250,75\nMarzo\t11.875,30\t9.990,00\nAbril\t14.020,80\t10.400,10\nMayo\t15.310,00\t11.050,40\nJunio\t16.240,90\t11.900,00\n';
const TAMANOS = { pequena: ['Pequeña', 15], mediana: ['Mediana', 20], grande: ['Grande', 26] }; // px sobre 960: «Mediana» ≈ 9,5 pt a 16 cm de ancho
const PROPORCIONES = { ancha: ['16:9', 960, 540], clasica: ['4:3', 960, 720], cuadrada: ['Cuadrada', 800, 800] };

const opcionesBase = () => ({ tipo: 'barras', x: 0, series: null, titulo: '', ejeX: '', ejeY: '', leyenda: true, cuadricula: true, etiquetas: false, tam: 'mediana', paleta: 'okabe', proporcion: 'ancha', transparente: false, escala: 2 });

/** SVG (texto) → PNG a `escala`× (img desde un blob: lo permite la CSP, img-src blob:). */
export async function svgAPng(svg, ancho, alto, escala) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'); cv.width = Math.round(ancho * escala); cv.height = Math.round(alto * escala);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('El navegador no pudo crear el PNG.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export default {
  async montar(zona) {
    const guardado = (await leer('ajustes', CLAVE).catch(() => null)) || {};
    let texto = typeof guardado.texto === 'string' ? guardado.texto : '';
    let op = { ...opcionesBase(), ...(guardado.op || {}) };
    let decimal = guardado.decimal || null, encabezados = guardado.encabezados ?? null; // null = lo detectado
    let tabla = null, cols = null, ultimo = null;
    const estado = h('p.suave', { role: 'status' }); const avisar = (t) => { estado.textContent = t; };
    // Se guarda 300 ms después del último cambio, pero nunca más de 1 s tarde (una racha de cambios no lo aplaza
    // para siempre) y también al salir de la pantalla o cerrar la pestaña.
    let tGuardar = 0, pendienteDesde = 0;
    const guardarYa = () => { clearTimeout(tGuardar); if (!pendienteDesde) return; pendienteDesde = 0; escribir('ajustes', CLAVE, { texto: texto.length <= MAX_GUARDADO ? texto : '', op, decimal, encabezados }).catch(() => {}); };
    const recordar = () => { clearTimeout(tGuardar); pendienteDesde ||= Date.now(); tGuardar = setTimeout(guardarYa, Math.max(0, Math.min(300, pendienteDesde + 1000 - Date.now()))); };
    addEventListener('pagehide', guardarYa);

    // ---------- 1. Datos ----------
    const area = h('textarea', { id: 'datos-grafico', rows: 7, spellcheck: false, autocomplete: 'off', placeholder: 'Pega aquí una tabla copiada de Excel o Google Sheets (o un CSV o JSON). La primera fila puede ser de encabezados.', 'aria-label': 'Datos del gráfico', on: { input: () => { texto = area.value; leerDatos(); } } });
    area.value = texto;
    const resumen = h('p.suave.pequeno', { id: 'resumen-datos', 'aria-live': 'polite' });
    const zonaDecimal = h('div', { id: 'zona-decimal' });
    const chkEnc = h('input', { id: 'con-encabezados', type: 'checkbox', on: { change: () => { encabezados = chkEnc.checked; op.series = null; armar(); } } });
    const bImportar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-importar-datos', on: { click: async () => {
      const [f] = await elegirArchivos({ accept: '.csv,.tsv,.txt,.json,text/csv,text/plain,application/json' }); if (!f) return;
      if (f.size > 2_000_000) { avisar('El archivo pesa más de 2 MB: para un gráfico sencillo, resume los datos antes.'); return; }
      area.value = texto = await f.text(); decimal = null; encabezados = null; op.series = null; leerDatos(); avisar(`Datos de «${f.name}».`);
    } } }, 'Importar un archivo');
    const bEjemplo = h('button.pildora.pildora-sec', { type: 'button', id: 'b-ejemplo', on: { click: () => { area.value = texto = EJEMPLO; decimal = null; encabezados = null; op = { ...opcionesBase(), titulo: 'Ingresos y gastos del semestre', ejeY: 'RD$' }; leerDatos(); pintarOpciones(); } } }, 'Usar un ejemplo');

    function leerDatos() {
      tabla = null; cols = null;
      if (!texto.trim()) { resumen.textContent = ''; zonaDecimal.replaceChildren(); dibujar(); recordar(); return; }
      try { tabla = leerTabla(texto); } catch (e) { resumen.textContent = e.message; zonaDecimal.replaceChildren(); dibujar(); recordar(); return; }
      if (!decimal) decimal = tabla.decimal;
      pintarDecimal(); armar();
    }
    function pintarDecimal() {
      const seg = h('div.segmentos.dos', { role: 'radiogroup', 'aria-labelledby': 'et-decimal' }, ...[[',', 'Coma: 1.234,56'], ['.', 'Punto: 1,234.56']].map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === decimal), 'data-decimal': v, on: { click: () => { decimal = v; pintarDecimal(); armar(); } } }, t)));
      const detectado = tabla.decimal === ',' ? 'coma' : 'punto';
      const nota = tabla.decimalSeguro ? `Detectado: ${detectado}.` : `No es seguro (los números como «1,500» valen para las dos). Se supuso ${detectado}: revisa los números de abajo.`;
      zonaDecimal.replaceChildren(h('div.campo', {}, h('span', { id: 'et-decimal' }, 'Separador decimal de tus datos'), seg,
        h('p', { class: tabla.decimalSeguro ? 'suave pequeno' : 'aviso-corrector pequeno', id: 'nota-decimal' }, nota)));
    }
    function armar() {
      cols = columnas(tabla.filas, { decimal, encabezados });
      chkEnc.checked = cols.encabezados;
      const nums = cols.columnas.filter((c) => c.tipo === 'numero').length;
      const formatoTxt = { tsv: 'de Excel o Sheets', csv: `CSV (separado por «${tabla.separador}»)`, json: 'JSON', espacios: 'columnas separadas por espacios' }[tabla.formato];
      resumen.textContent = `${cols.n.toLocaleString('es')} ${cols.n === 1 ? 'fila' : 'filas'} y ${cols.columnas.length} columnas, ${formatoTxt}; ${nums} de números.${tabla.avisos.length ? ' ' + tabla.avisos.join(' ') : ''}`;
      // Valores por defecto: eje X = primera columna de texto (o la primera); series = las de números.
      if (op.x >= cols.columnas.length) op.x = 0;
      if (op.series == null || op.series.some((i) => i >= cols.columnas.length)) {
        const t = cols.columnas.findIndex((c) => c.tipo === 'texto'); op.x = t >= 0 ? t : 0;
        op.series = cols.columnas.map((c, i) => i).filter((i) => i !== op.x && cols.columnas[i].tipo === 'numero');
        if (!op.ejeX && cols.encabezados) op.ejeX = cols.columnas[op.x]?.nombre || '';
      }
      pintarOpciones(); recordar();
    }

    // ---------- 2. Opciones ----------
    const opciones = h('div', { id: 'opciones-grafico' });
    const tipos = h('div.tipos-grafico', { role: 'radiogroup', 'aria-label': 'Tipo de gráfico' });
    let abierto = false;
    const cambiar = (c, repintar = false) => { op = { ...op, ...c }; recordar(); if (repintar) pintarOpciones(); else marcar(); dibujar(); };
    const marcar = () => { for (const b of zona.querySelectorAll('[data-op]')) b.setAttribute('aria-checked', String(String(op[b.dataset.op]) === b.dataset.valor)); };
    const seg = (clave, etiqueta, valores) => h('div.campo', {}, h('span', { id: `et-${clave}` }, etiqueta),
      h('div.segmentos.auto', { role: 'radiogroup', 'aria-labelledby': `et-${clave}` }, ...valores.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(String(op[clave]) === String(v)), 'data-op': clave, 'data-valor': String(v), on: { click: () => cambiar({ [clave]: v }) } }, t))));
    const texto1 = (id, etiqueta, clave, ayuda) => { const i = h('input', { id, type: 'text', maxlength: 120, value: op[clave], on: { input: () => cambiar({ [clave]: i.value }) } }); return h('label.campo', { for: id }, h('span', {}, etiqueta, ayuda ? h('span.suave', {}, ` ${ayuda}`) : ''), i); };
    const check = (id, t, clave) => { const i = h('input', { id, type: 'checkbox', checked: !!op[clave], on: { change: () => cambiar({ [clave]: i.checked }) } }); return h('label.opcion-check', { for: id }, i, h('span', {}, t)); };
    tipos.replaceChildren(...TIPOS.map((t) => h('button.chip-tipo', { type: 'button', role: 'radio', 'aria-checked': String(op.tipo === t.id), 'data-op': 'tipo', 'data-valor': t.id, on: { click: () => cambiar({ tipo: t.id }, true) } }, t.nombre)));
    function pintarOpciones() {
      marcar();
      if (!cols || !cols.columnas.length) { opciones.replaceChildren(); dibujar(); return; }
      const selX = h('select', { id: 'col-x', on: { change: () => { op.x = Number(selX.value); op.series = op.series.filter((i) => i !== op.x); cambiar({}, true); } } },
        ...cols.columnas.map((c, i) => h('option', { value: i, selected: i === op.x }, c.nombre)));
      const etX = op.tipo === 'dispersion' ? 'Eje X (números)' : op.tipo === 'histograma' ? 'Etiquetas (no se usan en el histograma)' : 'Categorías (eje X)';
      const series = h('fieldset.series-grafico', {}, h('legend', {}, op.tipo === 'circular' || op.tipo === 'histograma' ? 'Columna de números' : 'Series (columnas de números)'),
        ...cols.columnas.map((c, i) => {
          if (i === op.x || c.tipo !== 'numero') return null;
          const b = h('input', { id: `serie-${i}`, type: 'checkbox', checked: op.series.includes(i), on: { change: () => { op.series = b.checked ? [...op.series, i].sort((a, z) => a - z) : op.series.filter((x) => x !== i); cambiar({}); } } });
          return h('label.opcion-check', { for: `serie-${i}` }, b, h('span', {}, c.nombre));
        }).filter(Boolean));
      const sinNum = !cols.columnas.some((c, i) => i !== op.x && c.tipo === 'numero');
      opciones.replaceChildren(
        h('div.grupo', {},
          h('label.campo', { for: 'col-x' }, h('span', {}, etX), selX),
          sinNum ? h('p.aviso-corrector', {}, 'No hay columnas de números (aparte del eje X). Revisa el separador decimal o los datos.') : series,
          texto1('titulo-grafico', 'Título', 'titulo'),
          h('div.fila-rango', {}, texto1('eje-x', 'Título del eje X', 'ejeX'), texto1('eje-y', 'Título del eje Y', 'ejeY'))),
        h('details.plegable', { open: abierto, on: { toggle: (e) => { abierto = e.currentTarget.open; } } }, h('summary', {}, 'Estilo y tamaño'),
          h('div.pila', {},
            check('con-leyenda', 'Leyenda', 'leyenda'), check('con-cuadricula', 'Cuadrícula', 'cuadricula'), check('con-etiquetas', 'Valores sobre los datos', 'etiquetas'),
            seg('tam', 'Letra', Object.entries(TAMANOS).map(([k, [t]]) => [k, t])),
            seg('paleta', 'Colores (aptos para daltonismo)', Object.entries(PALETAS).map(([k, v]) => [k, v.nombre])),
            seg('proporcion', 'Proporción', Object.entries(PROPORCIONES).map(([k, [t]]) => [k, t])),
            check('fondo-transparente', 'Fondo transparente (PNG y SVG)', 'transparente'))));
      dibujar();
    }

    // ---------- 3. Vista previa y exportar ----------
    const img = h('img.previa-grafico', { id: 'previa-grafico', alt: '' });
    const marco = h('div.marco-grafico', { hidden: true }, img);
    const avisos = h('ul.avisos-datos', { id: 'avisos-grafico' });
    const tablaDatos = h('details.plegable', { id: 'tabla-grafico', hidden: true });
    const acciones = h('div.acciones-fila', { hidden: true });
    const resultado = h('div', { id: 'resultado-grafico', hidden: true });
    let urlPrevia = null;
    function espec() {
      const [, ancho, alto] = PROPORCIONES[op.proporcion] || PROPORCIONES.ancha;
      const cx = cols.columnas[op.x];
      return {
        tipo: op.tipo, categorias: cx ? cx.valores.map((v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : '') : v)) : [],
        series: (op.series || []).map((i) => ({ nombre: cols.columnas[i].nombre, valores: cols.columnas[i].valores })),
        titulo: op.titulo, ejeX: op.ejeX, ejeY: op.tipo === 'histograma' && !op.ejeY ? 'Frecuencia' : op.ejeY,
        leyenda: op.leyenda, cuadricula: op.cuadricula, etiquetas: op.etiquetas, tam: (TAMANOS[op.tam] || TAMANOS.mediana)[1], paleta: op.paleta,
        ancho, alto, decimal, fondo: op.transparente ? null : '#ffffff',
      };
    }
    function dibujar() {
      ultimo = null; avisos.replaceChildren(); const hay = !!(cols && cols.columnas.length);
      marco.hidden = acciones.hidden = tablaDatos.hidden = !hay; if (!hay) return;
      try {
        // La vista previa siempre con fondo blanco: el transparente se ve en el archivo.
        const r = grafico({ ...espec(), fondo: '#ffffff' }); ultimo = r;
        if (urlPrevia) URL.revokeObjectURL(urlPrevia); urlPrevia = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }));
        img.src = urlPrevia; img.alt = descripcion();
        for (const a of r.avisos) avisos.append(h('li', {}, a));
        pintarTabla();
      } catch (e) { marco.hidden = acciones.hidden = true; avisos.append(h('li', {}, e.message)); }
    }
    function descripcion() {
      const s = espec(); const tipo = TIPOS.find((t) => t.id === s.tipo).nombre;
      return `${tipo}${s.titulo ? ` «${s.titulo}»` : ''}: ${s.series.map((x) => x.nombre).join(', ')} por ${cols.columnas[op.x]?.nombre || 'fila'}, ${cols.n} ${cols.n === 1 ? 'dato' : 'datos'}.`;
    }
    function pintarTabla() {
      const s = espec(); const filas = Math.min(cols.n, 100);
      tablaDatos.replaceChildren(h('summary', {}, 'Ver los datos como tabla'), h('div.tabla-desliza', {}, h('table.comparar-opciones', {},
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, cols.columnas[op.x]?.nombre || ''), ...s.series.map((x) => h('th', { scope: 'col' }, x.nombre)))),
        h('tbody', {}, ...Array.from({ length: filas }, (_, i) => h('tr', {}, h('th', { scope: 'row' }, String(s.categorias[i] ?? '')), ...s.series.map((x) => h('td', {}, formato(x.valores[i], decimal, 2)))))))),
      cols.n > filas ? h('p.suave.pequeno', {}, `Se muestran las primeras ${filas} filas de ${cols.n.toLocaleString('es')}.`) : '');
    }
    const nombreBase = () => (op.titulo || 'Gráfico').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Gráfico';
    async function exportarPng() {
      const t0 = performance.now(); const r = grafico(espec()); const escala = Number(op.escala) || 2;
      const blob = await svgAPng(r.svg, r.ancho, r.alto, escala);
      ventanaResultado(resultado, { id: 'grafico-png', blob, nombre: `${nombreBase()}.png`, tipo: 'image/png', tipoRecurso: 'grafico', origen: 'graficos', avisar, titulo: 'Imagen lista',
        cifra: `${r.ancho * escala} × ${r.alto * escala} px`, nota: `A ${escala}× de resolución: se ve nítida al insertarla en Word o en una presentación.` });
      diag('graficos:png', { modulo: 'graficos', exito: true, tipo: op.tipo, escala, bytes: blob.size, duracionMs: performance.now() - t0 });
    }
    const bPng = h('button.pildora.pildora-prim', { type: 'button', id: 'b-png-grafico', on: { click: async () => { try { await exportarPng(); } catch (e) { avisar(`No se pudo crear la imagen: ${e.message}`); diag('graficos:png', { modulo: 'graficos', exito: false, codigo: codigoDeError(e) }); } } } }, 'Imagen PNG');
    const bSvg = h('button.pildora.pildora-sec', { type: 'button', id: 'b-svg-grafico', on: { click: () => {
      const r = grafico(espec()); const blob = new Blob([r.svg], { type: 'image/svg+xml' });
      ventanaResultado(resultado, { id: 'grafico-svg', blob, nombre: `${nombreBase()}.svg`, tipo: 'image/svg+xml', tipoRecurso: 'grafico', origen: 'graficos', avisar, titulo: 'SVG listo',
        nota: 'Vectorial: se puede ampliar sin perder nitidez. Word, PowerPoint y Google Slides lo aceptan.' });
    } } }, 'SVG');
    const bCopiar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-copiar-grafico', on: { click: () => {
      // Safari exige crear el ClipboardItem dentro del toque, con la imagen como promesa.
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') { avisar('Este navegador no permite copiar imágenes: usa «Imagen PNG» y luego insértala.'); return; }
      const r = grafico(espec()); const promesa = svgAPng(r.svg, r.ancho, r.alto, Number(op.escala) || 2);
      navigator.clipboard.write([new ClipboardItem({ 'image/png': promesa })])
        .then(() => avisar('Copiado. Pégalo en Word, Docs o una presentación.'))
        .catch(() => avisar('No se pudo copiar (el navegador lo bloqueó). Usa «Imagen PNG».'));
    } } }, 'Copiar imagen');
    acciones.append(bPng, bSvg, bCopiar);
    const segEscala = seg('escala', 'Resolución del PNG', [[2, '2×'], [3, '3×']]);

    zona.append(
      h('h1.par', {}, 'Gráficos. ', h('span.suave', {}, 'De una tabla a un gráfico.')),
      h('h2.titulo-seccion', {}, '1. Tus datos'),
      area, h('div.acciones-fila', {}, bImportar, bEjemplo), resumen, zonaDecimal,
      h('label.opcion-check', { for: 'con-encabezados' }, chkEnc, h('span', {}, 'La primera fila son los nombres de las columnas')),
      h('h2.titulo-seccion', {}, '2. El gráfico'), tipos, opciones,
      h('h2.titulo-seccion', {}, '3. Vista previa'), marco, avisos, tablaDatos,
      h('div.grupo.exportar-grafico', {}, segEscala, acciones), resultado,
      h('div.estado-fijo', {}, estado));
    leerDatos(); if (!texto) pintarOpciones();
    this.desmontar = () => { guardarYa(); removeEventListener('pagehide', guardarYa); if (urlPrevia) URL.revokeObjectURL(urlPrevia); };
  },
  desmontar() {},
};
