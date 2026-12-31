// Bloque 15: «Portadas» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// Perfil y curso de prueba hechos aquí; el PDF y el .docx descargados se revisan en Node (pdf-lib y core/zip.js).
// Uso: LANG=C.UTF-8 node tests/ui/bloque15.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet/;
const PERFIL = { nombre: 'María Fernanda Peña', universidad: 'Universidad Autónoma de Santo Domingo', facultad: 'Facultad de Humanidades', carrera: 'Escuela de Psicología', matricula: '2023-0456', ciudad: 'Santo Domingo, D. N.' };
const CURSOS = [
  { id: 'c1', nombre: 'Metodología de la Investigación', codigo: 'PSI-210', profesor: 'Dr. José Ramírez', seccion: '04', periodo: '' },
  { id: 'c2', nombre: 'Estadística I', codigo: 'MAT-150', profesor: 'Lic. Ana Gómez', seccion: '01', periodo: '' },
];
const TITULO = 'Efectos del uso de redes sociales en el rendimiento académico';

async function revisar(archivo) {
  const buf = fs.readFileSync(archivo);
  if (buf.subarray(0, 4).toString() === '%PDF') {
    const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
    const d = await L.PDFDocument.load(buf);
    return { tipo: 'pdf', paginas: d.getPageCount(), tamano: Object.values(d.getPage(0).getSize()).map(Math.round), titulo: d.getTitle(), autor: d.getAuthor() };
  }
  const { readZip } = await import(path.join(__dirname, '../../js/core/zip.js'));
  const partes = {};
  for (const z of await readZip(new Blob([buf]))) partes[z.name] = await (await z.blob()).text();
  const doc = partes['word/document.xml'] || '';
  return { tipo: 'docx', partes: Object.keys(partes).sort(), textos: [...doc.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]), encabezado: !!partes['word/header1.xml'], logo: Object.keys(partes).some((k) => k.startsWith('word/media/logo')), fuente: (partes['word/styles.xml'] || '').match(/w:ascii="([^"]+)"/)?.[1], margen: doc.match(/w:top="(\d+)"/)?.[1] };
}

