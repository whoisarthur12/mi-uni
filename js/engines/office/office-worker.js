// Worker de Office → PDF (ADR-023). core/workers.js importa lockdown.js antes: aquí no hay red; la página
// trae el WASM ya compilado y las fuentes, y los pasa por mensaje.
// { accion:'leer', archivo: ArrayBuffer, nombre } → { tipo, fuente, archivos:{ruta:ArrayBuffer}, familias:[], emoji, avisos:[], sustituciones:[], cifras }
// { accion:'compilar', modulo: WebAssembly.Module, fuente, archivos, fuentes:[ArrayBuffer] } → { pdf: ArrayBuffer, avisos:[] }
import { readZip } from '../../core/zip.js';
import { abrirPaquete, leerDocx } from './docx.js';
import { leerXlsx } from './xlsx.js';
import { leerPptx } from './pptx.js';
import { aTypst, diapositivasATypst, tieneEmoji } from './typst.js';
import { sustituciones } from './fuentes.js';

const progreso = (fase) => self.postMessage({ type: 'progress', payload: { fase } });

async function leer({ archivo, nombre }) {
  const ext = String(nombre || '').toLowerCase().split('.').pop();
  let entradas;
  try { entradas = await readZip(new Blob([archivo])); } catch { throw Object.assign(new Error('El archivo no es un documento de Office moderno (.docx, .xlsx, .pptx) o está dañado.'), { code: 'OFFICE_DANADO' }); }
  const pq = await abrirPaquete(entradas);
  progreso('leer');
  const ri = pq.existe('xl/workbook.xml') ? await leerXlsx(pq) : pq.existe('word/document.xml') ? await leerDocx(pq) : pq.existe('ppt/presentation.xml') ? await leerPptx(pq) : null;
  if (!ri) throw Object.assign(new Error(`No se reconoce el documento${ext ? ` .${ext}` : ''}: tiene que ser .docx, .xlsx o .pptx.`), { code: 'OFFICE_NO_SOPORTADO' });
  const emoji = tieneEmoji(ri);
  const t = ri.tipo === 'pptx' ? diapositivasATypst(ri, { emoji }) : aTypst(ri, { emoji });
  const archivos = {}; const transferir = [];
  for (const [k, v] of Object.entries(t.archivos)) { const b = v.slice().buffer; archivos[k] = b; transferir.push(b); }
  return { r: { tipo: ri.tipo, fuente: t.fuente, archivos, familias: [...t.familias], emoji, avisos: ri.avisos, sustituciones: sustituciones(ri.fuentes), cifras: ri.cifras || null }, transferir };
}

// typst.ts pide un «cargador de fuentes»; este solo añade los bytes que llegan (sin red, sin assets por defecto).
function cargador(fuentes) {
  const f = async (_, { builder }) => { for (const x of fuentes) await builder.add_raw_font(new Uint8Array(x)); };
  f._kind = 'fontLoader'; f._preloadRemoteFontOptions = { assets: false };
  return f;
}

// El código de wasm-bindgen del compilador crea cinco funciones con `new Function` (medido en 0.7.0: «return 0»,
// «return true», «(path) => path» y dos «throw new Error('Dummy …')»). La CSP no permite eval (y no se va a
// permitir), así que dentro de ESTE worker `Function` devuelve el cierre equivalente para esos cuerpos exactos y
// rechaza cualquier otro: nada se evalúa como texto.
const FunctionOriginal = globalThis.Function;
function sinEval(args) {
  const cuerpo = String(args[args.length - 1] ?? ''); const params = args.slice(0, -1).join(',');
  if (!params && cuerpo === 'return 0') return () => 0;
  if (!params && cuerpo === 'return true') return () => true;
  if (params === 'path' && cuerpo === 'return path') return (path) => path;
  const m = /^throw new Error\('([^'\\]*)'\)$/.exec(cuerpo);
  if (!params && m) return () => { throw new Error(m[1]); };
  throw new EvalError(`Función no prevista en el compilador (${cuerpo.slice(0, 60)}): actualiza la lista de office-worker.js.`);
}
globalThis.Function = new Proxy(FunctionOriginal, { construct: (_, args) => sinEval(args), apply: (_, __, args) => sinEval(args) });

async function compilar({ modulo, fuente, archivos, fuentes }) {
  progreso('preparar');
  const { createTypstCompiler } = await import('../../vendor/typst.ts-0.7.0/compiler.mjs');
  const cc = createTypstCompiler();
  // El envoltorio de wasm-bindgen avisa por consola de un parámetro «obsoleto» que pasa typst.ts (no es nuestro).
  const warn = console.warn; console.warn = (...a) => { if (!/deprecated parameters for the initialization function/.test(String(a[0]))) warn(...a); };
  try { await cc.init({ getModule: () => modulo, getWrapper: () => import('../../vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler.mjs'), beforeBuild: [cargador(fuentes)] }); } finally { console.warn = warn; }
  cc.addSource('/main.typ', fuente);
  for (const [k, v] of Object.entries(archivos || {})) cc.mapShadow(k, new Uint8Array(v));
  progreso('componer');
  const r = await cc.compile({ mainFilePath: '/main.typ', format: 1, diagnostics: 'full' });
  const diag = (r.diagnostics || []);
  if (!r.result || !r.result.length) {
    const msg = diag.filter((d) => d.severity === 'error').map((d) => d.message).slice(0, 3).join(' · ');
    throw Object.assign(new Error(`No se pudo componer el PDF${msg ? `: ${msg}` : '.'}`), { code: 'OFFICE_TYPST' });
  }
  const pdf = r.result.slice().buffer;
  return { r: { pdf, avisos: diag.filter((d) => d.severity === 'warning').map((d) => d.message).slice(0, 5) }, transferir: [pdf] };
}

self.onmessage = async ({ data }) => {
  try {
    const { r, transferir } = data.accion === 'compilar' ? await compilar(data) : await leer(data);
    self.postMessage({ type: 'done', payload: r }, transferir);
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e), code: e?.code } });
  }
};
