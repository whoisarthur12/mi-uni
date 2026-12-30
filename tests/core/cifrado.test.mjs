// cifrado.js: ida y vuelta, contraseña errónea, archivo alterado, cortado o con trozos reordenados.
// Node 18+ tiene WebCrypto y Blob globales. Uso: node --test tests/core/cifrado.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, descifrar, estaCifrado } from '../../js/core/cifrado.js';

const rapido = { iteraciones: 100_000, trozo: 1024 }; // pocas iteraciones y trozos chicos para probar varios trozos
const datos = (n) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + 7) & 255; return new Blob([u]); };
const igual = async (a, b) => Buffer.compare(Buffer.from(await a.arrayBuffer()), Buffer.from(await b.arrayBuffer())) === 0;
const codigo = async (p) => { try { await p; return 'sin error'; } catch (e) { return e.code; } };

test('ida y vuelta: vacío, menos de un trozo, justo un trozo y varios trozos', async () => {
  for (const n of [0, 10, 1024, 5000]) {
    const claro = datos(n); const c = await cifrar(claro, 'año ñandú', rapido);
    assert.equal(await estaCifrado(c), true);
    assert.equal(c.size, 40 + Math.max(1, Math.ceil(n / 1024)) * 16 + n);
    assert.equal(await igual(await descifrar(c, 'año ñandú'), claro), true, `n=${n}`);
  }
});

test('contraseña errónea, archivo alterado, cortado o reordenado: no se restaura nada', async () => {
  const c = await cifrar(datos(5000), 'clave correcta', rapido);
  const u = new Uint8Array(await c.arrayBuffer());
  assert.equal(await codigo(descifrar(c, 'otra clave')), 'CONTRASENA');
  const alterado = u.slice(); alterado[40 + 1040 + 3] ^= 1;                       // un bit del 2.º trozo
  assert.equal(await codigo(descifrar(new Blob([alterado]), 'clave correcta')), 'CIFRADO_DANADO');
  const cortado = u.slice(0, 40 + 2 * 1040);                                      // sin los últimos trozos
  assert.equal(await codigo(descifrar(new Blob([cortado]), 'clave correcta')), 'CIFRADO_DANADO');
  const iter = u.slice(); new DataView(iter.buffer).setUint32(12, 100_001);       // cabecera cambiada
  assert.equal(await codigo(descifrar(new Blob([iter]), 'clave correcta')), 'CONTRASENA');
  const t1 = u.slice(40, 40 + 1040), t2 = u.slice(40 + 1040, 40 + 2080);
  const reord = u.slice(); reord.set(t2, 40); reord.set(t1, 40 + 1040);           // trozos 1 y 2 intercambiados
  assert.equal(await codigo(descifrar(new Blob([reord]), 'clave correcta')), 'CONTRASENA');
  assert.equal(await codigo(descifrar(datos(100), 'x')), 'NO_CIFRADO');
  assert.equal(await codigo(cifrar(datos(1), '')), 'CONTRASENA');
});

test('dos cifrados de lo mismo con la misma contraseña no se parecen (sal y nonce al azar)', async () => {
  const a = new Uint8Array(await (await cifrar(datos(100), 'x', rapido)).arrayBuffer());
  const b = new Uint8Array(await (await cifrar(datos(100), 'x', rapido)).arrayBuffer());
  assert.notDeepEqual(a.slice(20), b.slice(20));
});
