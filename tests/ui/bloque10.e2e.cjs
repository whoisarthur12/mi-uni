// Bloque 10: «Firmar PDF» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// PDF de prueba generado con @cantoo/pdf-lib: 3 páginas, la 2 girada 90°. La firma se dibuja con el puntero, se
// coloca arrastrando, con la esquina y con el teclado, y luego pdfium dice dónde quedó la tinta, tal como se ve, para
// compararla con el recuadro que se veía en la pantalla.
// Uso: LANG=C.UTF-8 node tests/ui/bloque10.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };

async function generar() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) { const p = d.addPage([612, 792]); p.drawText(`Hoja ${i}`, { x: 40, y: 740, size: 20, font: f }); if (i === 2) p.setRotation(L.degrees(90)); }
  return Buffer.from(await d.save());
}
// Por página, el recuadro (fracciones de la página tal como se ve) de la tinta azul (firma dibujada) o roja (imagen).
function tinta(file) {
  const py = `import sys,json,pypdfium2 as P
out=[]
for pg in P.PdfDocument(sys.argv[1]):
  im=pg.render(scale=1).to_pil().convert('RGB'); w,h=im.size; px=im.load(); az=[]; ro=[]
  for y in range(0,h,2):
    for x in range(0,w,2):
      R,G,B=px[x,y]
      if B>R+45 and B>G+30: az.append((x,y))
      if R>150 and G<110 and B<110: ro.append((x,y))
  caja=lambda pts: None if len(pts)<5 else [round(min(p[0] for p in pts)/w,3),round(min(p[1] for p in pts)/h,3),round(max(p[0] for p in pts)/w,3),round(max(p[1] for p in pts)/h,3)]
  out.append({"w":w,"h":h,"azul":caja(az),"rojo":caja(ro)})
print(json.dumps(out))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file]).toString());
}
// ¿La tinta [x0,y0,x1,y1] cae dentro del recuadro de pantalla {x,y,w,h} (fracciones), con margen, y lo ocupa bien?
const dentro = (t, r, m = 0.012) => !!t && t[0] >= r.x - m && t[1] >= r.y - m && t[2] <= r.x + r.w + m && t[3] <= r.y + r.h + m && (t[2] - t[0]) > r.w * 0.6;

async function caso(n, pdf, png) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b10-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k, sel) => { if (!process.env.SIN_FOTOS) await (sel ? p.locator(sel) : p).screenshot({ path: path.join(CAPT, `${n}-${k}.png`) }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const elegir = async (archivo, boton = 'button:has-text("Elegir un PDF")') => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(boton)]); await fc.setFiles(archivo); };
  const pagina = () => p.textContent('#pagina-firmar');
  const recuadro = () => p.evaluate(() => { const c = document.querySelector('.firma-caja'); const h = document.querySelector('.hoja-lienzo').getBoundingClientRect(); const b = c.getBoundingClientRect(); return { x: (b.left - h.left) / h.width, y: (b.top - h.top) / h.height, w: b.width / h.width, h: b.height / h.height }; });
  const firmar = async () => { await p.click('button:has-text("Firmar PDF")'); await p.waitForSelector('.ventana :text("PDF listo")', { timeout: 120000 }); };
  const bajar = async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.ventana button:has-text("Descargar")')]); const f = path.join(dir, dl.suggestedFilename()); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), paginas: tinta(f) }; };
  const archivo = { name: 'Contrato de práctica.pdf', mimeType: 'application/pdf', buffer: pdf };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 abrir y elegir el PDF: se abre en la última página', async () => {
      await p.click('a[href="#/m/firmar"]'); await elegir(archivo);
      await p.waitForSelector('.hoja-lienzo.pintada');
      return { pagina: await pagina(), resumen: await p.textContent('#resumen-firmar'), firmas: await p.$$eval('.firma-img', (e) => e.length), poner: await p.isDisabled('button:has-text("Poner la firma")') };
    });
    await paso('1b salir con el diálogo de dibujo abierto no lo deja encima de otra pantalla', async () => {
      await p.click('button:has-text("Dibujar una firma")'); await p.waitForSelector('dialog[open] canvas.trazo');
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta');
      const abiertos = await p.$$eval('dialog', (d) => d.length);
      await p.click('a[href="#/m/firmar"]'); await elegir(archivo); await p.waitForSelector('.hoja-lienzo.pintada');
      return { bien: abiertos === 0, abiertos };
    });
    await paso('2 dibujar la firma con el puntero y guardarla', async () => {
      await p.click('button:has-text("Dibujar una firma")'); await p.waitForSelector('dialog[open] canvas.trazo');
      const vacio = await p.isDisabled('dialog[open] button:has-text("Usar esta firma")');
      const b = await p.locator('canvas.trazo').boundingBox();
      const trazo = async (pts) => { await p.mouse.move(b.x + pts[0][0] * b.width, b.y + pts[0][1] * b.height); await p.mouse.down(); for (const [x, y] of pts.slice(1)) await p.mouse.move(b.x + x * b.width, b.y + y * b.height, { steps: 4 }); await p.mouse.up(); };
      await trazo([[0.1, 0.7], [0.2, 0.3], [0.3, 0.75], [0.4, 0.35], [0.5, 0.7], [0.6, 0.4], [0.75, 0.6], [0.9, 0.5]]);
      await trazo([[0.15, 0.85], [0.85, 0.85]]);
      await foto('dibujo', 'dialog[open]');
      await p.click('dialog[open] button:has-text("Usar esta firma")');
      await p.waitForFunction(() => document.querySelectorAll('.firma-img').length === 1);
      return { vacioAlEmpezar: vacio, firmas: 1, estado: await p.textContent('.estado-fijo [role=status]'), marcada: await p.isChecked('input[name=firma]') };
    });
    let esperado = {};
    await paso('3 colocar en la página 3: arrastrar, esquina y teclado', async () => {
      await p.click('button:has-text("Poner la firma en esta página")'); await p.waitForSelector('.firma-caja:not([hidden])');
      const inicial = await recuadro();
      // Arrastre dentro de la ventana (fuera de ella Firefox no entrega el pointerup; la app lo cubre con buttons === 0).
      await p.evaluate(() => document.querySelector('.firma-caja').scrollIntoView({ block: 'center' }));
      const b = await p.locator('.firma-caja').boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 - 120, Math.max(70, b.y + b.height / 2 - 220), { steps: 8 }); await p.mouse.up();
      const movido = await recuadro();
      // Centrada en pantalla: tras subir la firma, el asa puede quedar bajo la cabecera fija y el clic iría a la cabecera.
      await p.evaluate(() => document.querySelector('.firma-asa').scrollIntoView({ block: 'center' }));
      const a = await p.locator('.firma-asa').boundingBox();
      await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + a.width / 2 + 40, a.y + a.height / 2, { steps: 5 }); await p.mouse.up();
      const agrandado = await recuadro();
      await p.focus('.firma-caja'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowDown');
      esperado[2] = await recuadro();
      await foto('colocada');
      return { inicial, movido, agrandado, final: esperado[2], subio: movido.y < inicial.y - 0.2, crecio: agrandado.w > movido.w + 0.05, bajoConTeclado: esperado[2].y > agrandado.y + 0.04 };
    });
    await paso('3b soltar fuera de la ventana no deja la firma pegada al puntero', async () => {
      await p.evaluate(() => document.querySelector('.firma-caja').scrollIntoView({ block: 'center' }));
      const antes = await recuadro(); const b = await p.locator('.firma-caja').boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down();
      await p.mouse.move(b.x + b.width / 2, -40, { steps: 6 }); await p.mouse.up(); // se suelta por encima de la ventana
      const alSoltar = await recuadro();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 150, { steps: 6 }); // sin botones
      const despues = await recuadro();
      // Se devuelve a donde estaba para que el paso 4 compare con lo esperado.
      await p.evaluate(() => document.querySelector('.firma-caja').scrollIntoView({ block: 'center' }));
      const c = await p.locator('.firma-caja').boundingBox(); const h = await p.locator('.hoja-lienzo').boundingBox();
      await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(h.x + (antes.x + antes.w / 2) * h.width, h.y + (antes.y + antes.h / 2) * h.height, { steps: 6 }); await p.mouse.up();
      esperado[2] = await recuadro();
      return { bien: Math.abs(despues.y - alSoltar.y) < 0.005, alSoltar: alSoltar.y, despues: despues.y };
    });
    await paso('4 también en la página 2 (girada) y firmar', async () => {
      await p.click('button[aria-label="Página anterior"]'); await p.waitForFunction(() => /Página 2 de 3/.test(document.getElementById('pagina-firmar').textContent));
      await p.waitForSelector('.hoja-lienzo.pintada');
      await p.click('button:has-text("Poner la firma en esta página")'); esperado[1] = await recuadro();
      const resumen = await p.textContent('#resumen-firmar'); const boton = await p.textContent('button:has-text("Firmar PDF")');
      await foto('girada');
      await firmar(); const s = await bajar();
      const bien = !s.paginas[0].azul && dentro(s.paginas[1].azul, esperado[1]) && dentro(s.paginas[2].azul, esperado[2]);
      return { resumen, boton, nombre: s.nombre, bien, tinta: s.paginas.map((g) => `${g.w}x${g.h} ${JSON.stringify(g.azul)}`), esperado };
    });
    await paso('5 la firma sigue guardada al volver a entrar; borrarla', async () => {
      await p.reload(); await p.waitForSelector('.rejilla, button:has-text("Elegir un PDF")');
      await p.evaluate(() => { location.hash = '#/m/firmar'; }); await p.waitForSelector('button:has-text("Elegir un PDF")');
      await elegir(archivo); await p.waitForSelector('.hoja-lienzo.pintada'); // la lista de firmas está en el panel del PDF
      await p.waitForFunction(() => document.querySelectorAll('.firma-img').length === 1);
      const elegidaSola = await p.isChecked('input[name=firma]');
      const guardadas = await p.$$eval('.firma-img', (e) => e.length);
      await p.click('.firma-op button:has-text("Borrar")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => document.querySelectorAll('.firma-img').length === 0);
      const enDB = await p.evaluate(async () => { const D = await import('./js/core/db.js'); return ((await D.leer('ajustes', 'firmas')) || []).length; });
      return { guardadas, elegidaSola, trasBorrar: 0, enDB };
    });
    await paso('6 firma con imagen en el mismo sitio de todas las páginas', async () => {
      await elegir(archivo, 'button:has-text("Cambiar")'); await p.waitForSelector('.hoja-lienzo.pintada');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Subir una imagen")')]); await fc.setFiles(png);
      await p.waitForFunction(() => document.querySelectorAll('.firma-img').length === 1);
      await p.click('button:has-text("Poner la firma en esta página")'); await p.click('button:has-text("Mismo sitio en todas")');
      const boton = await p.textContent('button:has-text("Firmar PDF")');
      await firmar(); const s = await bajar();
      return { boton, bien: s.paginas.every((g) => g.rojo), rojo: s.paginas.map((g) => JSON.stringify(g.rojo)) };
    });
    await paso('7 descargar para usar sin conexión y firmar sin red', async () => {
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.click('a[href="#/m/firmar"]');
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /firmar/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/firmar'; }); await p.waitForSelector('button:has-text("Elegir un PDF")');
        await elegir(archivo); await p.waitForSelector('.hoja-lienzo.pintada');
        await p.waitForFunction(() => document.querySelectorAll('.firma-img').length === 1);
        await p.click('button:has-text("Poner la firma en esta página")'); await firmar(); const s = await bajar();
        return { cache, rojoUltima: !!s.paginas[2].rojo };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const pdf = await generar(); await ctl('shellVersion=27&down=false');
  const png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b10-png-')), 'firma.png');
  execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image, ImageDraw; im=Image.new("RGBA",(300,120),(0,0,0,0)); d=ImageDraw.Draw(im); d.ellipse([10,10,290,110], fill=(220,30,30,255)); im.save(sys.argv[1])', png]);
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, pdf, png);
    console.log(n, JSON.stringify(r, null, 1));
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && (v.bien === false || v.subio === false || v.crecio === false || v.bajoConTeclado === false)).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
