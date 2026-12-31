// Informe de una comparación (CONTEXT §9.9: «exporta un informe HTML/PDF con las diferencias marcadas»). Lógica pura:
// textos para la pantalla y el informe HTML autónomo (un solo archivo, con su estilo dentro, que abre cualquier
// navegador sin conexión). El PDF lo arma engines/pdf/informe-comparacion.js con estos mismos textos.

const NUM = new Intl.NumberFormat('es', { maximumFractionDigits: 1, useGrouping: 'always' });
export const num = (x) => NUM.format(x);
const pl = (x, uno, varios) => `${num(x)} ${x === 1 ? uno : varios}`;
export const NIVELES = { palabra: 'palabra', oracion: 'oración', parrafo: 'párrafo' };

/** Frases del resumen: «128 palabras añadidas», «6,6 % del texto cambió»… */
export function resumen({ stats, cambios }) {
  const p = stats.parrafos;
  return {
    cifras: [
      [num(stats.anadidas), stats.anadidas === 1 ? 'palabra añadida' : 'palabras añadidas'],
      [num(stats.eliminadas), stats.eliminadas === 1 ? 'palabra quitada' : 'palabras quitadas'],
      [`${num(stats.porcentaje)} %`, 'del texto cambió'],
      [num(cambios), cambios === 1 ? 'cambio' : 'cambios'],
    ],
    parrafos: cambios
      ? [p.modificados && pl(p.modificados, 'párrafo modificado', 'párrafos modificados'), p.anadidos && pl(p.anadidos, 'párrafo nuevo', 'párrafos nuevos'),
        p.eliminados && pl(p.eliminados, 'párrafo quitado', 'párrafos quitados'), p.iguales && pl(p.iguales, 'párrafo igual', 'párrafos iguales')].filter(Boolean).join(' · ')
      : 'Las dos versiones son iguales con estas opciones.',
    versiones: `Anterior: ${pl(stats.palabrasA, 'palabra', 'palabras')} · Nueva: ${pl(stats.palabrasB, 'palabra', 'palabras')}`,
  };
}

/** «ignorando mayúsculas y signos» (o '' si no se ignora nada aparte de lo de siempre). */
export function textoOpciones(o) {
  const ig = [o.mayusculas && 'mayúsculas', o.espacios && 'espacios repetidos', o.signos && 'signos de puntuación', o.saltos && 'saltos de línea'].filter(Boolean);
  const y = ig.length > 1 ? `${ig.slice(0, -1).join(', ')} y ${ig[ig.length - 1]}` : ig[0];
  return `Por ${NIVELES[o.nivel] || 'palabra'}${y ? `, sin contar ${y}` : ''}.`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const seg = ([op, s]) => (op === '-' ? `<del>${esc(s)}</del>` : op === '+' ? `<ins>${esc(s)}</ins>` : esc(s));

/**
 * Informe HTML autónomo. `soloCambios`: los párrafos iguales se resumen («… 12 párrafos sin cambios …»).
 * @returns string (documento HTML completo)
 */
export function informeHtml(r, { nombreA = 'Versión anterior', nombreB = 'Versión nueva', fecha = '', opciones = {}, soloCambios = false } = {}) {
  const rs = resumen(r);
  const cuerpo = []; let iguales = 0;
  const cerrarIguales = () => { if (iguales) cuerpo.push(`<p class="salto">… ${pl(iguales, 'párrafo sin cambios', 'párrafos sin cambios')} …</p>`); iguales = 0; };
  for (const b of r.bloques) {
    if (soloCambios && b.tipo === 'igual') { iguales++; continue; }
    cerrarIguales();
    const marca = { 'añadido': ' class="nuevo"', eliminado: ' class="quitado"' }[b.tipo] || '';
    cuerpo.push(`<p${marca}>${b.inline.map(seg).join('')}</p>`);
  }
  cerrarIguales();
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Comparación: ${esc(nombreA)} → ${esc(nombreB)}</title>
<style>
body{font:16px/1.55 Georgia,"Times New Roman",serif;color:#26251e;background:#fff;max-width:46rem;margin:2rem auto;padding:0 1rem}
h1{font:600 1.4rem/1.3 system-ui,sans-serif;margin:0 0 .3rem}
.meta,.leyenda,.salto{font:.9rem/1.4 system-ui,sans-serif;color:#5c5b55}
.cifras{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;margin:1rem 0;padding:0;list-style:none;font-family:system-ui,sans-serif}
.cifras b{display:block;font-size:1.4rem}
ins{background:#dcebd0;color:#1f4410;text-decoration:underline;text-decoration-thickness:1px}
del{background:#f8dcd6;color:#7a1d0e;text-decoration:line-through}
p.nuevo{border-left:4px solid #3d7a1f;padding-left:.6rem}p.quitado{border-left:4px solid #b3341a;padding-left:.6rem}
.salto{text-align:center;font-style:italic}
hr{border:0;border-top:1px solid #ddd;margin:1.5rem 0}
@media print{body{margin:0;max-width:none}}
</style></head><body>
<h1>Comparación de versiones</h1>
<p class="meta">${esc(nombreA)} → ${esc(nombreB)}${fecha ? ` · ${esc(fecha)}` : ''}</p>
<ul class="cifras">${rs.cifras.map(([c, t]) => `<li><b>${esc(c)}</b>${esc(t)}</li>`).join('')}</ul>
<p class="meta">${esc(rs.parrafos)}<br>${esc(rs.versiones)}<br>${esc(textoOpciones(opciones))}</p>
<p class="leyenda"><ins>Texto añadido</ins> · <del>Texto quitado</del></p>
<hr>
${cuerpo.join('\n')}
<hr><p class="meta">Hecho con Mi Uni, en el dispositivo: los textos no salieron de él.</p>
</body></html>
`;
}
