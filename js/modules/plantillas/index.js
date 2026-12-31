// Plantillas imprimibles (INSTRUCTIONS 5.2, CONTEXT §9.11): eliges la hoja, ajustas papel, márgenes, separación,
// color y encabezado, la ves al instante y sale un PDF vectorial de pocos KB. El encabezado sale del perfil; el
// horario en blanco puede traer tu horario fijado (Horarios).
import { h } from '../../core/dom.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { leer } from '../../core/db.js';
import { ajustes } from '../../core/ajustes.js';
import { ventanaResultado } from '../../core/resultado.js';
import { PLANTILLAS, PAPELES, COLORES_LINEA, GROSORES, MESES, normalizarParams, pagina, plantilla, nombreArchivo } from '../../engines/plantillas/catalogo.js';
import { crearPlantillaPdf } from '../../engines/pdf/plantillas.js';

const CLAVE = 'mi-uni:plantillas';
const NOMBRE_GROSOR = { fino: 'Fino', medio: 'Medio', grueso: 'Grueso' };

/** Bloques del horario fijado en Horarios (para el horario en blanco), con sus colores. */
async function horarioFijado() {
  const st = await leer('ajustes', 'horarios').catch(() => null);
  if (!st?.fijada || !Array.isArray(st.materias)) return null;
  const [{ bloquesDe }, { color, normalizar }] = await Promise.all([import('../../engines/horario/generar.js'), import('../../engines/horario/modelo.js')]);
  const n = normalizar(st); const bs = bloquesDe(n.materias, n.fijada);
  return bs.length ? bs.map((b) => ({ ...b, fondo: color(b.color).fondo, borde: color(b.color).borde })) : null;
}

/** Dibuja una página en un canvas (vista previa): mismas figuras que el PDF. */
function pintar(cv, pg, anchoCss) {
  const r = Math.min(3, Math.max(1, self.devicePixelRatio || 1)); const esc = anchoCss / pg.W;
  cv.width = Math.round(anchoCss * r); cv.height = Math.round(pg.H * esc * r); cv.style.width = `${anchoCss}px`; cv.style.height = `${pg.H * esc}px`;
  const ctx = cv.getContext('2d'); ctx.setTransform(r * esc, 0, 0, r * esc, 0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pg.W, pg.H);
  for (const f of pg.figs) {
    if (f.t === 'linea') { ctx.strokeStyle = f.color; ctx.lineWidth = Math.max(f.grosor, 0.35 / esc); ctx.setLineDash(f.guiones || []); ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke(); }
    else if (f.t === 'rect') { if (f.fondo) { ctx.fillStyle = f.fondo; ctx.fillRect(f.x, f.y, f.w, f.h); } ctx.setLineDash([]); ctx.strokeStyle = f.borde; ctx.lineWidth = Math.max(f.grosor, 0.35 / esc); ctx.strokeRect(f.x, f.y, f.w, f.h); }
    else if (f.t === 'punto') { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(f.r, 0.5 / esc), 0, Math.PI * 2); ctx.fill(); }
    else { ctx.fillStyle = f.color; ctx.font = `${f.negrita ? 700 : 400} ${f.tam}px Helvetica, Arial, sans-serif`; ctx.textAlign = f.alinear === 'centro' ? 'center' : f.alinear === 'derecha' ? 'right' : 'left'; ctx.fillText(f.texto, f.x, f.y); }
  }
}

