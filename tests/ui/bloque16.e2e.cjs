// Bloque 16: «Citas y bibliografía» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// La red de CrossRef, Open Library y Google Books se simula con ctx.route: ninguna consulta sale de verdad.
// Uso: LANG=C.UTF-8 node tests/ui/bloque16.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet/;
const METADATOS = /^https:\/\/(api\.crossref\.org|openlibrary\.org|www\.googleapis\.com)\//;
const CROSSREF = { type: 'journal-article', title: 'Efectos del <i>sueño</i> en estudiantes universitarios', 'container-title': 'Revista Caribeña de Psicología', author: [{ family: 'Peña', given: 'María' }, { family: 'Ruiz', given: 'Juan' }], issued: { 'date-parts': [[2021, 6]] }, volume: '5', issue: '2', page: '33-47', publisher: 'X' };
const OPENLIB = { 'ISBN:9788437604947': { title: 'Cien años de soledad', authors: [{ name: 'Gabriel García Márquez' }], publishers: [{ name: 'Cátedra' }], publish_date: '1967' } };

async function caso(n, bibFixture, mods) {
  const r = {}; const errs = []; const ajenas = []; const consultas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b16-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  let redMetadatos = 'ok';
  // La simulación se activa SOLO alrededor de cada búsqueda: con ctx.route activo, WebKit no arranca workers que nacen de un
  // blob: y Firefox salta el service worker (limitaciones de Playwright, no de la app; comprobado aparte).
  const simular = async (route) => {
    const u = route.request().url(); consultas.push({ url: u, referer: route.request().headers().referer || null, cookie: route.request().headers().cookie || null });
    if (redMetadatos === 'caida') return route.abort('internetdisconnected');
    const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (u.includes('crossref')) return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(CROSSREF) });
    if (u.includes('openlibrary')) return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(u.includes('9788437604947') ? OPENLIB : {}) });
    return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ totalItems: 0 }) });
  };
  // WebKit, además, no deja interceptar las peticiones de una página controlada por un service worker (aunque el SW no las
  // responda): ahí se sustituye fetch solo para esos tres hosts. Chromium y Firefox prueban el camino real (CSP incluida).
  const conRed = async (fn) => {
    if (n === 'webkit') {
      await p.evaluate(([caida, respuestas]) => { self.__simular = { caida, respuestas, vistas: [] }; }, [redMetadatos === 'caida', { crossref: CROSSREF, openlibrary: OPENLIB }]);
      try { return await fn(); } finally {
        for (const v of await p.evaluate(() => { const x = self.__simular?.vistas || []; self.__simular = null; return x; })) consultas.push(v);
      }
    }
    await ctx.route(METADATOS, simular); try { return await fn(); } finally { await ctx.unroute(METADATOS, simular); }
  };
  if (n === 'webkit') await ctx.addInitScript((re) => {
    const real = self.fetch; const hosts = new RegExp(re);
    self.fetch = function (url, init = {}) {
      const s = self.__simular; const u = String(url?.url || url);
      if (!s || !hosts.test(u)) return real.apply(this, arguments);
      s.vistas.push({ url: u, referer: init.referrerPolicy === 'no-referrer' ? null : 'enviado', cookie: init.credentials === 'omit' ? null : 'posible' });
      if (s.caida) return Promise.reject(new TypeError('Load failed'));
      const cuerpo = u.includes('crossref') ? s.respuestas.crossref : u.includes('openlibrary') ? (u.includes('9788437604947') ? s.respuestas.openlibrary : {}) : { totalItems: 0 };
      return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    };
  }, METADATOS.source);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { const u = q.url(); if (!u.startsWith('http://localhost:8770/') && !/^(data|blob):/.test(u) && !METADATOS.test(u)) ajenas.push(u); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const estado = () => p.textContent('.estado-fijo p');
  const esperarEstado = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout: 30000 });
  const bib = () => p.$$eval('#bibliografia .referencia', (els) => els.map((e) => e.textContent));
  // Espera a que la bibliografía se vuelva a pintar después del último cambio.
  const repintado = async (fn) => { const antes = await p.evaluate(() => document.querySelector('#bibliografia').dataset.listo || '0'); await fn(); await p.waitForFunction((a) => (document.querySelector('#bibliografia').dataset.listo || '0') !== a, antes, { timeout: 30000 }); };
  let turno = 0;
  const bajar = async (boton) => {
    await p.click(boton); await p.waitForSelector('#resultado-citas:not([hidden]) .ventana');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#resultado-citas button:has-text("Descargar")')]);
    const f = path.join(dir, `bajada-${++turno}-${d.suggestedFilename()}`); await d.saveAs(f); return { nombre: d.suggestedFilename(), archivo: f };
  };
  const entrar = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate(() => { location.hash = '#/m/citas'; }); await p.waitForSelector('#doi-isbn'); await p.waitForFunction(() => document.querySelector('#bibliografia .referencia, #bibliografia .suave'), null, { timeout: 30000 }); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 importar BibTeX: 20 fuentes, APA 7 ordenada, con cursivas y «y»; reimportar no duplica', async () => {
      await p.click('a[href="#/m/citas"]'); await p.waitForSelector('#doi-isbn');
      const vacio = await p.textContent('#bibliografia');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-importar')]); await fc.setFiles(bibFixture);
      await esperarEstado(/BibTeX: 20 fuentes nuevas/); await p.waitForFunction(() => document.querySelectorAll('#bibliografia .referencia').length === 20, null, { timeout: 30000 });
      const textos = await bib(); const orden = [...textos].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
      const cursivas = await p.$$eval('#bibliografia i', (els) => els.map((e) => e.textContent));
      const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-importar')]); await fc2.setFiles(bibFixture);
      await esperarEstado(/0 fuentes nuevas, 20 ya estaban/);
      const conteo = await p.textContent('#conteo-fuentes');
      await foto('1-biblioteca');
      return { vacio: /Todavía no tienes fuentes/.test(vacio), n: textos.length, conteo, primera: textos[0].slice(0, 60), cursivas: cursivas.length,
        bien: textos.length === 20 && JSON.stringify(textos) === JSON.stringify(orden) && cursivas.includes('Nature') && cursivas.includes('Cien años de soledad')
          && textos.some((t) => /Fernández Collado, C\. y Baptista Lucio, P\. \(2014\)/.test(t)) && /^20 fuentes · 20 en la bibliografía/.test(conteo) };
    });
    await paso('2 DOI: aviso de red visible; solo se envía el DOI; revisar antes de guardar', async () => {
      const aviso = await p.textContent('#aviso-red');
      await p.fill('#doi-isbn', 'https://doi.org/10.5555/rcp.2021.33');
      await conRed(async () => { await p.click('#b-buscar'); await p.waitForSelector('#form-fuente:not([hidden]) #f-revisar'); });
      const datos = { tipo: await p.inputValue('#f-tipo'), titulo: await p.inputValue('#f-title'), revista: await p.inputValue('#f-containertitle'), revisar: await p.textContent('#f-revisar') };
      await p.waitForFunction(() => /Peña, M\. y Ruiz, J\. \(2021\)/.test(document.querySelector('#f-vista').textContent), null, { timeout: 20000 });
      await foto('2-doi');
      await repintado(() => p.click('#b-guardar'));
      const c = consultas.at(-1);
      return { aviso: aviso.slice(0, 60), datos, consulta: c, total: (await bib()).length,
        bien: /solo ese número/.test(aviso) && datos.tipo === 'article-journal' && datos.titulo === 'Efectos del sueño en estudiantes universitarios' && /CrossRef/.test(datos.revisar)
          && c.url === 'https://api.crossref.org/works/10.5555%2Frcp.2021.33/transform/application/vnd.citationstyles.csl+json' && !c.referer && !c.cookie && (await bib()).length === 21 };
    });
    await paso('3 ISBN: Open Library; un ISBN mal escrito no sale a la red', async () => {
      const antes = consultas.length;
      await p.fill('#doi-isbn', '978-84-376-0494-8'); await p.click('#b-buscar'); const malo = await estado();
      await p.fill('#doi-isbn', '978-84-376-0494-7');
      await conRed(async () => { await p.click('#b-buscar'); await p.waitForSelector('#form-fuente:not([hidden]) #f-revisar'); });
      const d = { tipo: await p.inputValue('#f-tipo'), ape: await p.inputValue('#f-author input[placeholder="Apellidos"]'), nom: await p.inputValue('#f-author input[placeholder="Nombre"]'), editorial: await p.inputValue('#f-publisher') };
      // El apellido compuesto hay que corregirlo a mano (se avisa en «Revisa…»).
      await p.fill('#f-author input[placeholder="Apellidos"]', 'García Márquez'); await p.fill('#f-author input[placeholder="Nombre"]', 'Gabriel');
      await p.click('#b-guardar'); await p.waitForSelector('dialog[open]', { timeout: 5000 }).catch(() => null);
      const dialogo = await p.$('dialog[open]'); const textoDialogo = dialogo ? await dialogo.textContent() : '';
      if (dialogo) await p.click('dialog[open] button:has-text("Cancelar")');
      await p.click('#form-fuente button:has-text("Cancelar")');
      return { malo, d, dialogo: textoDialogo.slice(0, 120), consultas: consultas.slice(antes).map((c) => c.url.replace(/\?.*/, '')),
        bien: /no parece un DOI/.test(malo) && consultas.length - antes === 1 && d.tipo === 'book' && d.ape === 'Márquez' && d.nom === 'Gabriel García' && d.editorial === 'Cátedra' && /Ya tienes esta fuente/.test(textoDialogo) };
    });
    await paso('4 a mano: autor institución, vista previa en vivo, etiquetas', async () => {
      await p.click('#b-mano'); await p.selectOption('#f-tipo', 'report');
      await p.check('#f-author input[type="checkbox"]'); await p.fill('#f-author input[placeholder="Nombre de la institución"]', 'Ministerio de Educación Superior, Ciencia y Tecnología');
      await p.fill('#f-title', 'Informe general sobre estadísticas de educación superior 2023'); await p.fill('#f-issued', '2024');
      await p.fill('#f-URL', 'https://mescyt.gob.do/informe-2023');
      await p.click('summary:has-text("Proyecto, etiquetas y notas")'); await p.fill('#f-etiquetas', 'Tesis, Capítulo 1');
      await p.waitForFunction(() => /^Ministerio de Educación Superior, Ciencia y Tecnología\. \(2024\)/.test(document.querySelector('#f-vista').textContent), null, { timeout: 20000 });
      const vista = await p.textContent('#f-vista');
      await repintado(() => p.click('#b-guardar'));
      await p.fill('#buscar-fuente', 'capitulo'); await p.waitForFunction(() => document.querySelectorAll('#lista-fuentes .fuente').length === 1, null, { timeout: 10000 });
      const filtrada = await p.textContent('#lista-fuentes'); const conteo = await p.textContent('#conteo-fuentes');
      await p.fill('#buscar-fuente', ''); await p.waitForFunction(() => document.querySelectorAll('#lista-fuentes .fuente').length === 22, null, { timeout: 10000 });
      return { vista: vista.slice(0, 120), conteo, bien: /Ministerio/.test(filtrada) && /tesis · capítulo 1/.test(filtrada) && /^1 de 22 fuentes/.test(conteo) };
    });
    await paso('5 citar: entre paréntesis y narrativa, con página', async () => {
      const fila = p.locator('#lista-fuentes .fuente', { hasText: 'Kucsko' });
      await fila.locator('button:has-text("Citar")').click(); await p.waitForSelector('#cita-salida .referencia');
      const sin = await p.$$eval('#cita-salida .referencia', (e) => e.map((x) => x.textContent));
      await p.fill('#cita-pagina', '55'); await p.waitForFunction(() => /p\. 55/.test(document.querySelector('#cita-salida').textContent), null, { timeout: 10000 });
      const con = await p.$$eval('#cita-salida .referencia', (e) => e.map((x) => x.textContent));
      await foto('5-citar');
      await p.click('#cita button:has-text("Cerrar")');
      return { sin, con, bien: sin[0] === '(Kucsko y Maurer, 2013)' && sin[1] === 'Kucsko y Maurer (2013)' && con[0] === '(Kucsko y Maurer, 2013, p. 55)' && con[1] === 'Kucsko y Maurer (2013, p. 55)' };
    });
    await paso('6 desmarcar una fuente la saca; IEEE numera y se recuerda al volver', async () => {
      await repintado(() => p.locator('#lista-fuentes .fuente', { hasText: 'Gaarder' }).locator('input[type="checkbox"]').uncheck());
      const n = (await bib()).length; const sinGaarder = !(await bib()).some((t) => t.includes('Gaarder'));
      await repintado(() => p.selectOption('#estilo', 'ieee'));
      const ieee = await bib(); const titulo = await p.textContent('#t-bib');
      await entrar(); const recordado = await p.inputValue('#estilo'); const ieee2 = (await bib())[0];
      await repintado(() => p.selectOption('#estilo', 'apa6'));
      const apa6 = (await bib()).find((t) => t.startsWith('Hernández'));
      await repintado(() => p.selectOption('#estilo', 'apa'));
      return { n, ieee0: ieee[0].slice(0, 70), recordado, apa6, bien: n === 21 && sinGaarder && /^\[1\] /.test(ieee[0]) && titulo === 'Referencias' && recordado === 'ieee' && /^\[1\] /.test(ieee2) && /McGraw-Hill/.test(apa6) };
    });
    await paso('7 Word con sangría francesa y cursivas; BibTeX exportado se vuelve a leer igual', async () => {
      const textos = await bib();
      const w = await bajar('#b-docx');
      const { readZip } = await import(path.join(__dirname, '../../js/core/zip.js'));
      const partes = {}; for (const z of await readZip(new Blob([fs.readFileSync(w.archivo)]))) partes[z.name] = await (await z.blob()).text();
      const doc = partes['word/document.xml'];
      const sangrias = (doc.match(/<w:ind w:left="720" w:hanging="720"\/>/g) || []).length;
      const b = await bajar('#b-exp-bib');
      const { deBibtex } = await import(mods.formatos); const { normalizarCSL } = await import(mods.modelo);
      const vuelta = deBibtex(fs.readFileSync(b.archivo, 'utf8')).map((x, i) => normalizarCSL(x, `v${i}`));
      const titulosPagina = await p.evaluate(async () => { const F = await import('./js/core/fuentes.js'); const fs = await F.listarFuentes(); return fs.map((f) => f.csl.title).sort(); });
      return { word: w.nombre, sangrias, bib: b.nombre, vuelta: vuelta.length,
        bien: w.nombre === 'Referencias (APA 7.ª edición español).docx' && sangrias === textos.length && /<w:i\/><w:iCs\/><\/w:rPr><w:t xml:space="preserve">Nature<\/w:t>/.test(doc) && /w:line="480"/.test(partes['word/styles.xml'])
          && vuelta.length === 21 && vuelta.every((x) => titulosPagina.includes(x.title)) };
    });
    await paso('8 la copia completa lleva las fuentes', async () => {
      const k = await p.evaluate(async () => { const B = await import('./js/core/backup.js'); const r = await B.exportarTodo(); return (await B.leerRespaldo(new File([r.zip], r.nombre))).fuentes; });
      return { fuentes: k, bien: k === 22 };
    });
    await paso('9 sin conexión tras descargar la herramienta: bibliografía y Word; buscar avisa', async () => {
      await entrar();
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /citas/.test(k)));
      await sinRed(n, ctx, true); redMetadatos = 'caida';
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/citas'; }); await p.waitForSelector('#doi-isbn');
        await p.waitForFunction(() => document.querySelectorAll('#bibliografia .referencia').length === 21, null, { timeout: 30000 });
        await p.fill('#doi-isbn', '10.1038/nature12373');
        await conRed(async () => { await p.click('#b-buscar'); await esperarEstado(/[Ss]in conexión/); }); const msg = await estado();
        const w = await bajar('#b-docx');
        await foto('9-sin-red');
        return { cache, msg, word: w.nombre, bien: cache.length === 2 && /a mano/.test(msg) };
      } finally { await sinRed(n, ctx, false); redMetadatos = 'ok'; }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const raiz = path.join(__dirname, '../..');
  const mods = { formatos: path.join(raiz, 'js/engines/citas/formatos.js'), modelo: path.join(raiz, 'js/core/fuentes-modelo.js') };
  const { aBibtex } = await import(mods.formatos);
  const veinte = JSON.parse(fs.readFileSync(path.join(raiz, 'tests/fixtures/fuentes-20.json'), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b16-fx-'));
  const bibFixture = path.join(tmp, 'mis-fuentes.bib'); fs.writeFileSync(bibFixture, aBibtex(veinte));
  await ctl('shellVersion=21&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, bibFixture, mods);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
