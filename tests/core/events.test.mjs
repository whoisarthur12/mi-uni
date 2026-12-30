// Bus de eventos (CONTEXT §8.7, ADR-014): catálogo, payload solo con IDs y bajas automáticas al desmontar.
// Uso: node --test tests/core/events.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, motivoRechazo, eventoDeRecurso } from '../../js/core/events-modelo.js';
import { publicar, suscribir, crearCanal } from '../../js/core/events.js';

const UUID = '3f2b6c1e-9a4d-4b7e-8c21-0d5e6f7a8b9c';
console.error = () => {}; // los rechazos se registran en consola: aquí no hacen falta

test('el catálogo es el de CONTEXT §8.7 y sigue el formato dominio:accion', () => {
  assert.deepEqual(Object.keys(CATALOGO).sort(), ['curso:cambiado', 'documento:generado', 'documento:importado', 'grafico:generado', 'horario:fijado',
    'perfil:actualizado', 'proyecto:creado', 'proyecto:exportado', 'referencia:actualizada', 'referencia:añadida']);
  for (const k of Object.keys(CATALOGO)) assert.match(k, /^\p{Ll}+:\p{Ll}+$/u);
});

test('payload válido: identificadores, números, booleanos y origen', () => {
  assert.equal(motivoRechazo('documento:generado', { proyectoId: UUID, recursoId: UUID, tipo: 'documento', bytes: 4_700_000, origen: 'compresor' }), null);
  assert.equal(motivoRechazo('perfil:actualizado', {}), null);
  assert.equal(motivoRechazo('proyecto:creado', { proyectoId: UUID, origen: undefined }), null);
});

test('rechaza contenido, nombres de archivo y campos fuera del contrato', () => {
  assert.match(motivoRechazo('documento:generado', { proyectoId: UUID, nombre: 'tesis.pdf' }), /«nombre» no está permitido/);
  assert.match(motivoRechazo('documento:generado', { proyectoId: 'Mi tesis final.pdf' }), /identificador/);
  assert.match(motivoRechazo('documento:generado', { bytes: new Uint8Array(3) }), /identificador, un número/);
  assert.match(motivoRechazo('documento:generado', { bytes: Infinity }), /finito/);
  assert.match(motivoRechazo('perfil:actualizado', { nombre: 'Ana' }), /no está permitido/);
  assert.match(motivoRechazo('perfil:cambiado', {}), /no está en el catálogo/);
  assert.match(motivoRechazo('proyecto:creado', [UUID]), /objeto/);
  assert.match(motivoRechazo('proyecto:creado', new Map()), /plano/);
});

test('publicar entrega a los suscritos un payload congelado; un payload inválido no se entrega', () => {
  const vistos = [];
  const baja = suscribir('proyecto:creado', (d) => vistos.push(d));
  assert.equal(publicar('proyecto:creado', { proyectoId: UUID }), true);
  assert.equal(publicar('proyecto:creado', { proyectoId: UUID, nombre: 'Tesis' }), false);
  baja();
  publicar('proyecto:creado', { proyectoId: UUID });
  assert.equal(vistos.length, 1);
  assert.ok(Object.isFrozen(vistos[0]));
  assert.throws(() => suscribir('no:existe', () => {}), /catálogo/);
});

test('un oyente que lanza no rompe a los demás ni a quien publica', () => {
  let otro = 0;
  const b1 = suscribir('curso:cambiado', () => { throw new Error('fallo'); });
  const b2 = suscribir('curso:cambiado', () => { otro++; });
  assert.equal(publicar('curso:cambiado', { cursoId: 'mat-101' }), true);
  b1(); b2();
  assert.equal(otro, 1);
});

test('canal de módulo: añade origen y cerrar() cancela todas sus suscripciones', () => {
  const canal = crearCanal('compresor');
  const vistos = [];
  canal.suscribir('documento:generado', (d) => vistos.push(d));
  const baja = canal.suscribir('documento:importado', () => vistos.push('x'));
  assert.equal(canal.suscripciones, 2);
  baja(); assert.equal(canal.suscripciones, 1);
  canal.publicar('documento:generado', { proyectoId: UUID });
  assert.equal(vistos[0].origen, 'compresor');
  canal.cerrar();
  assert.equal(canal.suscripciones, 0);
  publicar('documento:generado', { proyectoId: UUID });
  assert.equal(vistos.length, 1);
  assert.throws(() => canal.suscribir('documento:generado', () => {}), /cerró/);
});

test('evento según el recurso guardado: generado (con origen) o importado (sin origen)', () => {
  assert.equal(eventoDeRecurso('documento', 'compresor'), 'documento:generado');
  assert.equal(eventoDeRecurso('documento'), 'documento:importado');
  assert.equal(eventoDeRecurso('referencia', 'citas'), 'referencia:añadida');
  assert.equal(eventoDeRecurso('nota', 'contador'), null);
});
