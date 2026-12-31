// Plantillas imprimibles (CONTEXT §9.11, INSTRUCTIONS 5.2): catálogo, parámetros y geometría. Puro: todas las
// medidas en puntos PDF (1 pt = 1/72 in) y figuras simples (líneas, rectángulos, círculos, textos) que dibujan igual
// el PDF (engines/pdf/plantillas.js) y la vista previa (canvas). Origen arriba a la izquierda de la página.

export const MM = 72 / 25.4;
export const PAPELES = { carta: { nombre: 'Carta', w: 612, h: 792 }, a4: { nombre: 'A4', w: 595.28, h: 841.89 } };
export const COLORES_LINEA = [
  { id: 'gris', nombre: 'Gris', hex: '#9a988f' }, { id: 'azul', nombre: 'Azul', hex: '#6f9bd1' },
  { id: 'verde', nombre: 'Verde', hex: '#6fae7e' }, { id: 'naranja', nombre: 'Naranja', hex: '#e0975c' }, { id: 'negro', nombre: 'Negro', hex: '#3a3934' },
];
export const GROSORES = { fino: 0.3, medio: 0.6, grueso: 1 };
const TINTA = '#3a3934', SUAVE = '#8a8880';

/**
 * Catálogo. `sep`: separación por defecto (mm), si la plantilla la usa. `orient`: orientación por defecto.
 * `campos`: parámetros propios que la pantalla debe mostrar.
 */
export const PLANTILLAS = [
  { id: 'rayada', nombre: 'Rayada', desc: 'Líneas horizontales, con margen.', sep: 8, orient: 'vertical', campos: ['sep', 'margenRojo'] },
  { id: 'cornell', nombre: 'Cornell', desc: 'Pistas, notas y resumen.', sep: 7, orient: 'vertical', campos: ['sep'] },
  { id: 'cuadriculada', nombre: 'Cuadriculada', desc: 'Cuadros para matemáticas.', sep: 5, orient: 'vertical', campos: ['sep'] },
  { id: 'puntos', nombre: 'De puntos', desc: 'Una rejilla discreta de puntos.', sep: 5, orient: 'vertical', campos: ['sep'] },
  { id: 'milimetrada', nombre: 'Milimetrada', desc: 'Papel milimetrado: 1, 5 y 10 mm.', sep: 1, orient: 'vertical', campos: [] },
  { id: 'semanal', nombre: 'Planificador semanal', desc: 'Siete días y notas.', orient: 'horizontal', campos: ['semana'] },
  { id: 'mensual', nombre: 'Planificador mensual', desc: 'El mes en una cuadrícula.', orient: 'horizontal', campos: ['mes'] },
  { id: 'horario', nombre: 'Horario en blanco', desc: 'Días y horas, para llenar (o con tu horario fijado).', orient: 'horizontal', campos: ['horas', 'sabado', 'conHorario'] },
  { id: 'checklist', nombre: 'Lista de tareas', desc: 'Casillas para marcar.', sep: 9, orient: 'vertical', campos: ['sep'] },
  { id: 'repaso', nombre: 'Cuadro de repaso', desc: 'Temas y repasos espaciados.', sep: 10, orient: 'vertical', campos: ['sep'] },
  { id: 'portada', nombre: 'Portada de cuaderno', desc: 'Tus datos para la primera hoja.', orient: 'vertical', campos: [] },
  { id: 'tarjetas', nombre: 'Tarjetas de estudio', desc: '8 por hoja, con líneas de corte.', orient: 'vertical', campos: ['porHoja'] },
];
export const plantilla = (id) => PLANTILLAS.find((p) => p.id === id) || PLANTILLAS[0];

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const num = (v, min, max, def) => { if (v == null || v === '') return def; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= min && n <= max ? n : def; };
const txt = (v, max = 80) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Parámetros completos y válidos (lo raro toma el valor por defecto). */
export function normalizarParams(p = {}) {
  const t = plantilla(p.plantilla);
  const hoy = new Date();
  return {
    plantilla: t.id,
    papel: PAPELES[p.papel] ? p.papel : 'carta',
    orientacion: p.orientacion === 'horizontal' || p.orientacion === 'vertical' ? p.orientacion : t.orient,
    margenMm: num(p.margenMm, 5, 30, 12),
    perforacion: p.perforacion === true,            // +10 mm del lado de la perforación (izquierda; arriba en horizontal)
    sepMm: num(p.sepMm, t.id === 'milimetrada' ? 1 : 3, 20, t.sep ?? 7),
    grosor: GROSORES[p.grosor] ? p.grosor : 'fino',
    color: COLORES_LINEA.some((c) => c.id === p.color) ? p.color : 'gris',
    margenRojo: p.margenRojo !== false,
    encabezado: p.encabezado !== false,
    nombre: txt(p.nombre), materia: txt(p.materia), universidad: txt(p.universidad), carrera: txt(p.carrera),
    paginas: Math.round(num(p.paginas, 1, 50, 1)),
    mes: Math.round(num(p.mes, 1, 12, hoy.getMonth() + 1)), anio: Math.round(num(p.anio, 2000, 2100, hoy.getFullYear())),
    semana: /^\d{4}-\d{2}-\d{2}$/.test(p.semana || '') ? p.semana : '',
    horaDesde: Math.round(num(p.horaDesde, 0, 23, 7)), horaHasta: Math.round(num(p.horaHasta, 1, 24, 21)),
    sabado: p.sabado !== false,
    porHoja: [4, 6, 8, 10].includes(Number(p.porHoja)) ? Number(p.porHoja) : 8,
  };
}

