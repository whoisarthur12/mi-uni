// Bloque 12: «Imágenes a PDF» y «PDF a imágenes» de punta a punta en Chromium, Firefox y WebKit (pages-server :8770).
// Imágenes de prueba con PIL: foto JPG 4000×3000 con EXIF «girar 90°» y GPS, captura PNG con transparencia, WebP y un
// «HEIC» que ningún navegador abre. Lo que sale lo leen pypdf (páginas, imágenes, que no quede EXIF) y pdfium.
// Uso: LANG=C.UTF-8 node tests/ui/bloque12.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };
const py = (codigo, ...args) => execFileSync('python3', ['-I', '-c', codigo, ...args]).toString();

function fixtures(dir) {
  py(`import sys,os
from PIL import Image, ImageDraw
d=sys.argv[1]
im=Image.new('RGB',(4000,3000),(250,250,250)); g=ImageDraw.Draw(im); g.rectangle([0,0,1999,1499],fill=(220,20,20))
for i in range(0,4000,50): g.line([(i,1600),(i+40,2900)],fill=(30,30,30),width=6)
ex=Image.Exif(); ex[0x0112]=6; ex[0x010F]='CamaraSecreta'; ex[0x8825]={1:'N',2:(18.0,28.0,0.0),3:'W',4:(69.0,56.0,0.0)}
im.save(os.path.join(d,'foto.jpg'),quality=90,exif=ex.tobytes())
c=Image.new('RGBA',(800,1600),(0,0,0,0)); g=ImageDraw.Draw(c); g.rectangle([100,100,700,700],fill=(20,60,200,255)); c.save(os.path.join(d,'captura.png'))
w=Image.new('RGB',(1200,900),(30,160,60)); w.save(os.path.join(d,'dibujo.webp'),quality=85)
open(os.path.join(d,'iphone.heic'),'wb').write(b'\\0\\0\\0\\x18ftypheic\\0\\0\\0\\0mif1heic'+os.urandom(4000))
open(os.path.join(d,'notas.txt'),'w').write('hola')`, dir);
}
function leerPdf(f) {
  return JSON.parse(py(`import sys,json,pypdf
r=pypdf.PdfReader(sys.argv[1]); raw=open(sys.argv[1],'rb').read()
pags=[]
for p in r.pages:
  ims=[]
  for k,o in (p['/Resources'].get('/XObject') or {}).items():
    o=o.get_object(); ims.append([o['/Width'],o['/Height'],str(o.get('/Filter'))])
  pags.append({"w":round(float(p.mediabox.width)),"h":round(float(p.mediabox.height)),"imagenes":ims})
print(json.dumps({"paginas":pags,"exif":b'Exif' in raw,"camara":b'CamaraSecreta' in raw}))`, f));
}
// ¿Dónde está el rojo de la foto en la página 1? (cuadrantes de la parte con imagen)
const rojo = (f) => JSON.parse(py(`import sys,json,pypdfium2 as P
im=P.PdfDocument(sys.argv[1])[0].render(scale=0.5).to_pil().convert('RGB'); w,h=im.size; px=im.load()
pts=[(x,y) for y in range(0,h,3) for x in range(0,w,3) if px[x,y][0]>150 and px[x,y][1]<90]
xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
print(json.dumps({"w":w,"h":h,"caja":[round(min(xs)/w,2),round(min(ys)/h,2),round(max(xs)/w,2),round(max(ys)/h,2)] if pts else None}))`, f));
function leerZip(f) {
  return JSON.parse(py(`import sys,json,zipfile,io
from PIL import Image
z=zipfile.ZipFile(sys.argv[1]); out=[]
for n in z.namelist():
  im=Image.open(io.BytesIO(z.read(n))); out.append([n,im.format,im.size[0],im.size[1]])
print(json.dumps(out, ensure_ascii=False))`, f));
}
const leerImagen = (f) => JSON.parse(py(`import sys,json
from PIL import Image
im=Image.open(sys.argv[1]); print(json.dumps([im.format,im.size[0],im.size[1]]))`, f));

async function pdfPrueba() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) { const p = d.addPage([612, 792]); p.drawText(`Hoja ${i}`, { x: 60, y: 700, size: 40, font: f }); p.drawRectangle({ x: 60, y: 100, width: 200, height: 200, color: L.rgb(0.1, 0.3, 0.8) }); }
  return Buffer.from(await d.save());
}

