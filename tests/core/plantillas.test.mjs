// Plantillas imprimibles (js/engines/plantillas/catalogo.js + js/engines/pdf/plantillas.js; CONTEXT §9.11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANTILLAS, MM, normalizarParams, caja, pagina, lunesDe, nombreArchivo } from '../../js/engines/plantillas/catalogo.js';
import { crearPlantillaPdf } from '../../js/engines/pdf/plantillas.js';
import { cargarPdfLib } from '../../js/engines/pdf/motores.js';

const cerca = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const lineasH = (figs) => figs.filter((f) => f.t === 'linea' && cerca(f.y1, f.y2) && f.x2 - f.x1 > 100).map((f) => f.y1);

test('catálogo completo (CONTEXT §9.11) y parámetros por defecto: Carta vertical, márgenes de 12 mm', () => {
  assert.deepEqual(PLANTILLAS.map((p) => p.id), ['rayada', 'cornell', 'cuadriculada', 'puntos', 'milimetrada', 'semanal', 'mensual', 'horario', 'checklist', 'repaso', 'portada', 'tarjetas']);
  const q = normalizarParams({});
  assert.equal(q.papel, 'carta'); assert.equal(q.orientacion, 'vertical'); assert.equal(q.margenMm, 12); assert.equal(q.paginas, 1);
  assert.equal(normalizarParams({ plantilla: 'mensual' }).orientacion, 'horizontal');
  assert.equal(normalizarParams({ plantilla: 'horario' }).horaDesde, 7, 'un valor ausente no es 0');
  assert.equal(normalizarParams({ paginas: 500, margenMm: 'x', sepMm: 2 }).paginas, 1);
  assert.equal(normalizarParams({ sepMm: '7,5' }).sepMm, 7.5);
});

test('medidas exactas: página, márgenes y margen de perforación (+10 mm a la izquierda; arriba en horizontal)', () => {
  const c = caja(normalizarParams({ papel: 'carta' })); assert.deepEqual([c.W, c.H], [612, 792]); assert.ok(cerca(c.x, 12 * MM) && cerca(c.y, 12 * MM));
  const p = caja(normalizarParams({ papel: 'a4', perforacion: true })); assert.deepEqual([p.W, p.H], [595.28, 841.89]); assert.ok(cerca(p.x, 22 * MM)); assert.ok(cerca(p.x + p.w, 595.28 - 12 * MM));
  const h = caja(normalizarParams({ papel: 'carta', orientacion: 'horizontal', perforacion: true })); assert.deepEqual([h.W, h.H], [792, 612]); assert.ok(cerca(h.y, 22 * MM) && cerca(h.x, 12 * MM));
});

test('rayada: la separación entre líneas es la pedida al centésimo de punto (8 mm y 7,1 mm)', () => {
  for (const sep of [8, 7.1]) {
    const ys = lineasH(pagina(normalizarParams({ plantilla: 'rayada', sepMm: sep, encabezado: false })).figs).sort((a, b) => a - b);
    assert.ok(ys.length > 25);
    for (let i = 1; i < ys.length; i++) assert.ok(cerca(ys[i] - ys[i - 1], sep * MM), `${ys[i] - ys[i - 1]} vs ${sep * MM}`);
    assert.ok(ys.at(-1) <= 792 - 12 * MM + 0.01, 'no pasa del margen inferior');
  }
});

test('cuadriculada de 5 mm y milimetrada: cuadros exactos y líneas de 5 y 10 mm más gruesas', () => {
  const v = pagina(normalizarParams({ plantilla: 'cuadriculada', sepMm: 5, encabezado: false })).figs.filter((f) => f.t === 'linea' && cerca(f.x1, f.x2)).map((f) => f.x1).sort((a, b) => a - b);
  for (let i = 1; i < v.length; i++) assert.ok(cerca(v[i] - v[i - 1], 5 * MM));
  const m = pagina(normalizarParams({ plantilla: 'milimetrada', encabezado: false })).figs.filter((f) => f.t === 'linea' && cerca(f.x1, f.x2));
  const gros = [...new Set(m.map((f) => f.grosor))].sort(); assert.deepEqual(gros, [0.2, 0.45, 0.8]);
  assert.ok(cerca(m[1].x1 - m[0].x1, MM));
  const gruesas = m.filter((f) => f.grosor === 0.8).map((f) => f.x1); for (let i = 1; i < gruesas.length; i++) assert.ok(cerca(gruesas[i] - gruesas[i - 1], 10 * MM));
  const medias = m.filter((f) => f.grosor === 0.45).map((f) => f.x1); assert.ok(medias.every((x) => gruesas.some((g) => cerca(Math.abs(x - g), 5 * MM))));
});

