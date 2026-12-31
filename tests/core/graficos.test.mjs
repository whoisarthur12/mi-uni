// Gráficos (js/engines/graficos/*; CONTEXT §9.12, ADR-019).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTabla, columnas, aNumero, detectarDecimal, separador, partir } from '../../js/engines/graficos/datos.js';
import { grafico, TIPOS, marcas, formato, cajas, claro, PALETAS } from '../../js/engines/graficos/svg.js';

const EXCEL_ES = 'Mes\tVentas\tGastos\nEnero\t1.234,56\t980,5\nFebrero\t2.100,00\t1.050,25\nMarzo\t1.875,3\t990\n';

test('separador de columnas y comillas de CSV', () => {
  assert.equal(separador('a\tb\n1\t2'), '\t'); assert.equal(separador('a;b\n1,5;2'), ';'); assert.equal(separador('a,b\n1,2'), ',');
  assert.deepEqual(partir('n,t\n"López, Ana","dijo ""hola"""\n', ','), [['n', 't'], ['López, Ana', 'dijo "hola"']]);
  assert.deepEqual(partir('a\tb\r\n1\t2\r\n\r\n', '\t'), [['a', 'b'], ['1', '2']]);
});

test('aceptación: tabla de Excel en español (coma decimal y punto de miles) → números correctos', () => {
  const t = leerTabla(EXCEL_ES);
  assert.equal(t.formato, 'tsv'); assert.equal(t.decimal, ','); assert.equal(t.decimalSeguro, true);
  const c = columnas(t.filas, { decimal: t.decimal });
  assert.equal(c.encabezados, true); assert.deepEqual(c.columnas.map((x) => [x.nombre, x.tipo]), [['Mes', 'texto'], ['Ventas', 'numero'], ['Gastos', 'numero']]);
  assert.deepEqual(c.columnas[1].valores, [1234.56, 2100, 1875.3]); assert.deepEqual(c.columnas[2].valores, [980.5, 1050.25, 990]);
  // Si se confirma el otro separador, los números cambian (por eso se pregunta).
  assert.deepEqual(columnas(t.filas, { decimal: '.' }).columnas[2].valores, [9805, 1.05025, 990]);
});

test('separador decimal: inglés seguro, casos ambiguos y monedas/porcentajes', () => {
  const us = leerTabla('Year,Value\n2020,"1,500.5"\n2021,"2,000.25"'); assert.equal(us.decimal, '.'); assert.equal(us.decimalSeguro, true);
  assert.deepEqual(columnas(us.filas, { decimal: '.' }).columnas[1].valores, [1500.5, 2000.25]);
  const amb = detectarDecimal(['1,500', '2,300']); assert.equal(amb.seguro, false); assert.equal(amb.decimal, '.', '«1,500» parece miles');
  assert.equal(aNumero('RD$ 1.500,75', ','), 1500.75); assert.equal(aNumero('45 %', ','), 45); assert.equal(aNumero('−3,5', ','), -3.5);
  assert.ok(Number.isNaN(aNumero('Enero', ','))); assert.ok(Number.isNaN(aNumero('1.2.3', '.')));
});

test('JSON (lista de objetos y de listas) y tablas sin encabezado', () => {
  const j = leerTabla('[{"x":"A","y":3},{"x":"B","y":4.5}]'); assert.equal(j.formato, 'json');
  assert.deepEqual(columnas(j.filas, { decimal: j.decimal }).columnas[1].valores, [3, 4.5]);
  const l = leerTabla('{"datos":[["a",1],["b",2]]}'); assert.deepEqual(l.filas, [['a', '1'], ['b', '2']]);
  const sin = columnas(leerTabla('1\t2\n3\t4').filas, { decimal: '.' }); assert.equal(sin.encabezados, false); assert.equal(sin.columnas[0].nombre, 'Columna 1'); assert.equal(sin.n, 2);
  assert.throws(() => leerTabla('   '), { code: 'VACIO' });
});