async function caso(n, dirFx, pdf) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b12-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k, sel) => { if (!process.env.SIN_FOTOS) await (sel ? p.locator(sel) : p).screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: !sel }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const elegir = async (archivos, boton) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(boton)]); await fc.setFiles(archivos); };
  const entrar = async (id, listo) => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate((i) => { location.hash = `#/m/${i}`; }, id); await p.waitForSelector(listo); };
  const listo = async (boton) => { await p.click(boton); await p.waitForSelector('.ventana-barra', { timeout: 180000 }); };
  const bajar = async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.ventana button:has-text("Descargar")')]); const f = path.join(dir, dl.suggestedFilename()); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), f }; };
  const fx = (k) => path.join(dirFx, k);
  const orden = () => p.$$eval('#lista-imagenes .archivo-nombre', (xs) => xs.map((x) => x.textContent));
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 elegir imágenes: las que no son imagen se rechazan', async () => {
      await p.click('a[href="#/m/imagenes-pdf"]');
      await elegir([fx('foto.jpg'), fx('captura.png'), fx('dibujo.webp'), fx('notas.txt')], 'button:has-text("Elegir imágenes")');
      await p.waitForSelector('#lista-imagenes li');
      const o = await orden(); const t = await p.textContent('.estado-fijo [role="status"]');
      const mini = await p.$$eval('.imagen-mini', (xs) => xs.map((x) => x.complete && x.naturalWidth > 0));
      await foto('lista');
      return { o, t, mini, bien: o.length === 3 && /no es una imagen/.test(t) && mini.every(Boolean) };
    });
    await paso('2 ordenar y quitar', async () => {
      await p.click('button[aria-label="Subir dibujo.webp"]'); const a = await orden();
      await p.click('button[aria-label="Quitar captura.png"]'); const b = await orden();
      await elegir([fx('captura.png')], 'button:has-text("Añadir más imágenes")'); await p.waitForFunction(() => document.querySelectorAll('#lista-imagenes li').length === 3);
      const c = await orden(); const boton = await p.textContent('button:has-text("Crear PDF")');
      return { a, b, c, boton, bien: a.join() === '1. foto.jpg,2. dibujo.webp,3. captura.png' && b.join() === '1. foto.jpg,2. dibujo.webp' && c.length === 3 && /3 páginas/.test(boton) };
    });
    await paso('3 crear (Carta, original): foto girada por EXIF sin recomprimir y sin EXIF/GPS', async () => {
      await listo('button:has-text("Crear PDF")'); await foto('listo', '.ventana');
      const avisos = await p.$$eval('.ventana-cuerpo p', (xs) => xs.map((x) => x.textContent));
      const s = await bajar(); const d = leerPdf(s.f);
      const foto1 = d.paginas[0];
      // página 1 = foto (guardada 4000×3000 con EXIF 6: se ve vertical), 2 = dibujo.webp (apaisada → Carta horizontal), 3 = captura
      const bien = s.nombre === 'foto (3 imágenes).pdf' && d.paginas.length === 3
        && d.paginas[0].w === 612 && d.paginas[1].w === 792 && d.paginas[2].w === 612
        && foto1.imagenes[0][0] === 4000 && /DCTDecode/.test(foto1.imagenes[0][2]) // la foto va tal cual (4000×3000 guardada)
        && !d.exif && !d.camara && avisos.some((t) => /datos de la cámara y de ubicación/.test(t));
      return { nombre: s.nombre, paginas: d.paginas, exif: d.exif, camara: d.camara, avisos: avisos.filter((t) => /EXIF|leer/.test(t)), bien };
    });
    await paso('3b la foto se ve derecha: el rojo (arriba a la izquierda al guardarla) queda arriba a la derecha', async () => {
      // Se abre solo la foto para mirar su página con pdfium.
      await entrar('imagenes-pdf', 'button:has-text("Elegir imágenes")');
      await elegir([fx('foto.jpg')], 'button:has-text("Elegir imágenes")'); await p.waitForSelector('#lista-imagenes li');
      await p.check('#margen-sin'); await p.check('#papel-imagen');
      await listo('button:has-text("Crear PDF")'); const s = await bajar(); const ro = rojo(s.f);
      return { ...ro, bien: !!ro.caja && ro.h > ro.w && ro.caja[0] > 0.45 && ro.caja[1] < 0.05 && ro.caja[2] > 0.95 && ro.caja[3] < 0.55 };
    });
    await paso('4 «Más liviano»: hasta 2000 px por lado y más chico', async () => {
      await entrar('imagenes-pdf', 'button:has-text("Elegir imágenes")');
      await elegir([fx('foto.jpg'), fx('captura.png')], 'button:has-text("Elegir imágenes")'); await p.waitForSelector('#lista-imagenes li');
      await listo('button:has-text("Crear PDF")'); const a = await bajar(); const ta = fs.statSync(a.f).size; // el segundo se llama igual y lo pisa
      await p.check('#calidad-reducida'); await listo('button:has-text("Crear PDF")'); const b = await bajar(); const db = leerPdf(b.f);
      const tb = fs.statSync(b.f).size;
      const lados = db.paginas.map((x) => Math.max(x.imagenes[0][0], x.imagenes[0][1]));
      return { original: ta, liviano: tb, lados, exif: db.exif, bien: tb < ta * 0.7 && lados.every((l) => l <= 2000) && db.paginas[0].h > db.paginas[0].w && !db.exif };
    });
    await paso('5 una imagen que el navegador no abre (HEIC) se salta con aviso', async () => {
      await entrar('imagenes-pdf', 'button:has-text("Elegir imágenes")');
      await elegir([fx('dibujo.webp'), fx('iphone.heic')], 'button:has-text("Elegir imágenes")'); await p.waitForFunction(() => document.querySelectorAll('#lista-imagenes li').length === 2);
      await listo('button:has-text("Crear PDF")');
      const t = (await p.$$eval('.ventana-cuerpo p', (xs) => xs.map((x) => x.textContent))).join(' | ');
      const s = await bajar(); const d = leerPdf(s.f);
      return { t: t.slice(0, 300), paginas: d.paginas.length, bien: d.paginas.length === 1 && /iphone\.heic/.test(t) && /Más compatible/.test(t) };
    });
    await paso('6 PDF a imágenes: todas en JPG a 150 DPI → ZIP', async () => {
      await entrar('pdf-imagenes', 'button:has-text("Elegir un PDF")');
      await elegir({ name: 'Apuntes.pdf', mimeType: 'application/pdf', buffer: pdf }, 'button:has-text("Elegir un PDF")');
      await p.waitForSelector('#resumen-pdf-imagenes:has-text("px")'); const res = await p.textContent('#resumen-pdf-imagenes');
      await foto('pdf-imagenes');
      await listo('button:has-text("Convertir")'); const s = await bajar(); const z = leerZip(s.f);
      await foto('pdf-imagenes-listo', '.ventana');
      return { res, nombre: s.nombre, z, bien: s.nombre === 'Apuntes (3 imágenes, 150 DPI).zip' && z.length === 3 && z[0][0] === 'Apuntes - página 01.jpg' && z.every((x) => x[1] === 'JPEG' && x[2] === 1275 && x[3] === 1650) && /3 imágenes de unos 1275 × 1650 px/.test(res) };
    });
    await paso('7 PDF a imágenes: solo la página 2 en PNG a 300 DPI → una imagen', async () => {
      await p.check('#paginas-rango'); await p.fill('#desde', '2'); await p.fill('#hasta', '2');
      await p.check('#dpi-300'); await p.check('#formato-png');
      await p.waitForSelector('button:has-text("Convertir 1 página")');
      await listo('button:has-text("Convertir")'); const titulo = await p.textContent('.ventana-barra');
      const s = await bajar(); const im = leerImagen(s.f);
      // Rango imposible: el botón se desactiva.
      await p.fill('#desde', '3'); await p.fill('#hasta', '1'); const des = await p.isDisabled('button:has-text("Convertir")');
      return { titulo, nombre: s.nombre, im, des, bien: /Imagen lista/.test(titulo) && s.nombre === 'Apuntes - página 02.png' && im.join() === 'PNG,2550,3300' && des };
    });
    await paso('8 sin conexión: las dos herramientas tras descargarlas', async () => {
      const cache = [];
      for (const id of ['imagenes-pdf', 'pdf-imagenes']) {
        await entrar(id, '.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
        await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
        cache.push(...await p.evaluate(async (i) => (await caches.keys()).filter((k) => k.includes(i)), id));
      }
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await entrar('imagenes-pdf', 'button:has-text("Elegir imágenes")');
        await elegir([fx('captura.png')], 'button:has-text("Elegir imágenes")'); await p.waitForSelector('#lista-imagenes li');
        await listo('button:has-text("Crear PDF")'); const a = leerPdf((await bajar()).f);
        await entrar('pdf-imagenes', 'button:has-text("Elegir un PDF")');
        await elegir({ name: 'Apuntes.pdf', mimeType: 'application/pdf', buffer: pdf }, 'button:has-text("Elegir un PDF")');
        await p.waitForSelector('#resumen-pdf-imagenes:has-text("px")'); await listo('button:has-text("Convertir")'); const z = leerZip((await bajar()).f);
        return { cache, paginas: a.paginas.length, zip: z.length, bien: cache.length === 4 && a.paginas.length === 1 && z.length === 3 };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const dirFx = fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b12-fx-')); fixtures(dirFx);
  const pdf = await pdfPrueba();
  await ctl('shellVersion=12&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, dirFx, pdf);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