/** Tamaño de página (pt) y caja útil, con el margen extra de perforación. */
export function caja(q) {
  const P = PAPELES[q.papel]; const hor = q.orientacion === 'horizontal';
  const W = hor ? P.h : P.w, H = hor ? P.w : P.h; const m = q.margenMm * MM; const perf = q.perforacion ? 10 * MM : 0;
  // En vertical se perfora a la izquierda; en horizontal, arriba (como un bloc).
  const x = m + (hor ? 0 : perf), y = m + (hor ? perf : 0);
  return { W, H, x, y, w: W - x - m, h: H - y - m, perf };
}

/** Lunes de la semana de una fecha 'AAAA-MM-DD' (o de hoy). */
export function lunesDe(f) {
  const d = f ? new Date(`${f}T12:00:00Z`) : new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), 12));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d;
}

/**
 * Figuras de una página.
 * @param q normalizarParams(); o.medir(texto, tam, negrita) → ancho; o.horario: bloques del horario fijado (opcional)
 * @returns { W, H, figs: [{ t: 'linea', x1, y1, x2, y2, color, grosor, guiones? } | { t: 'rect', x, y, w, h, borde, grosor, fondo? }
 *          | { t: 'punto', x, y, r, color } | { t: 'texto', x, y, texto, tam, negrita, color, alinear? }] }
 */
