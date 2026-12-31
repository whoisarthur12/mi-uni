// Armador de horarios (js/engines/horario/*; CONTEXT §9.10, INSTRUCTIONS 5.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aMinutos, aHora, horaCorta, normalizar, chocan, revisarDatos, leerBloques, vacio } from '../../js/engines/horario/modelo.js';
import { generar, cifras, puntuar, bloquesDe } from '../../js/engines/horario/generar.js';
import { crearIcs, plegar, escapar, primeraFecha } from '../../js/engines/horario/ics.js';
import { maqueta, figuras, lineas } from '../../js/engines/horario/maqueta.js';
import { crearHorarioPdf } from '../../js/engines/pdf/horario.js';

const sec = (id, profesor, ...bloques) => ({ id, nombre: id, profesor, bloques: bloques.map(([dia, ini, fin, aula = '']) => ({ dia, ini: aMinutos(ini), fin: aMinutos(fin), aula })) });

test('horas: lectura flexible, formato y choques (terminar 10:00 y empezar 10:00 no choca)', () => {
  assert.deepEqual(['8:00', '08:30', '8', '14.30', '2:30 pm', '12 am', '12:15 p.m.', '24:00', '25:00', '8:75', ''].map(aMinutos), [480, 510, 480, 870, 870, 0, 735, 1440, null, null, null]);
  assert.equal(aHora(510), '08:30'); assert.equal(horaCorta(780), '13:00');
  assert.ok(chocan({ dia: 1, ini: 480, fin: 600 }, { dia: 1, ini: 540, fin: 660 }));
  assert.ok(!chocan({ dia: 1, ini: 480, fin: 600 }, { dia: 1, ini: 600, fin: 660 }));
  assert.ok(!chocan({ dia: 1, ini: 480, fin: 600 }, { dia: 2, ini: 480, fin: 600 }));
});

test('leer horas escritas a mano: «Lu Mi 8:00-9:30 A-204», «LuMiVi 8-10», «martes y jueves 2 pm a 4 pm, aula B2»', () => {
  const r = leerBloques('Lu Mi 8:00-9:30 A-204; LuMiVi 8-10\nmartes y jueves 2 pm a 4 pm, aula B2\nSá 7:00-12:00\nhola 8-9\nLu 10-9');
  assert.deepEqual(r.bloques.map((b) => `${b.dia}|${b.ini}|${b.fin}|${b.aula}`), ['1|480|570|A-204', '3|480|570|A-204', '1|480|600|', '3|480|600|', '5|480|600|', '2|840|960|B2', '4|840|960|B2', '6|420|720|']);
  assert.equal(r.errores.length, 2);
});

test('normalizar: descarta lo inválido, asigna colores y conserva la sección fijada si existe', () => {
  const n = normalizar({ materias: [{ id: 'm1', nombre: '  Cálculo II ', secciones: [{ id: 's1', bloques: [{ dia: 1, ini: '8:00', fin: '10:00' }, { dia: 9, ini: 1, fin: 2 }, { dia: 2, ini: '10:00', fin: '9:00' }] }] }, { nombre: '' }, { id: 'm1', nombre: 'Física' }],
    prefs: { evitarDias: [5, '5', 8], desde: '7:00' }, semestre: { inicio: '2027-01-11', fin: '2027-02-30' }, fijada: { m1: 's1', mX: 'sY' } });
  assert.equal(n.materias.length, 2); assert.equal(n.materias[0].nombre, 'Cálculo II'); assert.notEqual(n.materias[1].id, 'm1');
  assert.deepEqual(n.materias[0].secciones[0].bloques, [{ dia: 1, ini: 480, fin: 600, aula: '' }]);
  assert.equal(n.materias[0].secciones[0].nombre, '01'); assert.ok(n.materias[0].color && n.materias[1].color !== n.materias[0].color);
  assert.deepEqual(n.prefs.evitarDias, [5]); assert.equal(n.prefs.desde, 420);
  assert.deepEqual(n.semestre, { inicio: '2027-01-11', fin: '' }); assert.deepEqual(n.fijada, { m1: 's1' });
  assert.deepEqual(normalizar(null), vacio());
  assert.deepEqual(revisarDatos([{ nombre: 'A', secciones: [] }, { nombre: 'B', secciones: [{ nombre: '01', bloques: [] }] }]), ['«A» no tiene secciones.', '«B», sección 01: no tiene horas.']);
});

