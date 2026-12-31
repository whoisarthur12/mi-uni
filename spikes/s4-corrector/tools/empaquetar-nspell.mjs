// Empaqueta nspell (CommonJS, MIT) en un solo módulo ES sin build: cada archivo queda envuelto en una función con un
// `require` mínimo. Reproducible: mismo paquete de npm → mismo archivo. Uso:
//   node empaquetar-nspell.mjs <carpeta de node_modules> <salida.mjs>
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, posix } from 'node:path';
const [nm, salida] = process.argv.slice(2);
const mods = {};
const recorrer = (dir) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) recorrer(p); else if (f.endsWith('.js')) mods[relative(nm, p).split('\\').join('/')] = readFileSync(p, 'utf8'); } };
recorrer(join(nm, 'nspell/lib'));
mods['is-buffer/index.js'] = readFileSync(join(nm, 'is-buffer/index.js'), 'utf8');
const version = JSON.parse(readFileSync(join(nm, 'nspell/package.json'), 'utf8')).version;
let out = `// nspell ${version} (MIT, © Titus Wormer) + is-buffer (MIT, © Feross Aboukhadijeh), empaquetados como módulo ES por\n// spikes/s4-corrector/tools/empaquetar-nspell.mjs. No editar a mano.\nconst M = {};\n`;
for (const [k, src] of Object.entries(mods)) out += `M[${JSON.stringify(k)}] = function (module, exports, require) {\n${src}\n};\n`;
out += `const cache = {};
function resolver(desde, pedido) {
  if (pedido === 'is-buffer') return 'is-buffer/index.js';
  let p = posix.normalize(posix.join(posix.dirname(desde), pedido));
  return M[p] ? p : M[p + '.js'] ? p + '.js' : p + '/index.js';
}
const posix = { dirname: (p) => p.split('/').slice(0, -1).join('/'), join: (...a) => a.filter(Boolean).join('/'),
  normalize: (p) => { const r = []; for (const s of p.split('/')) { if (s === '..') r.pop(); else if (s && s !== '.') r.push(s); } return r.join('/'); } };
function cargar(id) {
  if (cache[id]) return cache[id].exports;
  const module = { exports: {} }; cache[id] = module;
  M[id](module, module.exports, (x) => cargar(resolver(id, x)));
  return module.exports;
}
export default cargar('nspell/lib/index.js');
`;
writeFileSync(salida, out);
console.log(salida, out.length, 'bytes,', Object.keys(mods).length, 'módulos');