export function pagina(q, { medir = (t, s) => t.length * s * 0.5, horario = null } = {}) {
  const c = caja(q); const F = []; const col = COLORES_LINEA.find((x) => x.id === q.color).hex; const g = GROSORES[q.grosor];
  const linea = (x1, y1, x2, y2, extra = {}) => F.push({ t: 'linea', x1, y1, x2, y2, color: col, grosor: g, ...extra });
  const texto = (x, y, t, tam, extra = {}) => F.push({ t: 'texto', x, y, texto: t, tam, negrita: false, color: TINTA, ...extra });
  const rect = (x, y, w, h, extra = {}) => F.push({ t: 'rect', x, y, w, h, borde: col, grosor: g, ...extra });
  let top = c.y;
  // Encabezado: nombre y materia del perfil (o líneas para escribirlos) y la fecha.
  if (q.encabezado && !['portada', 'tarjetas'].includes(q.plantilla)) {
    const tam = 9, base = top + tam;
    const izq = [q.nombre, q.materia].filter(Boolean).join(' · ');
    if (izq) texto(c.x, base, izq, tam, { color: SUAVE });
    else { texto(c.x, base, 'Nombre:', tam, { color: SUAVE }); linea(c.x + medir('Nombre:', tam) + 4, base + 1.5, c.x + c.w * 0.55, base + 1.5, { grosor: 0.4 }); }
    const fx = c.x + c.w - 110; texto(fx, base, 'Fecha:', tam, { color: SUAVE }); linea(fx + medir('Fecha:', tam) + 4, base + 1.5, c.x + c.w, base + 1.5, { grosor: 0.4 });
    top += 22;
  }
  const area = { x: c.x, y: top, w: c.w, h: c.y + c.h - top };
  const sep = q.sepMm * MM;
  const PL = {
    rayada() {
      for (let y = area.y + sep; y <= area.y + area.h + 0.01; y += sep) linea(area.x, y, area.x + area.w, y);
      if (q.margenRojo) linea(area.x + 25 * MM, area.y, area.x + 25 * MM, area.y + area.h, { color: '#e08a8a' });
    },
    cornell() {
      const resumen = Math.min(55 * MM, area.h * 0.25), pistas = Math.min(55 * MM, area.w * 0.3);
      const yRes = area.y + area.h - resumen;
      for (let y = area.y + sep; y <= yRes - 0.01; y += sep) linea(area.x + pistas, y, area.x + area.w, y);
      linea(area.x + pistas, area.y, area.x + pistas, yRes, { grosor: g * 2 });
      linea(area.x, yRes, area.x + area.w, yRes, { grosor: g * 2 });
      texto(area.x, area.y + 10, 'Pistas y preguntas', 8, { color: SUAVE }); texto(area.x + pistas + 6, area.y + 10, 'Notas', 8, { color: SUAVE }); texto(area.x, yRes + 12, 'Resumen', 8, { color: SUAVE });
      for (let y = yRes + sep * 1.6; y <= area.y + area.h - 2; y += sep) linea(area.x, y, area.x + area.w, y);
    },
    cuadriculada() {
      const nx = Math.floor(area.w / sep + 1e-6), ny = Math.floor(area.h / sep + 1e-6); const x0 = area.x + (area.w - nx * sep) / 2, y0 = area.y;
      for (let i = 0; i <= nx; i++) linea(x0 + i * sep, y0, x0 + i * sep, y0 + ny * sep);
      for (let j = 0; j <= ny; j++) linea(x0, y0 + j * sep, x0 + nx * sep, y0 + j * sep);
    },
    puntos() {
      const nx = Math.floor(area.w / sep + 1e-6), ny = Math.floor(area.h / sep + 1e-6); const x0 = area.x + (area.w - nx * sep) / 2;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) F.push({ t: 'punto', x: x0 + i * sep, y: area.y + j * sep, r: Math.max(0.6, g), color: col });
    },
    milimetrada() {
      const mm = MM; const nx = Math.floor(area.w / (10 * mm)) * 10, ny = Math.floor(area.h / (10 * mm)) * 10;
      const x0 = area.x + (area.w - nx * mm) / 2, y0 = area.y; const fino = { grosor: 0.2 }, medio = { grosor: 0.45 }, grueso = { grosor: 0.8 };
      const peso = (i) => (i % 10 === 0 ? grueso : i % 5 === 0 ? medio : fino);
      for (let i = 0; i <= nx; i++) linea(x0 + i * mm, y0, x0 + i * mm, y0 + ny * mm, peso(i));
      for (let j = 0; j <= ny; j++) linea(x0, y0 + j * mm, x0 + nx * mm, y0 + j * mm, peso(j));
    },
    semanal() {
      const L = lunesDe(q.semana); const dias = 7; const cols = 4, filas = 2; const cw = area.w / cols, ch = area.h / filas;
      const titulo = `Semana del ${L.getUTCDate()} de ${MESES[L.getUTCMonth()]} de ${L.getUTCFullYear()}`;
      texto(area.x, area.y + 12, titulo, 12, { negrita: true }); const y0 = area.y + 20, hh = (area.h - 20) / filas;
      for (let k = 0; k < cols * filas; k++) {
        const x = area.x + (k % cols) * cw, y = y0 + Math.floor(k / cols) * hh; rect(x, y, cw, hh);
        if (k < dias) { const d = new Date(L.getTime() + k * 86400000); texto(x + 6, y + 14, `${DIAS_LARGOS[k]} ${d.getUTCDate()}`, 10, { negrita: true }); }
        else texto(x + 6, y + 14, 'Notas', 10, { negrita: true });
        for (let ly = y + 24 + 18; ly < y + hh - 4; ly += 18) linea(x + 6, ly, x + cw - 6, ly, { grosor: 0.3 });
      }
      void ch;
    },
    mensual() {
      const titulo = `${MESES[q.mes - 1][0].toUpperCase()}${MESES[q.mes - 1].slice(1)} ${q.anio}`;
      texto(area.x, area.y + 14, titulo, 14, { negrita: true });
      const y0 = area.y + 24, cab = 16; const cw = area.w / 7;
      const primero = (new Date(Date.UTC(q.anio, q.mes - 1, 1)).getUTCDay() + 6) % 7; const diasMes = new Date(Date.UTC(q.anio, q.mes, 0)).getUTCDate();
      const semanas = Math.ceil((primero + diasMes) / 7); const ch = (area.h - 24 - cab) / semanas;
      DIAS_LARGOS.forEach((d, i) => texto(area.x + i * cw + cw / 2, y0 + 11, d, 9, { negrita: true, alinear: 'centro' }));
      for (let s = 0; s < semanas; s++) for (let i = 0; i < 7; i++) {
        const x = area.x + i * cw, y = y0 + cab + s * ch; rect(x, y, cw, ch);
        const dia = s * 7 + i - primero + 1; if (dia >= 1 && dia <= diasMes) texto(x + 5, y + 12, String(dia), 10, { negrita: true });
      }
    },
    horario() {
      const dias = q.sabado ? 6 : 5; const hDesde = Math.min(q.horaDesde, q.horaHasta - 1), hHasta = q.horaHasta; const horas = hHasta - hDesde;
      const colH = 34, cab = 18; const cw = (area.w - colH) / dias, ch = (area.h - cab) / horas;
      for (let i = 0; i < dias; i++) texto(area.x + colH + i * cw + cw / 2, area.y + 12, DIAS_LARGOS[i], 10, { negrita: true, alinear: 'centro' });
      for (let k = 0; k <= horas; k++) {
        const y = area.y + cab + k * ch; linea(area.x, y, area.x + area.w, y);
        if (k < horas) texto(area.x + colH - 5, y + 10, `${hDesde + k}:00`, 8, { alinear: 'derecha', color: SUAVE });
      }
      for (let i = 0; i <= dias; i++) linea(area.x + colH + i * cw, area.y + cab, area.x + colH + i * cw, area.y + area.h);
      linea(area.x, area.y + cab, area.x, area.y + area.h);
      // Con el horario fijado: cada clase en su sitio (fondo suave, nombre y aula).
      for (const b of horario || []) {
        if (b.dia > dias || b.fin <= hDesde * 60 || b.ini >= hHasta * 60) continue;
        const ini = Math.max(b.ini, hDesde * 60), fin = Math.min(b.fin, hHasta * 60);
        const x = area.x + colH + (b.dia - 1) * cw + 1.5, y = area.y + cab + ((ini - hDesde * 60) / 60) * ch + 1.5, h = ((fin - ini) / 60) * ch - 3;
        F.push({ t: 'rect', x, y, w: cw - 3, h, borde: b.borde || col, grosor: 0.6, fondo: b.fondo || '#eeeeee' });
        const nombre = recortar(b.materia, cw - 8, (t) => medir(t, 8, true));
        F.push({ t: 'texto', x: x + 4, y: y + 10, texto: nombre, tam: 8, negrita: true, color: '#1d1d1b' });
        if (b.aula && h > 22) F.push({ t: 'texto', x: x + 4, y: y + 20, texto: recortar(b.aula, cw - 8, (t) => medir(t, 7.5, false)), tam: 7.5, negrita: false, color: '#1d1d1b' });
      }
    },
    checklist() {
      const lado = Math.min(4.5 * MM, sep * 0.6);
      for (let y = area.y + sep; y <= area.y + area.h + 0.01; y += sep) {
        rect(area.x, y - lado - 1.5, lado, lado); linea(area.x + lado + 8, y, area.x + area.w, y);
      }
    },
    repaso() {
      const cols = [['Tema', 0.4], ['Repaso 1', 0.14], ['Repaso 2', 0.14], ['Repaso 3', 0.14], ['Lo domino', 0.18]];
      const cab = 18; let x = area.x; area.h -= 14; // la nota va dentro del margen
      for (const [t, f] of cols) { const w = area.w * f; rect(x, area.y, w, cab, { fondo: '#f1f0ec' }); texto(x + 5, area.y + 12, t, 9, { negrita: true }); x += w; }
      for (let y = area.y + cab + sep; y <= area.y + area.h + 0.01; y += sep) linea(area.x, y, area.x + area.w, y);
      x = area.x; for (const [, f] of cols) { linea(x, area.y + cab, x, area.y + area.h); x += area.w * f; } linea(area.x + area.w, area.y + cab, area.x + area.w, area.y + area.h);
      texto(area.x, area.y + area.h + 10, 'Repasa al día siguiente, a la semana y al mes: lo que se recuerda con esfuerzo se queda.', 7.5, { color: SUAVE });
    },
    portada() {
      rect(area.x, area.y, area.w, area.h, { grosor: g * 2 });
      const cx = area.x + area.w / 2; let y = area.y + area.h * 0.28;
      texto(cx, y, q.materia || 'Materia', 26, { negrita: true, alinear: 'centro' }); y += 40;
      const filas = [['Nombre', q.nombre], ['Universidad', q.universidad], ['Carrera', q.carrera], ['Profesor', ''], ['Sección', ''], ['Período', '']];
      const x1 = area.x + area.w * 0.15, x2 = area.x + area.w * 0.85;
      for (const [et, val] of filas) {
        y += 34; texto(x1, y, `${et}:`, 11, { color: SUAVE });
        const xv = x1 + medir(`${et}:`, 11) + 8;
        if (val) texto(xv, y - 1, val, 12); linea(xv, y + 3, x2, y + 3, { grosor: 0.5 });
      }
    },
    tarjetas() {
      const n = q.porHoja; const cols = 2, filas = n / 2; const w = area.w / cols, h = area.h / filas;
      for (let i = 0; i <= cols; i++) linea(area.x + i * w, area.y, area.x + i * w, area.y + area.h, { guiones: [4, 3], grosor: 0.5 });
      for (let j = 0; j <= filas; j++) linea(area.x, area.y + j * h, area.x + area.w, area.y + j * h, { guiones: [4, 3], grosor: 0.5 });
      for (let k = 0; k < n; k++) {
        const x = area.x + (k % cols) * w, y = area.y + Math.floor(k / cols) * h;
        texto(x + 8, y + 14, 'Pregunta', 7.5, { color: SUAVE });
        linea(x + 8, y + h / 2, x + w - 8, y + h / 2, { grosor: 0.3 });
        texto(x + 8, y + h / 2 + 12, 'Respuesta', 7.5, { color: SUAVE });
      }
    },
  };
  PL[q.plantilla]();
  return { W: c.W, H: c.H, figs: F };
}

function recortar(t, ancho, medir) { let s = String(t || ''); if (medir(s) <= ancho) return s; while (s.length > 1 && medir(s + '…') > ancho) s = s.slice(0, -1); return s + '…'; }

/** Nombre de archivo sugerido: «Hoja Cornell (Carta).pdf». */
export function nombreArchivo(q) { return `${plantilla(q.plantilla).nombre} (${PAPELES[q.papel].nombre}${q.orientacion === 'horizontal' ? ', horizontal' : ''}).pdf`; }
