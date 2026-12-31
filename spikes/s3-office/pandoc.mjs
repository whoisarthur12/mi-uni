import { readFileSync, writeFileSync } from 'node:fs';
import { createPandocInstance } from 'pandoc-wasm/core';
const pd = await createPandocInstance(readFileSync('node_modules/pandoc-wasm/src/pandoc.wasm'));
for (const [f, from] of [['informe.docx', 'docx'], ['presentacion.pptx', 'pptx'], ['hoja.xlsx', 'xlsx']]) {
  const t0 = performance.now();
  const r = await pd.convert({ from, to: 'typst', standalone: true, 'input-files': [f], 'extract-media': 'media' }, null, { [f]: new Blob([readFileSync('fixtures-gen/' + f)]) });
  writeFileSync('fixtures-gen/' + f + '.typ', r.stdout);
  console.log(f, Math.round(performance.now() - t0), 'ms', r.stdout.length, 'chars', 'media', Object.keys(r.mediaFiles || {}), 'warn', (r.warnings || []).length, r.stderr.slice(0, 200));
}
console.log('rss MB', Math.round(process.memoryUsage().rss / 1e6));
