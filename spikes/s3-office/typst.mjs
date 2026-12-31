import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createTypstCompiler } from '@myriaddreamin/typst.ts/compiler';
import { loadFonts, disableDefaultFontAssets } from '@myriaddreamin/typst.ts/options.init';
const F = '/usr/share/fonts/truetype/';
const fuentes = ['liberation/LiberationSerif-Regular.ttf', 'liberation/LiberationSerif-Bold.ttf', 'liberation/LiberationSerif-Italic.ttf', 'liberation/LiberationSerif-BoldItalic.ttf',
  'liberation/LiberationSans-Regular.ttf', 'liberation/LiberationSans-Bold.ttf', 'liberation/LiberationMono-Regular.ttf', 'crosextra/Carlito-Regular.ttf', 'crosextra/Carlito-Bold.ttf'].map((f) => new Uint8Array(readFileSync(F + f)));
const t0 = performance.now();
const cc = createTypstCompiler();
await cc.init({ getModule: () => readFileSync('node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm'), beforeBuild: [disableDefaultFontAssets(), loadFonts(fuentes)] });
console.log('init ms', Math.round(performance.now() - t0));
for (const f of ['informe.docx', 'presentacion.pptx', 'hoja.xlsx']) {
  let typ = readFileSync('fixtures-gen/' + f + '.typ', 'utf8').replace('font: none,', 'font: ("Liberation Serif",),').replace('lang: "en"', 'lang: "es"').replace('region: "US"', 'region: "DO"');
  cc.addSource('/main.typ', typ);
  for (const m of ['media/media/image1.png', 'media/ppt/media/image1.png']) cc.mapShadow('/' + m, new Uint8Array(readFileSync('fixtures-gen/img.png')));
  const t1 = performance.now();
  const r = await cc.compile({ mainFilePath: '/main.typ', format: 1, diagnostics: 'full' });
  const ms = Math.round(performance.now() - t1);
  if (r.result) { writeFileSync('fixtures-gen/' + f + '.pdf', r.result); console.log(f, ms, 'ms', r.result.length, 'B', (r.diagnostics || []).length, 'diag'); }
  else console.log(f, 'FALLO', JSON.stringify(r.diagnostics).slice(0, 600));
}
console.log('rss MB', Math.round(process.memoryUsage().rss / 1e6));
