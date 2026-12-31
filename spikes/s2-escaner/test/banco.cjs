// Corre el banco de S2 en Chromium, Firefox y WebKit contra pages-server.cjs (:8770).
// Uso: node spikes/s2-escaner/test/banco.cjs [chromium,firefox,webkit] [--opencv]
const pw = require('playwright'); const fs = require('fs'); const path = require('path');
const verdad = JSON.parse(fs.readFileSync(path.join(__dirname, '../fotos/verdad.json'), 'utf8'));
(async () => {
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const b = await pw[n].launch(); const p = await b.newPage(); const csp = [];
    p.on('console', (m) => { if (/Content Security Policy|unsafe-eval|EvalError/i.test(m.text())) csp.push(m.text().slice(0, 200)); });
    await p.goto('http://localhost:8770/mi-uni/spikes/s2-escaner/'); await p.waitForFunction(() => window.S2);
    const filas = [];
    for (const [nombre, v] of Object.entries(verdad)) {
      const f = await p.evaluate(([a, b]) => window.S2.foto(a, b), [nombre, { ...v, muestra: process.env.MUESTRAS && nombre === 'foto-12-gris.jpg' }]);
      if (f.muestras) for (const k of ['plano', 'bn']) fs.writeFileSync(path.join(process.env.MUESTRAS, `${n}-${k}.jpg`), Buffer.from(f.muestras[k]));
      filas.push(f);
    }
    console.table(filas.map((f) => ({ foto: f.nombre, carga: f.tCarga, detectar: f.tDetectar, enderezar: f.tEnderezar, bn: f.tBN, conf: f.confianza, errMax: f.errorMaxPct, fuera: f.fuera })));
    const ok = filas.filter((f) => f.errorMaxPct <= 2);
    const cortadas = filas.filter((f) => f.fuera); const avisadas = cortadas.filter((f) => f.confianza < 0.6).length;
    const enteras = filas.filter((f) => !f.fuera); const falsasAlarmas = enteras.filter((f) => f.confianza < 0.6).length;
    console.log(n, `hojas cortadas avisadas (confianza < 0,6): ${avisadas}/${cortadas.length}; enteras con aviso innecesario: ${falsasAlarmas}/${enteras.length}`);
    const med = (k) => { const a = filas.map((f) => f[k]).sort((x, y) => x - y); return a[a.length >> 1]; };
    console.log(n, `aciertos (todas las esquinas a ≤ 2 % de la diagonal): ${ok.length}/${filas.length}`, `mediana ms: carga ${med('tCarga')}, detectar ${med('tDetectar')}, enderezar ${med('tEnderezar')}, B/N ${med('tBN')}`);
    if (process.argv.includes('--opencv')) console.log(n, 'OpenCV.js con la CSP de la app:', JSON.stringify(await p.evaluate(() => window.S2.opencv())), csp.slice(0, 2));
    await b.close();
  }
})();
