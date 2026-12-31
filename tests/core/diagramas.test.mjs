// Diagramas desde texto (js/engines/diagramas/*; CONTEXT §9.13, ADR-020).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerFlujo, maquetarFlujo } from '../../js/engines/diagramas/flujo.js';
import { leerMapa } from '../../js/engines/diagramas/mapa.js';
import { leerLinea } from '../../js/engines/diagramas/linea.js';
import { crearDiagrama, EJEMPLOS, MODOS } from '../../js/engines/diagramas/index.js';
import { aSvg, rutaRect } from '../../js/engines/diagramas/dibujo.js';
import { medir, partirLineas, paraPdf } from '../../js/engines/comun/helvetica.js';
import { crearDiagramaPdf } from '../../js/engines/pdf/diagrama.js';
import { cargarPdfLib } from '../../js/engines/pdf/motores.js';

test('flujo: sintaxis de Mermaid (formas, etiquetas, estilos, cadenas) y texto llano', () => {
  const g = leerFlujo('flowchart LR\nA([Inicio]) --> B{"¿Hay datos?"}\nB -->|Sí| C[Procesar] --> D((Fin))\nB -- No --> E[/Pedir datos/]\nE -.-> B\nC ==> D\nD --- A %% comentario');
  assert.equal(g.direccion, 'LR'); assert.deepEqual(g.errores, []);
  assert.deepEqual(g.nodos.map((n) => [n.id, n.forma, n.texto]), [['A', 'estadio', 'Inicio'], ['B', 'rombo', '¿Hay datos?'], ['C', 'caja', 'Procesar'], ['D', 'circulo', 'Fin'], ['E', 'datos', 'Pedir datos']]);
  assert.deepEqual(g.aristas.map((e) => `${e.de}>${e.a}:${e.estilo}:${e.texto}`), ['A>B:normal:', 'B>C:normal:Sí', 'C>D:normal:', 'B>E:normal:No', 'E>B:punteada:', 'C>D:gruesa:', 'D>A:linea:']);
  const llano = leerFlujo('dirección: vertical\nInicio -> Leer los datos -> ¿Son válidos?\n¿Son válidos? -> Fin');
  assert.equal(llano.direccion, 'TD'); assert.equal(llano.nodos.length, 4); assert.equal(llano.nodos[2].forma, 'rombo', 'una pregunta es un rombo');
  assert.equal(leerFlujo('A[Hola] --> ').errores.length, 1); assert.match(leerFlujo('subgraph X').errores[0].texto, /no se admite/);
});

test('flujo: maqueta por capas sin solapes, ciclos y aristas largas', () => {
  const g = leerFlujo(EJEMPLOS.flujo[0].texto); const m = maquetarFlujo(g);
  assert.equal(m.nodos, 8); assert.equal(m.aristas, 9);
  // Cada nodo es una figura de caja/rombo/elipse/ruta con texto; ninguna caja se solapa con otra.
  const cajas = m.figs.filter((f) => f.t === 'rect' && f.fondo !== '#ffffff');
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const a = cajas[i], b = cajas[j]; const solapa = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; assert.ok(!solapa, `${i} y ${j} se solapan`);
  }
  assert.ok(m.figs.every((f) => f.t !== 'texto' || (f.x >= 0 && f.x <= m.W && f.y >= 0 && f.y <= m.H)), 'todo el texto cabe');
  // Un ciclo puro no se cuelga.
  assert.ok(maquetarFlujo(leerFlujo('A --> B\nB --> C\nC --> A\nA --> A')).W > 0);
});

