// Pantallas de la app para tools/auditar.cjs. Uso: node tools/auditar.cjs tests/ui/app.auditoria.cjs
const FX_ESC = process.env.FX_ESCANER; // fotos sintéticas del escáner (tests/ui/bloque19.e2e.cjs las genera)
const FX = process.env.FX_S12; // PDFs sintéticos de spikes/s12-pdf (opcional: sin ellos no se auditan las pantallas del Compresor con archivo)
// Volver a montar el módulo: ir a #/ y regresar (si la URL no cambia, la página conserva el estado anterior).
const conPdf = (f) => async (p) => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla'); await p.evaluate(() => { location.hash = '#/m/compresor'; }); await p.waitForSelector('text=Elegir un PDF'); await p.setInputFiles('input[type=file][accept*=pdf]', `${FX}/${f}`); };
module.exports = {
  url: 'http://localhost:8770/mi-uni/',
  pantallas: [
    { nombre: 'inicio', hash: '#/' },
    { nombre: 'buscar-sin-resultados', hash: '#/', preparar: async (p) => { await p.fill('input[type=search]', 'zzz'); } },
    { nombre: 'compresor', hash: '#/m/compresor', preparar: (p) => p.waitForSelector('.descarga', { timeout: 15000 }) },
    ...(FX ? [
      { nombre: 'compresor-opciones', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-30mb-a.pdf')(p); await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 60000 }); } },
      { nombre: 'compresor-manual', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-30mb-a.pdf')(p); await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 60000 }); await p.click('text=Manual'); } },
      { nombre: 'compresor-resultado', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-texto-30p.pdf')(p); await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 60000 }); await p.click('text=Manual'); await p.click('button:has-text("Comprimir")'); await p.waitForSelector('.comp-marco canvas', { timeout: 120000 }); } },
      { nombre: 'compresor-escalera', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-30mb-a.pdf')(p); await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 60000 }); await p.fill('#objetivo', '0,3'); await p.click('button:has-text("Comprimir")'); await p.waitForSelector('.ventana', { timeout: 300000 }); } },
      { nombre: 'compresor-contrasena', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-cifrado-usuario.pdf')(p); await p.waitForSelector('dialog'); } },
      { nombre: 'compresor-danado', hash: '#/m/compresor', preparar: async (p) => { await conPdf('sint-corrupto.pdf')(p); await p.waitForSelector('.estado-error', { timeout: 30000 }); } },
    ] : []),
    { nombre: 'proyectos-vacio', hash: '#/proyectos', preparar: (p) => p.waitForSelector('.vacio, .tarjeta-proy') },
    { nombre: 'dialogo-nuevo', hash: '#/proyectos', preparar: async (p) => { await p.waitForSelector('.vacio, .tarjeta-proy'); await p.click('button:has-text("proyecto")'); await p.waitForSelector('dialog'); await p.click('dialog button[value=ok]'); await p.waitForSelector('.dialogo-error:not([hidden])'); } },
    { nombre: 'proyecto-con-archivo', hash: '#/proyectos', preparar: async (p) => {
      const id = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const pr = (await P.listarProyectos())[0] || await P.crearProyecto('Tesis, capítulo 2'); if (!(await P.listarRecursos(pr.id)).length) await P.guardarRecurso(pr.id, new Blob([new Uint8Array(200000)], { type: 'application/pdf' }), { nombre: 'informe.pdf', origen: 'compresor' }); return pr.id; });
      await p.evaluate((i) => { location.hash = `#/proyectos/${i}`; }, id); await p.waitForSelector('.recurso'); } },
    { nombre: 'proyectos-lista', hash: '#/proyectos', preparar: (p) => p.waitForSelector('.tarjeta-proy') },
    { nombre: 'inicio-con-proyectos', hash: '#/', preparar: (p) => p.waitForSelector('.lista') },
    { nombre: 'buscar-resultados', hash: '#/', preparar: async (p) => { await p.waitForSelector('.lista'); await p.fill('input[type=search]', 'informe'); await p.waitForSelector('text=Archivos'); } },
    { nombre: 'proyecto-resaltado', hash: '#/', preparar: async (p) => { await p.waitForSelector('.lista'); await p.fill('input[type=search]', 'informe'); await p.click('#contenido .fila-proy a[href*=archivo]'); await p.waitForSelector('.recurso[aria-current]'); } },
    { nombre: 'diagnostico-apagado', hash: '#/ajustes/diagnostico', preparar: (p) => p.waitForSelector('#diag-activo') },
    { nombre: 'diagnostico-con-datos', hash: '#/ajustes/diagnostico', preparar: async (p) => {
      await p.waitForSelector('#diag-activo'); if (!(await p.isChecked('#diag-activo'))) { await p.check('#diag-activo'); await p.waitForTimeout(100); }
      await p.evaluate(async () => { const D = await import('./js/core/diag.js'); for (let i = 0; i < 12; i++) D.diag('compresor:fin', { modulo: 'compresor', exito: i !== 3, duracionMs: 3000 + i * 700 }); await D.diagAlDia(); });
      await p.evaluate(() => { location.hash = '#/ajustes'; }); await p.waitForSelector('.panel-ajustes'); await p.evaluate(() => { location.hash = '#/ajustes/diagnostico'; }); await p.waitForSelector('#contenido .lista .recurso'); } },
    { nombre: 'ajustes', hash: '#/ajustes', preparar: (p) => p.waitForSelector('.panel-ajustes') },
    { nombre: 'ajustes-perfil', hash: '#/ajustes/perfil', preparar: (p) => p.waitForSelector('[data-clave=nombre]') },
    { nombre: 'ajustes-apariencia', hash: '#/ajustes/apariencia', preparar: (p) => p.waitForSelector('.segmentos') },
    { nombre: 'ajustes-app', hash: '#/ajustes/app', preparar: (p) => p.waitForSelector('text=Buscar actualización') },
    { nombre: 'ajustes-guardado', hash: '#/ajustes/formato', preparar: async (p) => { await p.waitForSelector('[data-clave=papel]'); await p.selectOption('[data-clave=papel]', 'a4'); await p.waitForFunction(() => /Guardado/.test(document.querySelector('.estado-fijo p')?.textContent || '')); } },
    { nombre: 'cursos-vacio', hash: '#/ajustes/cursos', preparar: (p) => p.waitForSelector('text=Añadir curso') },
    { nombre: 'curso-formulario', hash: '#/ajustes/cursos', preparar: async (p) => { await p.click('text=Añadir curso'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await p.waitForSelector('dialog[open] .dialogo-error:not([hidden])'); } },
    { nombre: 'cursos-lista', hash: '#/ajustes/cursos', preparar: async (p) => {
      await p.evaluate(async () => { const A = await import('./js/core/ajustes.js'); const M = await import('./js/core/ajustes-modelo.js'); const a = await A.cargarAjustes();
        let c = M.ponerCurso(a.cursos, { id: 'qui201', nombre: 'Química Orgánica', codigo: 'QUI-201', profesor: 'Dra. Peña', seccion: '03', periodo: '2027-1' });
        c = M.ponerCurso(c, { id: 'his', nombre: 'Historia Dominicana', archivado: true }); await A.guardarAjustes({ cursos: c }); });
      await p.evaluate(() => { location.hash = '#/ajustes'; }); await p.waitForSelector('.panel-ajustes'); await p.evaluate(() => { location.hash = '#/ajustes/cursos'; }); await p.waitForSelector('.recurso-apilado'); } },
    { nombre: 'nuevo-proyecto-plantilla', hash: '#/proyectos', preparar: async (p) => { await p.waitForSelector('.vacio, .tarjeta-proy'); await p.click('button:has-text("proyecto")'); await p.waitForSelector('dialog[open] select'); } },
    { nombre: 'papelera', hash: '#/proyectos', preparar: async (p) => {
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const x = await P.crearProyecto('Borrador viejo', { plantilla: 'libre' });
        await P.guardarRecurso(x.id, new Blob([new Uint8Array(30000)], { type: 'application/pdf' }), { nombre: 'intento 1.pdf' }); await P.aPapeleraProyecto(x.id);
        const [y] = await P.listarProyectos(); const r = await P.guardarRecurso(y.id, new Blob([new Uint8Array(20000)], { type: 'application/pdf' }), { nombre: 'notas sueltas.pdf' }); await P.aPapeleraRecurso(r.id); });
      await p.evaluate(() => { location.hash = '#/proyectos/papelera'; }); await p.waitForSelector('text=Vaciar papelera'); } },
    { nombre: 'ajustes-almacen', hash: '#/ajustes/almacenamiento', preparar: async (p) => { await p.waitForSelector('#uso-proyectos'); await p.waitForFunction(() => !document.querySelector('#uso-proyectos')?.closest('.grupo').textContent.includes('Calculando')); } },
    { nombre: 'ajustes-red', hash: '#/ajustes/red', preparar: (p) => p.waitForSelector('#consultas-externas') },
    { nombre: 'ajustes-copias', hash: '#/ajustes/copias', preparar: (p) => p.waitForSelector('text=Restaurar una copia') },
    { nombre: 'exportar-contrasena', hash: '#/ajustes/copias', preparar: async (p) => { await p.click('text=Exportar todo'); await p.waitForSelector('dialog[open] input[type=password]'); await p.fill('#dlg-c0', 'abc'); await p.fill('#dlg-c1', 'abd'); await p.click('dialog[open] button[value=ok]'); await p.waitForSelector('dialog[open] .dialogo-error:not([hidden])'); } },
    { nombre: 'comparador-vacio', hash: '#/m/comparador', preparar: (p) => p.waitForSelector('#b-comparar') },
    { nombre: 'comparador-resultado', hash: '#/m/comparador', preparar: async (p) => {
      await p.waitForSelector('#b-comparar');
      await p.fill('#texto-a', 'El gato come pescado.\nSegundo párrafo igual.\nEste se borra.'); await p.fill('#texto-b', 'La gata come pescado fresco.\nSegundo párrafo igual.\nUno nuevo.');
      await p.click('#b-comparar'); await p.waitForSelector('#vista-comparar ins'); await p.click('#b-siguiente'); } },
    { nombre: 'comparador-lado', hash: '#/m/comparador', preparar: async (p) => {
      await p.waitForSelector('#b-comparar');
      await p.fill('#texto-a', 'El gato come pescado.\nSegundo párrafo igual.'); await p.fill('#texto-b', 'La gata come pescado fresco.\nSegundo párrafo igual.');
      await p.click('#b-comparar'); await p.waitForSelector('#vista-comparar ins'); await p.check('#vista-lado'); await p.check('#solo-cambios'); await p.waitForSelector('.salto-iguales'); } },
    { nombre: 'horarios-materias', hash: '#/m/horarios', preparar: async (p) => {
      await p.waitForSelector('#b-anadir-materia');
      await p.evaluate(async () => { const { escribir } = await import('./js/core/db.js'); const { leerBloques } = await import('./js/engines/horario/modelo.js');
        const M = [['Cálculo II', 'MAT-201', ['Lu Mi 8:00-9:40 A-204', 'Ma Ju 10:00-11:40 B-12']], ['Física I', 'FIS-101', ['Lu Mi 10:00-11:40 L-3', 'Vi 8:00-11:40 L-1']], ['Lengua Española', 'LET-100', ['Vi 14:00-16:00 C-4', 'Sá 8:00-10:00 C-4']]];
        await escribir('ajustes', 'horarios', { materias: M.map(([nombre, codigo, ss], i) => ({ id: `m${i}`, nombre, codigo, secciones: ss.map((t, k) => ({ id: `m${i}s${k}`, nombre: `0${k + 1}`, profesor: 'Prof. Ruiz', bloques: leerBloques(t).bloques })) })), prefs: { evitarDias: [6] } }); });
      await p.reload(); await p.waitForSelector('#lista-materias details.materia');
      await p.click('#lista-materias details.materia >> nth=0 >> summary'); await p.click('.seccion >> nth=0 >> summary:has-text("Escribir las horas")'); } },
    { nombre: 'horarios-opciones', hash: '#/m/horarios', preparar: async (p) => {
      await p.waitForSelector('#b-generar'); await p.click('#b-generar'); await p.waitForSelector('#semana-opcion');
      await p.click('#semana-opcion summary'); await p.click('#b-fijar'); await p.waitForSelector('#semana-fijada'); await p.click('#b-pdf'); await p.waitForSelector('#t-res-horario-pdf'); } },
    { nombre: 'plantillas-rayada', hash: '#/m/plantillas', preparar: async (p) => { await p.waitForSelector('#previa-plantilla'); await p.click('summary:has-text("Márgenes, color y grosor")'); } },
    { nombre: 'plantillas-horario', hash: '#/m/plantillas', preparar: async (p) => {
      await p.waitForSelector('#previa-plantilla'); await p.click('[data-plantilla="horario"]'); await p.click('#b-crear-plantilla'); await p.waitForSelector('#t-res-plantilla'); } },
    { nombre: 'graficos-datos', hash: '#/m/graficos', preparar: async (p) => {
      await p.waitForSelector('#datos-grafico'); await p.fill('#datos-grafico', 'Mes\tVentas\nEnero\t1,500\nFebrero\t2,300\n');
      await p.waitForSelector('#nota-decimal'); await p.click('summary:has-text("Estilo y tamaño")'); } },
    { nombre: 'graficos-exportar', hash: '#/m/graficos', preparar: async (p) => {
      await p.waitForSelector('#datos-grafico'); await p.click('#b-ejemplo'); await p.click('#tabla-grafico summary'); await p.click('#b-png-grafico'); await p.waitForSelector('#t-res-grafico-png'); } },
    { nombre: 'ayuda-compresor', hash: '#/m/compresor', preparar: async (p) => { await p.click('details.ayuda-modulo > summary'); } },
    { nombre: 'office', hash: '#/m/office', preparar: async (p) => { await p.waitForSelector('#aviso-fidelidad'); } },
    { nombre: 'office-resultado', hash: '#/m/office', preparar: async (p) => { await p.setInputFiles('#entrada-office', require('path').join(__dirname, '../fixtures/office/informe.docx')); await p.click('#b-convertir-office'); await p.waitForSelector('#t-res-office', { timeout: 120000 }); await p.waitForSelector('.pagina-office'); } },
    { nombre: 'presentaciones', hash: '#/m/presentaciones', preparar: async (p) => { await p.waitForSelector('#previa-pres[src^="blob:"]', { timeout: 30000 }); await p.click('.plegable > summary'); } },
    { nombre: 'presentaciones-presentador', hash: '#/m/presentaciones', preparar: async (p) => { await p.waitForSelector('#previa-pres[src^="blob:"]', { timeout: 30000 }); await p.click('#b-presentador'); await p.waitForSelector('#presentador[open]'); await p.keyboard.press('ArrowRight'); } },
    { nombre: 'ecuaciones', hash: '#/m/ecuaciones', preparar: async (p) => { await p.waitForSelector('#previa-ecuacion[src^="blob:"]', { timeout: 30000 }); await p.waitForSelector('#teclado-ecuacion img[src^="blob:"]'); } },
    { nombre: 'ecuaciones-error', hash: '#/m/ecuaciones', preparar: async (p) => {
      await p.waitForSelector('#previa-ecuacion[src^="blob:"]', { timeout: 30000 }); await p.click('[data-grupo="matrices"]'); await p.click('.plegable > summary');
      await p.fill('#latex-ecuacion', String.raw`\frac{1}{`); await p.waitForSelector('#error-ecuacion:not([hidden])'); } },
    { nombre: 'diagramas-flujo', hash: '#/m/diagramas', preparar: async (p) => { await p.waitForSelector('#previa-diagrama[src^="blob:"]'); await p.fill('#texto-diagrama', 'A[Hola] -->'); await p.waitForSelector('#errores-diagrama li'); await p.fill('#texto-diagrama', 'A[Inicio] --> B{¿Listo?}\nB -->|Sí| C[Fin]'); await p.waitForTimeout(300); } },
    { nombre: 'diagramas-mapa', hash: '#/m/diagramas', preparar: async (p) => {
      await p.waitForSelector('#texto-diagrama'); await p.click('[data-modo="mapa"]'); await p.click('[data-op="tema"][data-valor="oscuro"]'); await p.click('#b-pdf-diagrama'); await p.waitForSelector('#t-res-diagrama-pdf'); } },
    { nombre: 'corrector-dudas', hash: '#/m/corrector', preparar: async (p) => {
      await p.waitForSelector('#texto-corrector');
      await p.fill('#texto-corrector', 'La fotosintesis es un proseso que tambien estudian en la UASD. Cogí la guagua y comí mangú.');
      await p.waitForSelector('#panel-duda:not([hidden]) .sugerencia', { timeout: 30000 }); await p.click('summary:has-text("Más opciones")'); } },
    { nombre: 'corrector-avisos', hash: '#/m/corrector', preparar: async (p) => {
      await p.waitForSelector('#texto-corrector');
      await p.fill('#texto-corrector', 'Va a haber examen, a ver si lo he hecho bien porque no sé por qué.'); await p.check('#avisos-confusion');
      await p.waitForSelector('#lista-avisos li', { timeout: 30000 }); await p.click('summary:has-text("Tu diccionario")'); await p.uncheck('#avisos-confusion').catch(() => {}); } },
    { nombre: 'escaner-vacio', hash: '#/m/escaner', preparar: (p) => p.waitForSelector('#b-tomar') },
    ...(FX_ESC ? [{ nombre: 'escaner-esquinas', hash: '#/m/escaner', preparar: async (p) => {
      await p.waitForSelector('#b-elegir-fotos');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-elegir-fotos')]); await fc.setFiles(require('path').join(FX_ESC, 'foto-13-madera-cortada.jpg'));
      await p.waitForSelector('#editor-esquinas:not([hidden]) .esquina', { timeout: 60000 }); } },
    { nombre: 'escaner-paginas', hash: '#/m/escaner', preparar: async (p) => {
      await p.waitForSelector('#b-elegir-fotos');
      if (await p.$('#editor-esquinas:not([hidden])')) await p.click('#editor-esquinas button:has-text("Cancelar")'); // viene de la pantalla anterior
      await p.waitForFunction(() => !document.querySelector('#b-elegir-fotos').disabled);
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-elegir-fotos')]); await fc.setFiles(require('path').join(FX_ESC, 'foto-02-oscura.jpg'));
      await p.waitForSelector('#b-esquinas-ok', { timeout: 60000 }); await p.click('#b-esquinas-ok');
      await p.waitForSelector('#paginas-escaner li', { timeout: 60000 }); await p.waitForFunction(() => !document.querySelector('#b-crear-escaneo').disabled); } }] : []),
    { nombre: 'unir-vacio', hash: '#/m/unir', preparar: (p) => p.waitForSelector('button:has-text("Añadir PDF")') },
    ...(FX ? [{ nombre: 'unir-paginas', hash: '#/m/unir', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Añadir PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Añadir PDF")')]); await fc.setFiles([`${FX}/sint-texto-30p.pdf`, `${FX}/sint-formulario.pdf`]);
      await p.waitForFunction(() => document.querySelectorAll('.pagina').length > 30, null, { timeout: 60000 }); await p.click('.pagina-btn >> nth=1'); await p.click('.pagina-btn >> nth=4'); } }] : []),
    { nombre: 'dividir-vacio', hash: '#/m/dividir', preparar: (p) => p.waitForSelector('button:has-text("Elegir un PDF")') },
    ...(FX ? [{ nombre: 'dividir-resultado', hash: '#/m/dividir', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('#meta-dividir'); await p.fill('#rangos', '1-40'); await p.waitForSelector('#resumen-partes.estado-error');
      await p.fill('#rangos', '1-10, 11-20, 21-'); await p.click('button:has-text("Dividir")'); await p.waitForSelector('.ventana :text("listas")', { timeout: 60000 }); } }] : []),
    ...(FX ? [{ nombre: 'numerar-opciones', hash: '#/m/numerar', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForFunction(() => /tal como quedará/.test(document.getElementById('previa-numerar')?.textContent || ''), null, { timeout: 60000 });
      await p.fill('#inicio-num', '-3'); await p.waitForSelector('#error-numerar:not([hidden])'); } },
    { nombre: 'marca-opciones', hash: '#/m/marca', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForFunction(() => /tal como quedará/.test(document.getElementById('previa-marca')?.textContent || ''), null, { timeout: 60000 });
      await p.check('input[name=tipo-marca][value=imagen]'); await p.waitForSelector('#error-marca:not([hidden])'); } }] : []),
    { nombre: 'firmar-vacio', hash: '#/m/firmar', preparar: (p) => p.waitForSelector('button:has-text("Elegir un PDF")') },
    ...(FX ? [{ nombre: 'firmar-dibujo', hash: '#/m/firmar', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('.hoja-lienzo.pintada', { timeout: 60000 });
      await p.click('button:has-text("Dibujar una firma")'); await p.waitForSelector('dialog[open] canvas.trazo'); } },
    { nombre: 'firmar-colocada', hash: '#/m/firmar', preparar: async (p) => {
      // Mismo hash que la pantalla anterior: sin pasar por Inicio, la herramienta seguiría con el PDF ya abierto.
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta');
      await p.evaluate(() => { location.hash = '#/m/firmar'; });
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('.hoja-lienzo.pintada', { timeout: 60000 });
      await p.click('button:has-text("Dibujar una firma")'); await p.waitForSelector('dialog[open] canvas.trazo');
      const b = await p.locator('canvas.trazo').boundingBox();
      await p.mouse.move(b.x + 30, b.y + 120); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 60, { steps: 5 }); await p.mouse.move(b.x + 300, b.y + 130, { steps: 5 }); await p.mouse.up();
      await p.click('dialog[open] button:has-text("Usar esta firma")'); await p.waitForSelector('.firma-img');
      await p.click('button:has-text("Poner la firma en esta página")'); await p.waitForSelector('.firma-caja:not([hidden])'); } }] : []),
    { nombre: 'formulario-vacio', hash: '#/m/formulario', preparar: (p) => p.waitForSelector('button:has-text("Elegir un PDF")') },
    ...(FX ? [{ nombre: 'formulario-campos', hash: '#/m/formulario', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-formulario.pdf`);
      await p.waitForSelector('#campos [data-campo]', { timeout: 60000 }); } }] : []),
    { nombre: 'imagenes-pdf-vacio', hash: '#/m/imagenes-pdf', preparar: (p) => p.waitForSelector('button:has-text("Elegir imágenes")') },
    { nombre: 'imagenes-pdf-lista', hash: '#/m/imagenes-pdf', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir imágenes")');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAU0lEQVR4nO3PQQ3AIADAQEANEpGIrIngcVnSU9DOfe74s6UDXjWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaB90JcByOCc2PwAAAAASUVORK5CYII=', 'base64');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir imágenes")')]);
      await fc.setFiles([{ name: 'foto 1.png', mimeType: 'image/png', buffer: png }, { name: 'foto 2.png', mimeType: 'image/png', buffer: png }]);
      await p.waitForSelector('#lista-imagenes li'); } },
    { nombre: 'pdf-imagenes-vacio', hash: '#/m/pdf-imagenes', preparar: (p) => p.waitForSelector('button:has-text("Elegir un PDF")') },
    ...(FX ? [{ nombre: 'pdf-imagenes-opciones', hash: '#/m/pdf-imagenes', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('#resumen-pdf-imagenes:has-text("px")', { timeout: 60000 }); await p.check('#paginas-rango'); } }] : []),
    { nombre: 'metadatos-vacio', hash: '#/m/metadatos', preparar: (p) => p.waitForSelector('button:has-text("Elegir un PDF")') },
    ...(FX ? [{ nombre: 'metadatos-abierto', hash: '#/m/metadatos', preparar: async (p) => {
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('#meta-antes', { timeout: 60000 }); } },
    { nombre: 'metadatos-resultado', hash: '#/m/metadatos', preparar: async (p) => {
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla'); await p.evaluate(() => { location.hash = '#/m/metadatos'; });
      await p.waitForSelector('button:has-text("Elegir un PDF")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(`${FX}/sint-texto-30p.pdf`);
      await p.waitForSelector('#meta-antes', { timeout: 60000 }); await p.fill('#m-autor', 'María José Peña'); await p.click('button:has-text("Guardar el PDF")');
      await p.waitForSelector('#meta-despues', { timeout: 60000 }); } }] : []),
    { nombre: 'contador-vacio', hash: '#/m/contador', preparar: (p) => p.waitForSelector('#texto') },
    { nombre: 'contador-con-texto', hash: '#/m/contador', preparar: async (p) => {
      await p.waitForSelector('#texto');
      const P = 'El Gobierno aprobó ayer un plan para mejorar el transporte público en las principales ciudades del país. La medida incluye nuevas rutas de autobús, o sea, más frecuencias en horas de mayor demanda y descuentos para estudiantes. Según el Dr. Pérez, las obras empezarán en marzo y durarán dos años.';
      await p.fill('#texto', Array(6).fill(P).join('\n\n')); await p.fill('#limite', '200');
      await p.waitForSelector('#c-inflesz', { timeout: 30000 }); await p.click('summary:has-text("Ajustes")'); } },
    { nombre: 'portadas', hash: '#/m/portadas', preparar: async (p) => {
      await p.waitForSelector('#f-titulo'); await p.fill('#f-titulo', 'Efectos del uso de redes sociales en el rendimiento académico');
      await p.waitForFunction(() => document.querySelector('#vista').dataset.listo, null, { timeout: 30000 }); await p.click('summary:has-text("Letra, márgenes y papel")'); } },
    { nombre: 'portadas-logo', hash: '#/m/portadas', preparar: async (p) => {
      await p.waitForSelector('#f-titulo'); await p.selectOption('#plantilla', 'logo'); await p.waitForSelector('#caja-logo:not([hidden])'); } },
    { nombre: 'citas-vacio', hash: '#/m/citas', preparar: async (p) => { await p.waitForSelector('#doi-isbn'); await p.waitForFunction(() => document.querySelector('#bibliografia .suave, #bibliografia .referencia'), null, { timeout: 30000 }); } },
    { nombre: 'citas-con-fuentes', hash: '#/m/citas', preparar: async (p) => {
      await p.waitForSelector('#doi-isbn');
      await p.evaluate(async () => { const F = await import('./js/core/fuentes.js'); const r = await fetch('./tests/fixtures/fuentes-20.json').catch(() => null); const items = r && r.ok ? await r.json() : [{ type: 'book', title: 'Cien años de soledad', author: [{ family: 'García Márquez', given: 'Gabriel' }], issued: { 'date-parts': [[1967]] } }]; await F.importarFuentes(items.map((csl) => ({ csl, etiquetas: ['tesis'] }))); });
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla'); await p.evaluate(() => { location.hash = '#/m/citas'; });
      await p.waitForSelector('#bibliografia .referencia', { timeout: 30000 });
      await p.locator('#lista-fuentes .fuente').first().locator('button:has-text("Citar")').click(); await p.waitForSelector('#cita-salida .referencia'); } },
    { nombre: 'citas-formulario', hash: '#/m/citas', preparar: async (p) => {
      await p.waitForSelector('#doi-isbn'); await p.click('#b-mano'); await p.selectOption('#f-tipo', 'chapter');
      await p.check('#f-author input[type="checkbox"]'); await p.click('summary:has-text("Proyecto, etiquetas y notas")'); await p.waitForTimeout(600); } },
    { nombre: 'privacidad', hash: '#/privacidad', preparar: (p) => p.waitForSelector('h1') },
    { nombre: 'creditos', hash: '#/creditos', preparar: (p) => p.waitForSelector('#creditos .credito') },
    { nombre: 'no-encontrado', hash: '#/nada' },
  ],
};
