// Fase 8: cada herramienta disponible tiene su ayuda corta (1–3 pasos, frases completas) y no sobra ninguna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HERRAMIENTAS } from '../../js/shell/registry.js';
import { AYUDA } from '../../js/shell/ayuda.js';

test('toda herramienta disponible tiene ayuda, y la ayuda no nombra herramientas inexistentes', () => {
  const ids = HERRAMIENTAS.filter((t) => t.estado === 'disponible').map((t) => t.id);
  assert.deepEqual(ids.filter((id) => !AYUDA[id]), []);
  assert.deepEqual(Object.keys(AYUDA).filter((id) => !ids.includes(id)), []);
  for (const [id, pasos] of Object.entries(AYUDA)) {
    assert.ok(pasos.length >= 1 && pasos.length <= 3, id);
    for (const p of pasos) assert.match(p, /^[«¿A-ZÁÉÍÓÚÑ].*[.)]$/u, `${id}: «${p}»`);
  }
});