test('aceptación: 30 nodos se maquetan y exportan a SVG y PDF sin errores (y deprisa)', async () => {
  const lineas = []; for (let i = 1; i < 30; i++) lineas.push(`N${Math.floor((i - 1) / 2)}[Paso ${Math.floor((i - 1) / 2)}] --> N${i}[Paso número ${i}]`);
  lineas.push('N29 --> N3', 'N14 -.-> N0');
  const t0 = performance.now(); const m = crearDiagrama('flujo', lineas.join('\n')); const ms = performance.now() - t0;
  assert.equal(m.nodos, 30); assert.deepEqual(m.errores, []); assert.ok(ms < 200, `${ms} ms`);
  const svg = aSvg(m); assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/); assert.ok(!/foreignObject/.test(svg));
  const L = await cargarPdfLib(); const pdf = await crearDiagramaPdf(m); const d = await L.PDFDocument.load(pdf);
  assert.equal(d.getPageCount(), 1); assert.ok(pdf.length < 30000, `${pdf.length} B`);
  const carta = await L.PDFDocument.load(await crearDiagramaPdf(m, { papel: 'carta' })); const s = carta.getPage(0).getSize();
  assert.deepEqual([s.width, s.height].sort((a, b) => a - b), [612, 792]);
});

test('mapa: títulos y listas con sangría; varios «#» son ramas del centro', () => {
  const m = leerMapa('# Centro\n## Rama A\n- a1\n  - a1.1\n- a2\n## Rama B\n1. b1\n# Otra raíz');
  assert.equal(m.raiz.texto, 'Centro'); assert.deepEqual(m.raiz.hijos.map((h) => h.texto), ['Rama A', 'Rama B', 'Otra raíz']);
  assert.deepEqual(m.raiz.hijos[0].hijos.map((h) => h.texto), ['a1', 'a2']); assert.equal(m.raiz.hijos[0].hijos[0].hijos[0].texto, 'a1.1');
  const sinTitulo = leerMapa('Examen\n- **Temas**\n  - Unidad 1\n- Práctica'); assert.equal(sinTitulo.raiz.texto, 'Examen'); assert.deepEqual(sinTitulo.raiz.hijos.map((h) => h.texto), ['Temas', 'Práctica']);
  const d = crearDiagrama('mapa', EJEMPLOS.mapa[0].texto); assert.equal(d.nodos, 18);
});

test('línea de tiempo: separadores, fecha suelta, descripción con sangría y errores con número de línea', () => {
  const l = leerLinea('# Historia\n1492: Llegada de Colón\n27 de febrero de 1844 — Independencia | En la Puerta del Conde\n1863 Restauración\n  Guerra contra España.\nsin fecha aquí');
  assert.equal(l.titulo, 'Historia');
  assert.deepEqual(l.hitos.map((h) => [h.fecha, h.titulo, h.descripcion]), [['1492', 'Llegada de Colón', ''], ['27 de febrero de 1844', 'Independencia', 'En la Puerta del Conde'], ['1863', 'Restauración', 'Guerra contra España.']]);
  assert.equal(l.errores.length, 1); assert.equal(l.errores[0].linea, 6);
});

test('Helvetica: métricas, partir líneas y texto apto para el PDF', () => {
  assert.ok(Math.abs(medir('Hola mundo', 16) - 86.26) < 0.1); assert.ok(medir('Hola', 16, true) > medir('Hola', 16));
  assert.deepEqual(partirLineas('¿El estudiante entregó la tarea a tiempo?', 14, 120), ['¿El estudiante', 'entregó la tarea a', 'tiempo?']);
  assert.equal(paraPdf('¿Promedio ≥ 70? → sí ñ 😀'), '¿Promedio >= 70? -> sí ñ ?');
});

test('cada ejemplo de cada modo se dibuja sin errores; SVG escapado y con título; el tema viaja con la maqueta', () => {
  assert.deepEqual(MODOS.map((m) => m.id), ['flujo', 'mapa', 'linea']);
  for (const [modo, lista] of Object.entries(EJEMPLOS)) for (const e of lista) {
    const m = crearDiagrama(modo, e.texto, { tema: 'oscuro' }); assert.deepEqual(m.errores, [], `${modo}: ${e.nombre}`); assert.equal(m.tema, 'oscuro');
    const svg = aSvg(m, { titulo: `${e.nombre} <b>` }); assert.match(svg, /<title>[^<]+ &lt;b&gt;<\/title>/); assert.match(svg, /fill="#1f1f1d"/);
  }
  assert.equal(rutaRect(0, 0, 10, 10, 0), 'M0 0H10V10H0Z');
  assert.match(crearDiagrama('flujo', 'x'.repeat(100_001)).errores[0].texto, /demasiado largo/);
});