// 6 materias × 3 secciones (729 combinaciones): las de la mañana, la tarde y una que choca con todo de lunes.
function seisPorTres() {
  const dias = [[1, 3], [2, 4], [1, 3], [2, 4], [5], [6]];
  const horas = [['8:00', '10:00'], ['10:00', '12:00'], ['14:00', '16:00']];
  return dias.map((ds, i) => ({ id: `m${i}`, nombre: `Materia ${i}`, secciones: horas.map(([a, b], k) => sec(`m${i}s${k}`, `Prof ${i}${k}`, ...ds.map((d) => [d, a, b]))) }));
}

test('aceptación: 6 materias × 3 secciones → opciones sin choques en < 1 s, ordenadas', () => {
  const ms = seisPorTres(); const t0 = Date.now(); const r = generar(ms, { huecos: true }); const t = Date.now() - t0;
  assert.ok(t < 1000, `${t} ms`); assert.ok(!r.truncado);
  // m0/m2 comparten días (Lu-Mi) y m1/m3 (Ma-Ju): cada par necesita horas distintas → 3·2 · 3·2 · 3 · 3 = 324.
  assert.equal(r.total, 324); assert.equal(r.opciones.length, 200);
  for (const op of r.opciones) {
    const bs = bloquesDe(ms, op.secciones);
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) assert.ok(!chocan(bs[i], bs[j]), 'sin choques');
  }
  for (let i = 1; i < r.opciones.length; i++) assert.ok(r.opciones[i].puntos >= r.opciones[i - 1].puntos, 'orden');
  assert.equal(r.opciones[0].cifras.huecos, 0, 'la mejor no deja huecos');
});

test('preferencias: evitar viernes, no antes de las 10, profesor preferido y sección fijada', () => {
  const ms = [{ id: 'a', nombre: 'A', secciones: [sec('a1', 'Pérez', [5, '8:00', '10:00']), sec('a2', 'Gómez', [1, '10:00', '12:00']), sec('a3', 'Ruiz', [2, '10:00', '12:00'])] }];
  assert.equal(generar(ms, { evitarDias: [5] }).opciones.at(-1).secciones.a, 'a1', 'viernes al final');
  assert.equal(generar(ms, { desde: 600 }).opciones.at(-1).secciones.a, 'a1', 'antes de las 10 al final');
  assert.equal(generar(ms, { profesores: ['Ruiz'] }).opciones[0].secciones.a, 'a3');
  const f = generar(ms, {}, { fijadas: { a: 'a2' } }); assert.equal(f.total, 1); assert.equal(f.opciones[0].secciones.a, 'a2');
  // Compactar: dos materias el mismo día ganan a dos días distintos.
  const ms2 = [{ id: 'x', nombre: 'X', secciones: [sec('x1', '', [1, '8:00', '10:00'])] }, { id: 'y', nombre: 'Y', secciones: [sec('y1', '', [2, '8:00', '10:00']), sec('y2', '', [1, '10:00', '12:00'])] }];
  assert.equal(generar(ms2, { compactar: true }).opciones[0].secciones.y, 'y2');
  const c = cifras(bloquesDe(ms2, { x: 'x1', y: 'y1' }), {}); assert.equal(c.dias, 2); assert.equal(puntuar(c, { compactar: true, huecos: true }), 180);
});

test('sin solución, sin secciones y tope de trabajo con aviso (truncado)', () => {
  const choque = [{ id: 'a', secciones: [sec('a1', '', [1, '8:00', '10:00'])] }, { id: 'b', secciones: [sec('b1', '', [1, '9:00', '11:00'])] }];
  assert.equal(generar(choque, {}).total, 0);
  assert.deepEqual(generar([{ id: 'a', secciones: [] }], {}).sinSecciones, ['a']);
  const muchas = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, secciones: Array.from({ length: 8 }, (_, k) => sec(`m${i}s${k}`, '', [((i + k) % 6) + 1, `${7 + i}:00`, `${7 + i}:50`])) }));
  const t0 = Date.now(); const r = generar(muchas, {}, { maxNodos: 200000 });
  assert.ok(r.truncado); assert.ok(r.opciones.length > 0); assert.ok(Date.now() - t0 < 3000);
});

