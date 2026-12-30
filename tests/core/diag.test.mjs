// Diagnóstico local (CONTEXT §8.8, ADR-014): saneado sin texto libre, dispositivo genérico, estadísticas y reporte.
// Uso: node --test tests/core/diag.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanear, codigoDeError, dispositivoGenerico, estadisticas, integracion, reporte, MAX_REGISTROS } from '../../js/core/diag-modelo.js';

const T = new Date('2026-12-30T15:00:00Z');

test('sanear guarda solo campos del contrato y cifras; descarta texto libre', () => {
  const r = sanear('compresor:fin', {
    modulo: 'compresor', duracionMs: 1234.6, exito: true, codigo: 'ok', entrada: 31_400_000, pasadas: 4,
    message: 'No se pudo abrir /Users/ana/tesis final.pdf', nombre: 'tesis.pdf', salida: [1, 2], password: 'x',
  }, { versionApp: 5, dispositivo: { tipo: 'movil', motor: 'webkit', ramGB: null }, ahora: T });
  assert.deepEqual(r, { t: '2026-12-30T15:00:00.000Z', evento: 'compresor:fin', modulo: 'compresor', duracionMs: 1235, exito: true, codigo: 'ok',
    entrada: 31_400_000, pasadas: 4, versionApp: 5, dispositivo: { tipo: 'movil', motor: 'webkit', ramGB: null } });
  const todo = JSON.stringify(r);
  for (const prohibido of ['tesis', 'Users', 'password', 'salida']) assert.ok(!todo.includes(prohibido), prohibido);
});

test('códigos: solo cadenas cortas tipo identificador; nunca el mensaje del error', () => {
  assert.equal(sanear('x', { codigo: 'No se pudo abrir tesis.pdf' }, { ahora: T }).codigo, undefined);
  assert.equal(sanear('mi evento con espacios', {}), null);
  assert.equal(codigoDeError(Object.assign(new Error('Falta tesis.pdf'), { code: 'SIN_ESPACIO' })), 'SIN_ESPACIO');
  assert.equal(codigoDeError(new DOMException('x', 'QuotaExceededError')), 'QuotaExceededError');
  assert.equal(codigoDeError(new Error('ruta /home/ana/x.pdf')), 'error');
  assert.equal(codigoDeError(null), 'error');
});

test('como mucho 8 cifras adicionales por registro', () => {
  const datos = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`c${String.fromCharCode(97 + i)}`, i]));
  const r = sanear('x', datos, { ahora: T });
  assert.equal(Object.keys(r).length, 2 + 8);
});

test('dispositivo genérico: tipo, motor y RAM; iOS siempre es WebKit', () => {
  const ua = {
    iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 14; SM-A155M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  };
  assert.deepEqual(dispositivoGenerico({ userAgent: ua.iphoneChrome }), { tipo: 'movil', motor: 'webkit', ramGB: null });
  assert.deepEqual(dispositivoGenerico({ userAgent: ua.ipad, maxTouchPoints: 5 }), { tipo: 'movil', motor: 'webkit', ramGB: null });
  assert.deepEqual(dispositivoGenerico({ userAgent: ua.ipad, maxTouchPoints: 0 }), { tipo: 'escritorio', motor: 'webkit', ramGB: null });
  assert.deepEqual(dispositivoGenerico({ userAgent: ua.android, deviceMemory: 4 }), { tipo: 'movil', motor: 'chromium', ramGB: 4 });
  assert.deepEqual(dispositivoGenerico({ userAgent: ua.firefox }), { tipo: 'escritorio', motor: 'gecko', ramGB: null });
});

test('estadísticas por módulo: tasa de éxito, mediana y p90', () => {
  const rs = [
    ...[100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((d, i) => ({ modulo: 'compresor', exito: i !== 3, duracionMs: d })),
    { modulo: 'nucleo', exito: false }, { evento: 'ruta' }, // sin resultado: no cuenta
  ];
  const [c, n] = estadisticas(rs);
  assert.deepEqual(c, { modulo: 'compresor', n: 10, exitos: 9, tasa: 0.9, medianaMs: 500, p90Ms: 900 });
  assert.deepEqual(n, { modulo: 'nucleo', n: 1, exitos: 0, tasa: 0, medianaMs: null, p90Ms: null });
});

test('indicador de integración: proyectos con recursos de 2 o más herramientas', () => {
  const rs = [
    { proyectoId: 'a', origen: 'compresor' }, { proyectoId: 'a', origen: 'portadas' },
    { proyectoId: 'b', origen: 'compresor' }, { proyectoId: 'b', origen: 'compresor' },
    { proyectoId: 'c' },
  ];
  assert.deepEqual(integracion(rs), { conRecursos: 3, conVarios: 1, pct: 33 });
  assert.deepEqual(integracion([]), { conRecursos: 0, conVarios: 0, pct: null });
});

test('el reporte lleva resumen y registros, y nada que no esté en el registro', () => {
  const rs = [sanear('compresor:fin', { modulo: 'compresor', exito: true, duracionMs: 900 }, { versionApp: 5, ahora: T })];
  const txt = reporte(rs, { versionApp: 5, dispositivo: { tipo: 'movil', motor: 'webkit', ramGB: 4 }, integ: { conRecursos: 2, conVarios: 1, pct: 50 }, ahora: T });
  assert.match(txt, /Versión de la app: 5/);
  assert.match(txt, /movil, webkit, RAM 4 GB/);
  assert.match(txt, /1 de 2 \(50 %\)/);
  assert.match(txt, /- compresor: 1 · 100 % · 900 ms · 900 ms/);
  assert.deepEqual(JSON.parse(txt.split('\n').at(-1)), rs);
  assert.equal(MAX_REGISTROS, 500);
});
