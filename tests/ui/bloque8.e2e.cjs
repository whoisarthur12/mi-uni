// Bloque 8: «Dividir PDF» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// El PDF de prueba se genera con @cantoo/pdf-lib (cada página lleva «P-n») y cada parte se lee con pypdf, también
// dentro del ZIP. Por tamaño: FX_S12/sint-30mb-a.pdf (sintético). Nunca PDFs del usuario.
// Uso: LANG=C.UTF-8 FX_S12=dir node tests/ui/bloque8.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
// Chromium en Linux da «download» como nombre si el nombre lleva tildes y LANG no es UTF-8 (medido 30-dic-2026).
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const FX = process.env.FX_S12;
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };

async function generar() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= 10; i++) { const p = d.addPage([612, 792]); p.drawText(`P-${i}`, { x: 50, y: 700, size: 40, font: f }); }
  return Buffer.from(await d.save());
}
// [[«P-1», …], …] por PDF; con un .zip, por cada PDF de dentro en orden de nombre. También tamaños.
function leer(file) {
  const py = `import sys,json,zipfile,io,pypdf
def t(r): return [((p.extract_text() or '').split() or [''])[0] for p in r.pages]
f=sys.argv[1]
if f.endswith('.zip'):
  z=zipfile.ZipFile(f); ns=sorted(z.namelist(), key=lambda n: int(n.split('parte ')[1].split(' ')[0]))
  print(json.dumps([{"n":n,"t":t(pypdf.PdfReader(io.BytesIO(z.read(n)))),"b":z.getinfo(n).file_size} for n in ns]))
else:
  print(json.dumps([{"n":f,"t":t(pypdf.PdfReader(f)),"b":__import__('os').path.getsize(f)}]))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file]).toString());
}

async function caso(n, pdf) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b8-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), caret: 'initial' }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 500)); };
  const elegir = async (archivo, boton = 'button:has-text("Elegir un PDF")') => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(boton)]); await fc.setFiles(archivo); };
  const modo = (v) => p.check(`input[name=modo-dividir][value=${v}]`);
  const bajar = async (sel) => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click(sel)]); const f = path.join(dir, dl.suggestedFilename()); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), partes: leer(f) }; };
  const dividir = async () => { await p.click('button:has-text("Dividir")'); await p.waitForSelector('.ventana :text("lista")', { timeout: 180000 }); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 abrir desde Inicio y elegir un PDF', async () => {
      await p.click('a[href="#/m/dividir"]'); await p.waitForSelector('button:has-text("Elegir un PDF")');
      await elegir({ name: 'Práctica 3.pdf', mimeType: 'application/pdf', buffer: pdf });
      await p.waitForSelector('#meta-dividir');
      await foto('opciones');
      return { meta: await p.textContent('#meta-dividir'), rangos: await p.inputValue('#rangos'), resumen: await p.textContent('#resumen-partes'), previa: await p.$$eval('.partes-previa .recurso', (e) => e.map((x) => x.innerText.replace(/\n/g, ' '))) };
    });
    await paso('2 rangos: errores y ZIP con 3 partes', async () => {
      await p.fill('#rangos', '1-12'); const e1 = await p.textContent('#resumen-partes');
      await p.fill('#rangos', '5-2'); const e2 = await p.textContent('#resumen-partes'); const bloqueado = await p.isDisabled('button:has-text("Dividir")');
      await p.fill('#rangos', '1-3, 5, 8-');
      const previa = await p.$$eval('.partes-previa .recurso', (e) => e.map((x) => x.innerText.replace(/\n/g, ' ')));
      await dividir(); await foto('resultado');
      const lista = await p.$$eval('.ventana .recurso-nombre', (e) => e.map((x) => x.textContent));
      const z = await bajar('button:has-text("Descargar todas (ZIP)")');
      return { e1, e2, bloqueado, previa, lista, zip: z.nombre, contenido: z.partes.map((x) => `${x.n.split('(')[1]}=${x.t.join(',')}`) };
    });
    await paso('3 cada 4 páginas y descarga de una parte', async () => {
      await modo('cada'); await p.fill('#cada-n', '4');
      const resumen = await p.textContent('#resumen-partes');
      await dividir();
      const una = await bajar('.ventana button[aria-label^="Descargar"] >> nth=2');
      return { resumen, nombre: una.nombre, texto: una.partes[0].t.join(',') };
    });
    await paso('4 guardar las partes en un proyecto', async () => {
      await p.click('.ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForSelector('dialog[open] input'); await p.fill('dialog[open] input', 'Química'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /Guardado en el proyecto/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''));
      return p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.nombre}|${x.origen}`).sort(); });
    });
    if (FX) {
      await paso('5 por tamaño: 28 MB en partes de 10 MB', async () => {
        await elegir(path.join(FX, 'sint-30mb-a.pdf'), 'button:has-text("Cambiar")');
        await p.waitForFunction(() => /sint-30mb-a/.test(document.querySelector('.archivo-nombre')?.textContent || ''), null, { timeout: 60000 });
        const meta = await p.textContent('#meta-dividir');
        await modo('tamano'); await p.fill('#max-mb', '10');
        const t0 = Date.now(); await dividir(); const ms = Date.now() - t0;
        const z = await bajar('button:has-text("Descargar todas (ZIP)")');
        const paginasOrig = Number(meta.match(/(\d+) pág/)[1]);
        const total = z.partes.reduce((a, x) => a + x.t.length, 0);
        return { meta, ms, partes: z.partes.map((x) => `${x.t.length} págs ${(x.b / 1e6).toFixed(2)} MB`), todasCaben: z.partes.every((x) => x.b <= 10e6), mismasPaginas: total === paginasOrig };
      });
      await paso('6 una página más pesada que el máximo', async () => {
        await p.fill('#max-mb', '0,5'); await dividir();
        const aviso = await p.textContent('.ventana .estado-error').catch(() => '');
        const n = await p.$$eval('.ventana .recurso', (e) => e.length);
        return { aviso: aviso.slice(0, 160), partes: n };
      });
      await paso('7 cancelar a mitad y volver a dividir', async () => {
        await elegir(path.join(FX, 'sint-100p.pdf'), 'button:has-text("Cambiar")');
        await p.waitForFunction(() => /sint-100p/.test(document.querySelector('.archivo-nombre')?.textContent || ''), null, { timeout: 60000 });
        await modo('cada'); await p.fill('#cada-n', '10');
        await p.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent === 'Dividir').click(); document.querySelector('.progreso:not([hidden]) button').click(); });
        await p.waitForFunction(() => /Cancelado/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), null, { timeout: 30000 });
        const cancelado = await p.textContent('.estado-fijo [role=status]');
        const t0 = Date.now(); await dividir(); const ms = Date.now() - t0;
        return { cancelado, ms, partes: await p.$$eval('.ventana .recurso', (e) => e.length), titulo: await p.textContent('#t-res-dividir') };
      });
    }
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const pdf = await generar(); await ctl('shellVersion=30&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, pdf);
    console.log(n, JSON.stringify(r, null, 1));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length;
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
