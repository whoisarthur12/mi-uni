// Banco con los PDFs reales del dueño (tests/real/, fuera del repo): corre el Compresor DE LA APP (Chromium, servidor
// pages-server.cjs en :8770) a varias metas y mide tamaño, tiempo, pico de memoria, páginas y parecido visual.
// En la salida los archivos van por alias (real-01…), nunca por su nombre (tests/real/README.md).
// Uso: LANG=C.UTF-8 node tools/banco-real.cjs [metasMB=5,2,1] [motor=chromium]   → tabla Markdown por la salida
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/#/m/compresor';
const DIR = path.join(__dirname, '../tests/real');
const METAS = (process.argv[2] || '5,2,1').split(',').map(Number);
const MOTOR = process.argv[3] || 'chromium';
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'banco-real-'));
const rss = () => execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((l) => /pw-browsers|playwright/.test(l) && !/ps -eo/.test(l)).reduce((a, l) => a + (parseInt(l, 10) || 0), 0) / 1024;
const py = (codigo, ...a) => JSON.parse(execFileSync('python3', ['-I', '-c', codigo, ...a], { encoding: 'utf8', maxBuffer: 1e8 }));
// Páginas (pypdf y pdfium) y PSNR de la página 1 y de la del medio contra el original, a 100 DPI, en gris.
const comparar = (orig, nuevo) => py(`import sys,json,os,math,pypdf,pypdfium2 as P
from PIL import Image, ImageChops, ImageStat
a=P.PdfDocument(sys.argv[1]); b=P.PdfDocument(sys.argv[2])
def psnr(i):
  x=a[i].render(scale=100/72).to_pil().convert('L'); y=b[i].render(scale=100/72).to_pil().convert('L').resize(x.size)
  m=sum(v*v for v in ImageStat.Stat(ImageChops.difference(x,y)).rms)
  return 99.0 if m==0 else round(20*math.log10(255/math.sqrt(m)),1)
n=len(a)
print(json.dumps({"paginas":[len(pypdf.PdfReader(sys.argv[2]).pages),len(b)],"psnr":[psnr(0),psnr(n//2)] if len(b)==n else None,"bytes":os.path.getsize(sys.argv[2])}))`, orig, nuevo);

(async () => {
  const archivos = fs.readdirSync(DIR).filter((f) => /\.pdf$/i.test(f)).sort();
  const filas = [];
  for (const [k, f] of archivos.entries()) {
    const alias = `real-${String(k + 1).padStart(2, '0')}`; const ruta = path.join(DIR, f); const mb = fs.statSync(ruta).size / 1e6;
    for (const meta of METAS.filter((m) => m < mb)) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banco-ctx-'));
      const ctx = await pw[MOTOR].launchPersistentContext(dir, { acceptDownloads: true, viewport: { width: 390, height: 844 } });
      const p = ctx.pages()[0] || await ctx.newPage(); const errs = [];
      p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
      const fila = { alias, mb: mb.toFixed(2), meta };
      try {
        await p.goto(BASE); await p.waitForSelector('text=Elegir un PDF');
        await p.setInputFiles('input[type=file][accept*=pdf]', ruta);
        await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 120000 });
        await p.fill('#objetivo', String(meta).replace('.', ','));
        const base = rss(); let pico = base; const iv = setInterval(() => { pico = Math.max(pico, rss()); }, 150);
        const t0 = Date.now(); await p.click('button:has-text("Comprimir")');
        await p.waitForFunction(() => (document.querySelector('.ventana, .estado-error, .banda') && !document.querySelector('.progreso:not([hidden])')) || /No se pudo/.test(document.querySelector('.estado-fijo p')?.textContent || ''), null, { timeout: 900000 });
        clearInterval(iv); fila.s = ((Date.now() - t0) / 1000).toFixed(1); fila.picoMB = Math.round(pico - base);
        const texto = (await p.textContent('main')).replace(/\s+/g, ' ');
        fila.mensaje = (texto.match(/(No cabe[^.]*\.|No se pudo[^.]*\.|ya pesa[^.]*\.|ya está[^.]*\.)/i) || [''])[0].slice(0, 90);
        const botones = p.locator('.ventana button:has-text("Descargar")');
        const nb = await botones.count();
        if (nb === 1) {
          const dl = p.waitForEvent('download', { timeout: 60000 }); await botones.first().click();
          const sal = path.join(OUT, `${alias}-${meta}.pdf`); await (await dl).saveAs(sal);
          const c = comparar(ruta, sal); fila.salidaMB = (c.bytes / 1e6).toFixed(2); fila.cumple = c.bytes <= meta * 1e6; fila.paginas = c.paginas.join('/'); fila.psnr = c.psnr?.join(' / ');
        } else if (nb > 1) {
          // Dividido en partes: cada parte debe caber en la meta; se suman las páginas.
          const tam = []; let pags = 0;
          for (let i = 0; i < nb; i++) {
            const dl = p.waitForEvent('download', { timeout: 60000 }); await botones.nth(i).click();
            const sal = path.join(OUT, `${alias}-${meta}-parte${i + 1}.pdf`); await (await dl).saveAs(sal);
            const c = comparar(ruta, sal); tam.push(c.bytes); pags += c.paginas[0];
          }
          fila.salidaMB = `${nb} partes: ${tam.map((b) => (b / 1e6).toFixed(2)).join(' + ')}`; fila.cumple = tam.every((b) => b <= meta * 1e6);
          fila.paginas = `${pags} en total`; fila.partes = nb;
        } else { fila.salidaMB = '—'; fila.cumple = false; }
      } catch (e) { fila.error = String(e.message).split('\n')[0].slice(0, 120); }
      fila.errores = errs.length;
      await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
      console.error(JSON.stringify(fila)); filas.push(fila);
    }
  }
  console.log('| PDF | MB | Meta | Salida MB | ¿Cumple? | Páginas | PSNR p1 / medio (dB) | Tiempo (s) | Pico RAM (MB) | Nota |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const f of filas) console.log(`| ${f.alias} | ${f.mb} | ${f.meta} | ${f.salidaMB ?? '—'} | ${f.cumple ? 'sí' : 'no'} | ${f.paginas ?? '—'} | ${f.psnr ?? '—'} | ${f.s ?? '—'} | ${f.picoMB ?? '—'} | ${[f.mensaje, f.error, f.errores ? `${f.errores} errores de consola` : ''].filter(Boolean).join(' · ')} |`);
})();