async function caso(n, logoPng) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b15-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const val = (id) => p.inputValue(`#f-${id}`);
  let turno = 0;
  // Espera a que la vista previa se vuelva a dibujar después del último cambio.
  const previa = async () => { const antes = await p.evaluate(() => document.querySelector('#vista').dataset.listo || '0'); await p.waitForFunction((a) => (document.querySelector('#vista').dataset.listo || '0') !== a, antes, { timeout: 30000 }).catch(() => {}); };
  const descargar = async (boton) => {
    await p.click(`button:has-text("${boton}")`); await p.waitForSelector('#resultado-portada:not([hidden]) .ventana');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#resultado-portada button:has-text("Descargar")')]);
    const f = path.join(dir, `bajada-${++turno}-${d.suggestedFilename()}`); await d.saveAs(f);
    return { nombre: d.suggestedFilename(), ...(await revisar(f)) };
  };
  const entrar = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate(() => { location.hash = '#/m/portadas'; }); await p.waitForSelector('#f-titulo'); await p.waitForFunction(() => document.querySelector('#vista').dataset.listo, null, { timeout: 30000 }); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await p.evaluate(async ({ perfil, cursos }) => { const A = await import('./js/core/ajustes.js'); await A.cargarAjustes(); await A.guardarAjustes({ perfil, cursos }); }, { perfil: PERFIL, cursos: CURSOS });
    await paso('1 se llena con el perfil y el curso; cambiar de curso actualiza; lo escrito a mano se respeta', async () => {
      await p.click('a[href="#/m/portadas"]'); await p.waitForSelector('#f-titulo');
      const sinCurso = { autor: await val('autor'), uni: await val('universidad'), materia: await val('materia'), fecha: await val('fecha') };
      await p.selectOption('#curso', 'c1'); const c1 = { materia: await val('materia'), prof: await val('profesor'), cod: await val('codigo') };
      await p.fill('#f-autor', 'María F. Peña y Juan Pérez');
      await p.selectOption('#curso', 'c2'); const c2 = { materia: await val('materia'), prof: await val('profesor'), autor: await val('autor') };
      await p.evaluate(async () => { const A = await import('./js/core/ajustes.js'); await A.guardarAjustes({ perfil: { ciudad: 'Santiago de los Caballeros' } }); });
      await p.waitForFunction(() => document.querySelector('#f-ciudad').value === 'Santiago de los Caballeros');
      await p.selectOption('#curso', 'c1'); await p.fill('#f-titulo', TITULO); await previa();
      await foto('apa');
      return { sinCurso, c1, c2, bien: sinCurso.autor === PERFIL.nombre && sinCurso.uni === PERFIL.universidad && sinCurso.materia === '' && /^\d{4}-\d{2}-\d{2}$/.test(sinCurso.fecha)
        && c1.materia === 'Metodología de la Investigación' && c1.prof === 'Dr. José Ramírez' && c1.cod === 'PSI-210'
        && c2.materia === 'Estadística I' && c2.prof === 'Lic. Ana Gómez' && c2.autor === 'María F. Peña y Juan Pérez' };
    });
    await paso('2 APA 7 en PDF: una página Carta, título y autor en los metadatos', async () => {
      const d = await descargar('Crear el PDF');
      return { ...d, bien: d.tipo === 'pdf' && d.paginas === 1 && d.tamano.join('x') === '612x792' && d.titulo === TITULO && d.autor === 'María F. Peña y Juan Pérez' && d.nombre === 'Portada - Efectos del uso de redes sociales en el rendimiento.pdf' };
    });
    await paso('3 APA 7 en Word: elementos en orden, número de página en el encabezado', async () => {
      const d = await descargar('Crear el Word');
      const esperado = [TITULO, 'María F. Peña y Juan Pérez', 'Facultad de Humanidades, Universidad Autónoma de Santo Domingo', 'PSI-210: Metodología de la Investigación', 'Dr. José Ramírez'];
      return { textos: d.textos, encabezado: d.encabezado, fuente: d.fuente, bien: d.tipo === 'docx' && esperado.every((t, i) => d.textos[i] === t) && /^\d{1,2} de [a-z]+ de \d{4}$/.test(d.textos[5]) && d.textos.length === 6 && d.encabezado && d.fuente === 'Times New Roman' };
    });
    await paso('4 con logo: se elige un PNG, sale en la vista previa y en el Word', async () => {
      await p.selectOption('#plantilla', 'logo'); await p.waitForSelector('#caja-logo:not([hidden])');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir el logo")')]);
      await fc.setFiles({ name: 'logo-uni.png', mimeType: 'image/png', buffer: logoPng }); await p.waitForFunction(() => /logo-uni.png/.test(document.querySelector('#logo-nombre').textContent)); await previa();
      const d = await descargar('Crear el Word'); await foto('logo');
      return { textos: d.textos.slice(0, 3), logo: d.logo, bien: d.logo && d.textos[0] === 'UNIVERSIDAD AUTÓNOMA DE SANTO DOMINGO' && d.textos.includes('Presentado por:') && d.textos.includes('Matrícula: 2023-0456') && !d.encabezado };
    });
    await paso('5 plantilla propia: Arial y 3 cm, se recuerda al volver, con su logo; luego se borra', async () => {
      await p.click('summary:has-text("Letra, márgenes y papel")'); await p.selectOption('#a-fuente', 'Arial'); await p.fill('#a-margen', '3');
      await p.click('button:has-text("Guardar como plantilla propia")'); await p.fill('dialog input', 'Portada de mi universidad'); await p.click('dialog button:has-text("Guardar")');
      await p.waitForFunction(() => /guardada/.test(document.querySelector('.estado-fijo [role="status"]').textContent));
      await p.selectOption('#plantilla', 'sobria'); await entrar();
      const recordado = { plantilla: await p.inputValue('#plantilla'), autor: await val('autor'), titulo: await val('titulo') };
      await p.selectOption('#plantilla', 'apa'); await p.selectOption('#plantilla', { label: 'Portada de mi universidad' }); await previa();
      const propia = { fuente: await p.inputValue('#a-fuente'), margen: await p.inputValue('#a-margen'), logo: await p.textContent('#logo-nombre') };
      const d = await descargar('Crear el Word');
      await p.click('button:has-text("Borrar esta plantilla")'); await p.click('dialog button:has-text("Borrar")');
      await p.waitForFunction(() => /borrada/.test(document.querySelector('.estado-fijo [role="status"]').textContent));
      const quedan = await p.$$eval('#plantilla option', (os) => os.map((o) => o.textContent));
      return { recordado, propia, fuente: d.fuente, margen: d.margen, quedan, bien: recordado.plantilla === 'sobria' && recordado.autor === 'María F. Peña y Juan Pérez' && recordado.titulo === TITULO
        && propia.fuente === 'Arial' && propia.margen === '3' && /logo-uni/.test(propia.logo) && d.fuente === 'Arial' && d.margen === '1701' && d.logo && !quedan.includes('Portada de mi universidad') };
    });
    await paso('6 un título enorme avisa que no cabe en una página', async () => {
      // El título admite 300 letras: para que no quepa, plantilla sobria (título 1,6 veces más grande), 14 pt, doble y 4 cm.
      if (!(await p.$eval('details.plegable', (d) => d.open))) await p.click('summary:has-text("Letra, márgenes y papel")');
      await p.selectOption('#plantilla', 'sobria'); await p.selectOption('#a-tamano', '14'); await p.selectOption('#a-interlineado', '2'); await p.fill('#a-margen', '4');
      await p.fill('#f-titulo', 'Una palabra '.repeat(30).slice(0, 300).trim()); await previa();
      const aviso = await p.textContent('#aviso-portada'); const oculto = await p.$eval('#aviso-portada', (e) => e.hidden);
      await p.fill('#f-titulo', TITULO); await p.fill('#a-margen', '2.54'); await previa();
      return { aviso, bien: !oculto && /No cabe en una página/.test(aviso) && await p.$eval('#aviso-portada', (e) => e.hidden) };
    });
    await paso('7 sin conexión tras descargar la herramienta: vista previa y PDF', async () => {
      await entrar();
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /portadas/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/portadas'; }); await p.waitForSelector('#f-titulo');
        await p.waitForFunction(() => document.querySelector('#vista').dataset.listo, null, { timeout: 30000 });
        const d = await descargar('Crear el PDF');
        return { cache, paginas: d.paginas, bien: cache.length === 2 && d.paginas === 1 };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  // PNG de prueba de 4 × 3 píxeles hecho con un PDF de pdf-lib no sirve; se arma uno mínimo a mano (zlib de Node).
  const zlib = require('zlib'); void L;
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const trozo = (tipo, datos) => { const t = Buffer.from(tipo); const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, datos]))); return Buffer.concat([l, t, datos, c]); };
  const W = 40, H = 30; const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  const filas = Buffer.concat(Array.from({ length: H }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(W * 3, 0x30)])));
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ihdr), trozo('IDAT', zlib.deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
  await ctl('shellVersion=24&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, png);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