test('marcas «bonitas», formato español y cajas del histograma', () => {
  assert.deepEqual(marcas(0, 2900, 5).lista, [0, 1000, 2000, 3000]); assert.deepEqual(marcas(0, 2900, 8).lista, [0, 500, 1000, 1500, 2000, 2500, 3000]);
  assert.deepEqual(marcas(-0.3, 0.7, 5).lista, [-0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8]);
  assert.equal(formato(1234567.891, ','), '1.234.568'); assert.equal(formato(1234.5, ',', 2), '1.234,5'); assert.equal(formato(1234.5, '.', 2), '1,234.5'); assert.equal(formato(-2.25, ','), '−2,25');
  const c = cajas([1, 2, 2, 3, 3, 3, 4, 4, 5, 10]); assert.equal(c.reduce((a, b) => a + b.n, 0), 10); assert.ok(c.every((x, i) => i === 0 || x.desde === c[i - 1].hasta));
});

test('cada tipo produce un SVG válido, con título accesible y sin texto sin escapar', () => {
  const series = [{ nombre: 'Ventas <2026>', valores: [1234.56, 2100, 1875.3] }, { nombre: 'Gastos & otros', valores: [980.5, 1050.25, 990] }];
  for (const t of TIPOS) {
    const r = grafico({ tipo: t.id, categorias: t.id === 'dispersion' ? [1, 2, 3] : ['Enero', 'Febrero', 'Marzo'], series, titulo: 'Semestre "A"', ejeX: 'Mes', ejeY: 'RD$', etiquetas: true });
    assert.match(r.svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="960" height="600"/, t.id);
    assert.match(r.svg, /<title>[^<]+: Semestre &quot;A&quot;<\/title>/);
    assert.ok(!/<2026>|& otros/.test(r.svg), 'se escapa el texto');
    assert.ok(r.svg.length < 20000, `${t.id}: ${r.svg.length}`);
  }
  const barras = grafico({ tipo: 'barras', categorias: ['a', 'b'], series: [{ nombre: 's', valores: [1, 2] }], etiquetas: false });
  assert.equal((barras.svg.match(/<rect /g) || []).length, 1 + 2, 'fondo + 2 barras');
  assert.ok(!/<rect width="960"/.test(grafico({ tipo: 'barras', categorias: ['a'], series: [{ nombre: 's', valores: [1] }], fondo: null }).svg), 'fondo transparente');
});

test('el formato de las etiquetas sigue el separador elegido; avisos de límites; errores claros', () => {
  const es = grafico({ tipo: 'barras', categorias: ['a'], series: [{ nombre: 's', valores: [1234.5] }], etiquetas: true, decimal: ',' }).svg;
  assert.match(es, />1\.235</); assert.match(grafico({ tipo: 'barras', categorias: ['a'], series: [{ nombre: 's', valores: [1234.5] }], etiquetas: true, decimal: '.' }).svg, />1,235</);
  const muchos = Array.from({ length: 5000 }, (_, i) => i);
  const l = grafico({ tipo: 'lineas', categorias: muchos, series: [{ nombre: 's', valores: muchos.map(Math.sqrt) }] });
  assert.match(l.avisos[0], /1 de cada 3/);
  assert.match(grafico({ tipo: 'barras', categorias: muchos.slice(0, 300), series: [{ nombre: 's', valores: muchos.slice(0, 300) }] }).avisos[0], /primeras 200/);
  assert.throws(() => grafico({ tipo: 'barras', categorias: [], series: [] }), { code: 'SIN_SERIES' });
  assert.throws(() => grafico({ tipo: 'dispersion', categorias: ['a', 'b'], series: [{ nombre: 's', valores: [1, 2] }] }), { code: 'X_NO_NUMERICA' });
  assert.throws(() => grafico({ tipo: 'circular', categorias: ['a'], series: [{ nombre: 's', valores: [-1] }] }), { code: 'SIN_VALORES' });
});

test('paletas aptas para daltonismo: 8 colores distintos y el texto sobre cada uno se elige por contraste', () => {
  for (const p of Object.values(PALETAS)) { assert.equal(new Set(p.colores).size, 8); for (const c of p.colores) assert.equal(typeof claro(c), 'boolean'); }
  assert.equal(claro('#ffffff'), true); assert.equal(claro('#0072B2'), false);
});
