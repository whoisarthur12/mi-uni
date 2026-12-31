// INSTRUCTIONS §2: la carga inicial del shell (sin módulos) pesa ≤ ~150 KB comprimidos. Suma, con gzip, lo que el
// navegador trae para pintar Inicio: index.html, CSS (y lo que importa por url()), los scripts y el grafo de imports
// ESTÁTICOS desde js/app.js. Los import() dinámicos (vistas, herramientas) no cuentan: se cargan al abrirlos.
// Medido en Chromium (Fase 8, 31-dic-2026): 109 KB gzip en 34 peticiones; esta cuenta debe quedar cerca.
// Uso: node --test tests/policy/presupuesto-shell.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname;
const PRESUPUESTO_KB = 150;

function grafo() {
  const vistos = new Set(); const pila = ['index.html', 'js/theme-boot.js', 'js/app.js', 'css/ui.css'];
  while (pila.length) {
    const f = pila.pop(); if (vistos.has(f)) continue; vistos.add(f);
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const dir = path.dirname(f);
    if (f.endsWith('.js')) {
      // Solo imports estáticos: «import … from '…'», «import '…'» y «export … from '…'».
      for (const m of src.matchAll(/^\s*(?:import|export)\s+(?:[^'"()]*?\s+from\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm)) pila.push(path.normalize(path.join(dir, m[1])));
    } else if (f.endsWith('.css')) {
      for (const m of src.matchAll(/url\(\s*['"]?(\.{1,2}\/[^'")]+)['"]?\s*\)/g)) { const u = path.normalize(path.join(dir, m[1])); if (/\.(woff2|css)$/.test(u)) pila.push(u); }
      for (const m of src.matchAll(/@import\s+['"](\.{1,2}\/[^'"]+)['"]/g)) pila.push(path.normalize(path.join(dir, m[1])));
    }
  }
  return [...vistos];
}

test('el detector sigue imports estáticos y no los dinámicos', () => {
  const fs2 = grafo();
  assert.ok(fs2.includes('js/shell/shell.js') && fs2.includes('js/core/dom.js'));
  assert.ok(!fs2.includes('js/shell/vistas/ajustes.js'), 'Ajustes se carga al abrirla');
});

test(`la carga inicial del shell cabe en ${PRESUPUESTO_KB} KB gzip`, () => {
  const fsx = grafo().map((f) => [f, zlib.gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length]).sort((a, b) => b[1] - a[1]);
  const kb = fsx.reduce((a, [, n]) => a + n, 0) / 1024;
  assert.ok(kb <= PRESUPUESTO_KB, `${kb.toFixed(1)} KB en ${fsx.length} archivos; los mayores: ${fsx.slice(0, 5).map(([f, n]) => `${f} ${(n / 1024).toFixed(1)}`).join(', ')}`);
  console.log(`shell inicial: ${kb.toFixed(1)} KB gzip en ${fsx.length} archivos`);
});