test('.ics (RFC 5545): zona America/Santo_Domingo, semanal hasta el fin del semestre, escapado y plegado', () => {
  const ms = [{ id: 'm1', nombre: 'Cálculo II, grupo; especial', codigo: 'MAT-201', color: 'azul', secciones: [sec('s1', 'Dra. Peña', [1, '8:00', '9:30', 'A-204'], [3, '8:00', '9:30', 'A-204'])] }];
  const bs = bloquesDe(ms, { m1: 's1' });
  const ics = crearIcs(bs, { inicio: '2027-01-13', fin: '2027-04-30' }, { ahora: new Date('2027-01-01T12:00:00Z'), nombre: 'Horario 2027-1' });
  assert.ok(ics.endsWith('\r\n')); assert.ok(!/[^\r]\n/.test(ics), 'solo CRLF');
  for (const l of ics.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l);
  const d = ics.replace(/\r\n /g, '');
  assert.match(d, /BEGIN:VTIMEZONE\r\nTZID:America\/Santo_Domingo\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0400/);
  // El 13-ene-2027 es miércoles: el lunes empieza el 18 y el miércoles el mismo 13.
  assert.match(d, /DTSTART;TZID=America\/Santo_Domingo:20270118T080000\r\nDTEND;TZID=America\/Santo_Domingo:20270118T093000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270501T035959Z/);
  assert.match(d, /DTSTART;TZID=America\/Santo_Domingo:20270113T080000/);
  assert.match(d, /SUMMARY:Cálculo II\\, grupo\\; especial \(MAT-201\)/); assert.match(d, /LOCATION:A-204/); assert.match(d, /DESCRIPTION:Sección s1\\nProfesor: Dra. Peña/);
  assert.equal((d.match(/BEGIN:VEVENT/g) || []).length, 2); assert.match(d, /DTSTAMP:20270101T120000Z/);
  assert.equal(primeraFecha('2027-01-13', 3), '2027-01-13'); assert.equal(primeraFecha('2027-01-13', 2), '2027-01-19');
  assert.equal(escapar('a\\b;c,d\ne'), 'a\\\\b\\;c\\,d\\ne');
  const larga = plegar(`SUMMARY:${'ñ'.repeat(60)}`); assert.ok(larga.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)); assert.equal(larga.replace(/\r\n /g, ''), `SUMMARY:${'ñ'.repeat(60)}`);
  assert.throws(() => crearIcs(bs, { inicio: '', fin: '' }), /fechas/); assert.throws(() => crearIcs(bs, { inicio: '2027-05-01', fin: '2027-04-01' }), /antes/);
});

test('maqueta, figuras y PDF de una página (vectorial, liviano)', async () => {
  const ms = seisPorTres(); const op = generar(ms, {}).opciones[0];
  const bs = bloquesDe(ms, op.secciones).map((b) => ({ ...b, color: 'verde' }));
  const m = maqueta(bs); assert.deepEqual(m.dias, [1, 2, 3, 4, 5, 6]); assert.equal(m.desde, 480); assert.ok(m.hasta >= 600);
  const medir = (t, tam) => t.length * tam * 0.55;
  const F = figuras(m, { ancho: 700, alto: 500, medir, titulo: 'Horario' });
  assert.equal(F.filter((f) => f.t === 'rect').length, bs.length * 2);
  assert.ok(F.every((f) => f.t !== 'texto' || (f.x >= -1 && f.x <= 701)));
  assert.deepEqual(lineas('Introducción a la Programación', 60, (t) => t.length * 5, 2), ['Introducción', 'a la…']);
  const pdf = await crearHorarioPdf(bs, { titulo: 'Horario — semestre 2027-1', pie: 'Hecho con Mi Uni' });
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), '%PDF-'); assert.ok(pdf.length < 30000, `${pdf.length} B`);
});