export default {
  desmontar() {},

  async montar(zona) {
    const a = ajustes() || {}; const perfil = a.perfil || {};
    let guardado = {}; try { guardado = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { /* nada */ }
    let q = normalizarParams({ papel: a.formato?.papel, nombre: perfil.nombre, universidad: perfil.universidad, carrera: perfil.carrera, ...guardado, ...(guardado.nombre ? {} : { nombre: perfil.nombre }) });
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    let horario = null, conHorario = false;
    const recordar = () => { try { const { nombre, universidad, carrera, ...resto } = q; localStorage.setItem(CLAVE, JSON.stringify(resto)); } catch { /* modo privado */ } };
    const resultado = h('div', { id: 'resultado-plantilla', hidden: true });

    // ---------- Catálogo ----------
    const catalogo = h('div.catalogo-plantillas', { role: 'radiogroup', 'aria-label': 'Plantilla' });
    function pintarCatalogo() {
      catalogo.replaceChildren(...PLANTILLAS.map((t) => {
        const mini = h('canvas.mini-plantilla', { 'aria-hidden': 'true' });
        const b = h('button.tarjeta-plantilla', { type: 'button', role: 'radio', 'aria-checked': String(t.id === q.plantilla), 'data-plantilla': t.id, on: { click: () => {
          // Cada plantilla trae su orientación y separación propias; lo demás (papel, márgenes, color) se conserva.
          q = normalizarParams({ ...q, plantilla: t.id, orientacion: t.orient, sepMm: t.sep }); recordar(); pintarCatalogo(); pintarOpciones(); vista();
        } } }, mini, h('span.tp-nombre', {}, t.nombre), h('span.tp-desc', {}, ` ${t.desc}`));
        requestAnimationFrame(() => pintar(mini, pagina(normalizarParams({ ...q, plantilla: t.id, orientacion: t.orient, sepMm: t.sep, encabezado: false })), 54));
        return b;
      }));
    }

    // ---------- Opciones ----------
    const opciones = h('div.grupo.opciones-plantilla', { id: 'opciones-plantilla' });
    // Los botones de opción llevan data-clave/data-valor: un cambio los marca en su sitio, sin volver a pintar el
    // formulario (así no se pierde el foco ni se cierra «Márgenes, color y grosor»).
    const seg = (clave, etiqueta, valores, actual) => h('div.campo', {}, h('span', { id: `et-${clave}` }, etiqueta),
      h('div.segmentos', { role: 'radiogroup', 'aria-labelledby': `et-${clave}` }, ...valores.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === actual), 'data-clave': clave, 'data-valor': v, on: { click: () => cambiar({ [clave]: v }) } }, t))));
    let abierto = false;
    const cambiar = (c, repintar = false) => {
      q = normalizarParams({ ...q, ...c }); recordar();
      if (repintar) pintarOpciones();
      else for (const b of opciones.querySelectorAll('[data-clave]')) b.setAttribute('aria-checked', String(String(q[b.dataset.clave]) === b.dataset.valor));
      vista();
    };
    function numero(id, etiqueta, valor, { min, max, paso = 1, sufijo = '' }, clave) {
      const i = h('input', { id, type: 'number', inputmode: 'decimal', min, max, step: paso, value: valor, on: { change: () => cambiar({ [clave]: i.value }) } });
      return h('label.campo', { for: id }, h('span', {}, etiqueta, sufijo ? h('span.suave', {}, ` (${sufijo})`) : ''), i);
    }
    function pintarOpciones() {
      const t = plantilla(q.plantilla); const c = t.campos;
      const filas = [
        seg('papel', 'Papel', Object.entries(PAPELES).map(([k, v]) => [k, v.nombre]), q.papel),
        seg('orientacion', 'Orientación', [['vertical', 'Vertical'], ['horizontal', 'Horizontal']], q.orientacion),
      ];
      if (c.includes('sep')) filas.push(numero('sep-mm', q.plantilla === 'checklist' || q.plantilla === 'repaso' ? 'Alto de cada fila' : q.plantilla === 'rayada' || q.plantilla === 'cornell' ? 'Separación entre líneas' : 'Tamaño del cuadro', q.sepMm, { min: 3, max: 20, paso: 0.5, sufijo: 'mm' }, 'sepMm'));
      if (c.includes('mes')) {
        const mes = h('select', { id: 'mes', on: { change: () => cambiar({ mes: mes.value }) } }, ...MESES.map((m, i) => h('option', { value: i + 1, selected: i + 1 === q.mes }, m[0].toUpperCase() + m.slice(1))));
        filas.push(h('div.fila-rango', {}, h('label.campo', { for: 'mes' }, h('span', {}, 'Mes'), mes), numero('anio', 'Año', q.anio, { min: 2000, max: 2100 }, 'anio')));
      }
      if (c.includes('semana')) { const s = h('input', { id: 'semana', type: 'date', value: q.semana, on: { change: () => cambiar({ semana: s.value }) } }); filas.push(h('label.campo', { for: 'semana' }, h('span', {}, 'Semana de'), s)); }
      if (c.includes('horas')) filas.push(h('div.fila-rango', {}, numero('hora-desde', 'Desde las', q.horaDesde, { min: 0, max: 23 }, 'horaDesde'), numero('hora-hasta', 'Hasta las', q.horaHasta, { min: 1, max: 24 }, 'horaHasta')));
      const check = (id, texto, val, alCambiar, ayuda) => { const i = h('input', { id, type: 'checkbox', checked: val, on: { change: () => alCambiar(i.checked) } }); return h('label.opcion-check', { for: id }, i, h('span', {}, texto, ayuda ? h('span.suave.pequeno.bloque', {}, ayuda) : '')); };
      if (c.includes('sabado')) filas.push(check('con-sabado', 'Incluir el sábado', q.sabado, (v) => cambiar({ sabado: v })));
      if (c.includes('conHorario')) filas.push(horario
        ? check('con-horario', 'Con mi horario fijado', conHorario, (v) => { conHorario = v; vista(); }, 'Las clases del horario que fijaste en Horarios.')
        : h('p.suave.pequeno', {}, 'Si fijas un horario en Horarios, podrás imprimirlo aquí con tus clases.'));
      if (c.includes('porHoja')) filas.push(seg('porHoja', 'Tarjetas por hoja', [[4, '4'], [6, '6'], [8, '8'], [10, '10']], q.porHoja));
      if (c.includes('margenRojo')) filas.push(check('margen-rojo', 'Margen rojo a la izquierda', q.margenRojo, (v) => cambiar({ margenRojo: v })));
      filas.push(
        h('details.plegable', { open: abierto, on: { toggle: (e) => { abierto = e.currentTarget.open; } } }, h('summary', {}, 'Márgenes, color y grosor'),
          h('div.pila', {},
            numero('margen-mm', 'Márgenes', q.margenMm, { min: 5, max: 30, paso: 0.5, sufijo: 'mm' }, 'margenMm'),
            check('perforacion', 'Margen para perforar', q.perforacion, (v) => cambiar({ perforacion: v }), '10 mm más a la izquierda (arriba en horizontal), para la carpeta de anillos.'),
            h('div.campo', {}, h('span', { id: 'et-color' }, 'Color de las líneas'),
              h('div.colores', { role: 'radiogroup', 'aria-labelledby': 'et-color' }, ...COLORES_LINEA.map((x) => { const b = h('button.color-op', { type: 'button', role: 'radio', 'aria-checked': String(x.id === q.color), 'aria-label': x.nombre, 'data-clave': 'color', 'data-valor': x.id, on: { click: () => cambiar({ color: x.id }) } }); b.style.background = x.hex; b.style.borderColor = x.hex; return b; }))),
            seg('grosor', 'Grosor', Object.keys(GROSORES).map((k) => [k, NOMBRE_GROSOR[k]]), q.grosor))),
        !['portada', 'tarjetas'].includes(q.plantilla) ? check('encabezado', 'Encabezado con nombre y fecha', q.encabezado, (v) => cambiar({ encabezado: v }, true)) : '',
        encabezadoCampos(),
        numero('paginas', 'Páginas', q.paginas, { min: 1, max: 50 }, 'paginas'));
      opciones.replaceChildren(...filas.filter(Boolean));
    }
    function encabezadoCampos() {
      if (!q.encabezado && q.plantilla !== 'portada') return '';
      const nombre = h('input', { id: 'enc-nombre', type: 'text', value: q.nombre, maxlength: 80, autocomplete: 'name', on: { change: () => cambiar({ nombre: nombre.value }) } });
      const materia = h('input', { id: 'enc-materia', type: 'text', value: q.materia, maxlength: 80, list: 'materias-plantilla', on: { change: () => cambiar({ materia: materia.value }) } });
      const dl = h('datalist', { id: 'materias-plantilla' }, ...(a.cursos || []).filter((c) => !c.archivado).map((c) => h('option', { value: c.nombre })));
      return h('div.fila-rango', {}, h('label.campo', { for: 'enc-nombre' }, h('span', {}, 'Nombre'), nombre), h('label.campo', { for: 'enc-materia' }, h('span', {}, 'Materia'), materia, dl));
    }

    // ---------- Vista previa y PDF ----------
    const lienzo = h('canvas.previa-plantilla', { id: 'previa-plantilla', role: 'img' });
    const marco = h('div.marco-plantilla', {}, lienzo);
    const pie = h('p.suave.pequeno', { id: 'pie-previa' });
    function vista() {
      const pg = pagina(q, { horario: q.plantilla === 'horario' && conHorario ? horario : null });
      const ancho = Math.min(marco.clientWidth || 340, q.orientacion === 'horizontal' ? 720 : 520);
      pintar(lienzo, pg, ancho);
      lienzo.setAttribute('aria-label', `Vista previa: ${plantilla(q.plantilla).nombre}, ${PAPELES[q.papel].nombre} ${q.orientacion}`);
      pie.textContent = `${plantilla(q.plantilla).nombre} · ${PAPELES[q.papel].nombre} ${q.orientacion === 'horizontal' ? 'horizontal' : 'vertical'} · márgenes de ${String(q.margenMm).replace('.', ',')} mm${q.perforacion ? ' + perforación' : ''}${plantilla(q.plantilla).campos.includes('sep') ? ` · ${String(q.sepMm).replace('.', ',')} mm` : ''} · ${q.paginas} ${q.paginas === 1 ? 'página' : 'páginas'}`;
    }
    const bCrear = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-crear-plantilla', on: { click: async () => {
      bCrear.disabled = true; avisar('Creando el PDF…'); const t0 = performance.now();
      try {
        const bytes = await crearPlantillaPdf(q, { horario: q.plantilla === 'horario' && conHorario ? horario : null });
        const blob = new Blob([bytes], { type: 'application/pdf' });
        ventanaResultado(resultado, { id: 'plantilla', blob, nombre: nombreArchivo(q), paginas: q.paginas, origen: 'plantillas', avisar, nota: 'Vectorial: imprime «a tamaño real» (100 %, sin «ajustar a la página») para que las medidas salgan exactas.' });
        avisar(''); diag('plantillas:crear', { modulo: 'plantillas', exito: true, plantilla: q.plantilla, paginas: q.paginas, bytes: blob.size, duracionMs: performance.now() - t0 });
      } catch (e) { avisar(`No se pudo crear el PDF: ${e.message}`); diag('plantillas:crear', { modulo: 'plantillas', exito: false, codigo: codigoDeError(e) }); }
      finally { bCrear.disabled = false; }
    } } }, 'Crear el PDF');

    zona.append(
      h('h1.par', {}, 'Plantillas. ', h('span.suave', {}, 'Hojas para imprimir, a la medida.')),
      catalogo,
      h('h2.titulo-seccion', {}, 'Ajustes de la hoja'), opciones,
      h('h2.titulo-seccion', {}, 'Vista previa'), marco, pie,
      bCrear, resultado,
      h('div.estado-fijo', {}, estado));
    pintarCatalogo(); pintarOpciones(); vista();
    const ro = new ResizeObserver(() => vista()); ro.observe(marco); this.desmontar = () => ro.disconnect();
    horario = await horarioFijado(); if (horario) { conHorario = true; if (q.plantilla === 'horario') { pintarOpciones(); vista(); } }
  },
};
