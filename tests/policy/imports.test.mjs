// Cada import con nombre entre archivos de js/ debe existir en el módulo de destino. Node no carga las vistas
// (usan el DOM), así que un nombre roto solo se veía en el navegador: la app ni arrancaba (medido el 30-dic-2026).
// Uso: node --test tests/policy/imports.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const archivos = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'vendor') walk(p); } else if (/\.m?js$/.test(e.name)) archivos.push(p); } };
walk(path.join(ROOT, 'js'));

export function exportados(src) {
  const out = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/g)) out.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const x of m[1].split(',')) { const n = x.trim().split(/\s+as\s+/).pop(); if (n) out.add(n); }
  if (/export\s+default/.test(src)) out.add('default');
  return out;
}

test('el detector ve exports de todas las formas que usa el proyecto', () => {
  assert.deepEqual([...exportados("export const a = 1; export async function b() {} export { c } from './x.js'; export { d as e }; export default {}")].sort(), ['a', 'b', 'c', 'default', 'e']);
});

test('ningún import con nombre apunta a algo que el módulo no exporta', () => {
  const rotos = [];
  for (const f of archivos) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) {
      const dest = path.resolve(path.dirname(f), m[2]);
      if (dest.includes(`${path.sep}vendor${path.sep}`)) continue;
      assert.ok(fs.existsSync(dest), `${path.relative(ROOT, f)} importa ${m[2]}, que no existe`);
      const ex = exportados(fs.readFileSync(dest, 'utf8'));
      for (const x of m[1].split(',')) { const n = x.trim().split(/\s+as\s+/)[0]; if (n && !ex.has(n)) rotos.push(`${path.relative(ROOT, f)}: ${n} ← ${m[2]}`); }
    }
  }
  assert.deepEqual(rotos, []);
});
