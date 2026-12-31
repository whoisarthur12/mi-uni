// Corrector (js/engines/text/ortografia.js + nspell 2.1.5 + es_DO 2.9; CONTEXT §9.7, ADR-018).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import nspell from '../../js/vendor/nspell-2.1.5/nspell.mjs';
import { DOMINICANISMOS, palabrasARevisar, revisar, ordenarSugerencias, sonido, avisosConfusion, leerDiccionario, escribirDiccionario } from '../../js/engines/text/ortografia.js';
import { normalizar, aplicarCambio, POR_DEFECTO } from '../../js/core/ajustes-modelo.js';

const D = new URL('../../js/vendor/rla-es-2.9-es_DO/', import.meta.url);
const t0 = Date.now();
const sp = nspell({ aff: readFileSync(new URL('es_DO.aff', D), 'utf8'), dic: readFileSync(new URL('es_DO.dic', D), 'utf8') });
const msCarga = Date.now() - t0;
for (const w of DOMINICANISMOS) sp.add(w);

test('carga el diccionario es_DO en menos de 3 s (Node) y reconoce el español general y los dominicanismos', () => {
  assert.ok(msCarga < 3000, `${msCarga} ms`);
  for (const w of ['fotosíntesis', 'análisis', 'también', 'estuviéramos', 'pingüino', 'computadora', 'concho', 'guagua', 'mangú', 'motoconcho', 'yipeta', 'Cibao', 'Quisqueya']) assert.ok(sp.correct(w), w);
  for (const w of ['fotosintesis', 'proseso', 'tambien', 'nesesario']) assert.ok(!sp.correct(w), w);
});

test('palabras a revisar: con posición; sin siglas, URL, correos, menciones ni letras sueltas', () => {
  const t = 'La UASD y la ONU (ver https://uasd.edu.do o escribe a ana@uasd.edu.do) — @juan y #tarea. O\'Neill y franco-dominicano, siglo XIV.';
  const ws = palabrasARevisar(t).map((p) => p.w);
  assert.deepEqual(ws, ['La', 'la', 'ver', 'escribe', 'Neill', 'franco', 'dominicano', 'siglo'].map((w) => (w === 'Neill' ? "O'Neill" : w)).filter((w) => w !== 'Neill'));
  const p = palabrasARevisar('Hola mundo')[1]; assert.deepEqual(p, { w: 'mundo', i: 5 });
});

test('revisar: dudas con su posición, palabras ignoradas y diccionario personal', () => {
  const t = 'La fotosintesis es un proseso; la fotosintesis ocurre en la hoja de Xiomarita.';
  const r = revisar(sp, t);
  assert.deepEqual(r.dudas.map((d) => [d.w, d.i]), [['fotosintesis', 3], ['proseso', 22], ['fotosintesis', 34], ['Xiomarita', 68]]);
  assert.equal(r.distintas, 3);
  assert.deepEqual(revisar(sp, t, { ignorar: new Set(['xiomarita']) }).dudas.map((d) => d.w), ['fotosintesis', 'proseso', 'fotosintesis']);
  sp.add('Xiomarita'); assert.equal(revisar(sp, t).distintas, 2); sp.remove('Xiomarita');
});

test('sugerencias: primero lo que solo cambia tildes, luego lo que suena igual (seseo, b/v, ll/y, h, g/j)', () => {
  assert.equal(sonido('proseso'), sonido('proceso')); assert.equal(sonido('vaca'), sonido('baca')); assert.equal(sonido('yave'), sonido('llave'));
  assert.equal(sonido('ojo'), sonido('hojo')); assert.equal(sonido('jente'), sonido('gente')); assert.notEqual(sonido('poseso'), sonido('proceso'));
  assert.deepEqual(ordenarSugerencias('tambien', ['cambien', 'también']), ['también', 'cambien']);
  assert.deepEqual(ordenarSugerencias('proseso', ['poseso', 'proceso', 'profeso']), ['proceso', 'poseso', 'profeso']);
  for (const [mal, bien] of [['tambien', 'también'], ['proseso', 'proceso'], ['nesesario', 'necesario'], ['fotosintesis', 'fotosíntesis'], ['exepción', 'excepción'], ['analisis', 'análisis'], ['despues', 'después']]) {
    assert.equal(ordenarSugerencias(mal, sp.suggest(mal))[0], bien, mal);
  }
});

test('revisa 5.000 palabras en mucho menos de un segundo (aceptación: «pocos segundos» en el celular)', () => {
  const frase = 'La fotosíntesis es el proceso mediante el cual las plantas convierten la luz en energía química y liberan oxígeno. ';
  const t = frase.repeat(300) + ' Un proseso con tambien.';
  const t1 = Date.now(); const r = revisar(sp, t); const ms = Date.now() - t1;
  assert.ok(r.palabras >= 5000); assert.equal(r.dudas.length, 2); assert.ok(ms < 1000, `${ms} ms`);
});

test('avisos de confusión: haber/a ver, hecho/echo, porque/por qué…, con su nota', () => {
  const a = avisosConfusion('Va a haber examen, a ver si lo he hecho bien porque no sé por qué.');
  assert.deepEqual(a.map((x) => x.w), ['haber', 'a ver', 'hecho', 'porque', 'por qué']);
  assert.match(a[0].nota, /a ver/);
  assert.deepEqual(avisosConfusion('Mira https://a.com/haber'), []);
});

test('diccionario personal: texto ↔ lista; en Ajustes se normaliza y entra con los cambios', () => {
  assert.deepEqual(leerDiccionario('# comentario\nXiomarita\n  UASD \nXiomarita\nmal palabra\nco-autor\n'), ['Xiomarita', 'UASD', 'co-autor']);
  assert.equal(escribirDiccionario(['zeta', 'Ana']).split('\n').slice(1, 3).join(','), 'Ana,zeta');
  assert.deepEqual(POR_DEFECTO.diccionario, []);
  assert.deepEqual(normalizar({ diccionario: ['Xiomarita', 'Xiomarita', '<script>', 42, 'a'.repeat(41), 'co-autor'] }).diccionario, ['Xiomarita', 'co-autor']);
  const a = aplicarCambio(normalizar({}), { diccionario: ['Xiomarita'] });
  assert.deepEqual(a.diccionario, ['Xiomarita']);
  assert.deepEqual(aplicarCambio(a, { formato: { papel: 'a4' } }).diccionario, ['Xiomarita'], 'otros cambios no lo borran');
});