test('planificadores: semana desde el lunes y mes con sus días en la columna correcta', () => {
  assert.equal(lunesDe('2027-01-14').toISOString().slice(0, 10), '2027-01-11');
  const s = pagina(normalizarParams({ plantilla: 'semanal', semana: '2027-01-14' })).figs.filter((f) => f.t === 'texto').map((f) => f.texto);
  assert.ok(s.includes('Semana del 11 de enero de 2027')); assert.ok(s.includes('Lunes 11') && s.includes('Domingo 17'));
  // Febrero de 2027 empieza en lunes y tiene 28 días: 4 semanas.
  const f = pagina(normalizarParams({ plantilla: 'mensual', mes: 2, anio: 2027 }));
  const textos = f.figs.filter((x) => x.t === 'texto');
  assert.ok(textos.some((t) => t.texto === 'Febrero 2027'));
  const d1 = textos.find((t) => t.texto === '1'), lunes = textos.find((t) => t.texto === 'Lunes'); assert.ok(d1.x < lunes.x, 'el 1 cae en lunes');
  assert.equal(textos.filter((t) => /^\d+$/.test(t.texto)).length, 28);
  assert.equal(f.figs.filter((x) => x.t === 'rect').length, 28);
});

test('horario en blanco: franja de horas, sábado opcional y clases del horario fijado en su sitio', () => {
  const q = normalizarParams({ plantilla: 'horario', horaDesde: 7, horaHasta: 21, sabado: false });
  const sin = pagina(q).figs; assert.ok(!sin.some((f) => f.texto === 'Sábado')); assert.equal(sin.filter((f) => f.t === 'texto' && /^\d+:00$/.test(f.texto)).length, 14);
  const con = pagina(q, { horario: [{ dia: 2, ini: 600, fin: 720, materia: 'Física I', aula: 'L-3' }, { dia: 6, ini: 600, fin: 660, materia: 'Fuera' }] }).figs;
  assert.ok(con.some((f) => f.texto === 'Física I') && con.some((f) => f.texto === 'L-3')); assert.ok(!con.some((f) => f.texto === 'Fuera'), 'el sábado no se muestra');
});

test('encabezado desde el perfil, portada con los datos y nombre de archivo', () => {
  const r = pagina(normalizarParams({ plantilla: 'rayada', nombre: 'Ana Pérez', materia: 'Biología' })).figs.filter((f) => f.t === 'texto').map((f) => f.texto);
  assert.ok(r.includes('Ana Pérez · Biología') && r.includes('Fecha:'));
  const v = pagina(normalizarParams({ plantilla: 'rayada' })).figs.filter((f) => f.t === 'texto').map((f) => f.texto); assert.ok(v.includes('Nombre:'));
  const p = pagina(normalizarParams({ plantilla: 'portada', materia: 'Biología', nombre: 'Ana Pérez', universidad: 'UASD' })).figs.filter((f) => f.t === 'texto').map((f) => f.texto);
  assert.ok(p.includes('Biología') && p.includes('Ana Pérez') && p.includes('UASD') && p.includes('Período:'));
  assert.equal(nombreArchivo(normalizarParams({ plantilla: 'mensual', papel: 'a4' })), 'Planificador mensual (A4, horizontal).pdf');
});

test('PDF: todas las plantillas abren, con el tamaño de página exacto; 30 páginas pesan casi lo que una', async () => {
  const L = await cargarPdfLib();
  for (const t of PLANTILLAS) {
    const q = normalizarParams({ plantilla: t.id, papel: 'a4' }); const b = await crearPlantillaPdf(q);
    const d = await L.PDFDocument.load(b); const { width, height } = d.getPage(0).getSize();
    assert.deepEqual([width, height].map((x) => Math.round(x * 100) / 100), q.orientacion === 'horizontal' ? [841.89, 595.28] : [595.28, 841.89], t.id);
    assert.ok(b.length < 40000, `${t.id}: ${b.length} B`);
  }
  const una = (await crearPlantillaPdf(normalizarParams({ plantilla: 'cuadriculada' }))).length;
  const treinta = await crearPlantillaPdf(normalizarParams({ plantilla: 'cuadriculada', paginas: 30 }));
  assert.equal((await L.PDFDocument.load(treinta)).getPageCount(), 30);
  assert.ok(treinta.length < una + 30 * 400, `${una} B → ${treinta.length} B`);
});
