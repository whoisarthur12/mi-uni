// Genera js/shell/creditos-datos.js a partir de js/vendor/VERSIONS.md (INSTRUCTIONS §8: créditos «generados desde
// VERSIONS.md»). Uso: node tools/gen-creditos.mjs   (tests/policy/creditos.test.mjs comprueba que está al día)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const limpiar = (s) => s.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();

export function creditosDe(md) {
  const filas = md.split('\n').filter((l) => /^\|/.test(l)).slice(2); // sin cabecera ni separador
  return filas.map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((c) => c.length >= 4).map(([paquete, version, licencia, , motivo]) => ({
    paquete: limpiar(paquete), version: limpiar(version).replace(/\b([0-9a-f]{10})[0-9a-f]{30}\b/g, '$1'), licencia: limpiar(licencia), motivo: limpiar(motivo || ''),
  }));
}

export function generar() {
  const lista = creditosDe(readFileSync(`${RAIZ}js/vendor/VERSIONS.md`, 'utf8'));
  return `// GENERADO por tools/gen-creditos.mjs desde js/vendor/VERSIONS.md. No editar a mano.\nexport const CREDITOS = ${JSON.stringify(lista, null, 1)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(`${RAIZ}js/shell/creditos-datos.js`, generar());
  console.log('js/shell/creditos-datos.js al día');
}
