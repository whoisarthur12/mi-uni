// HTML autónomo de una presentación (CONTEXT §9.14): un solo archivo, sin red ni dependencias, que funciona sin conexión.
// Las diapositivas van como SVG en línea (imágenes en data: y fórmulas como trazos). Teclado, toques y pantalla completa.
// Es un archivo para el usuario, fuera de la app: su script y su estilo van dentro (no le aplica la CSP de Mi Uni).
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @param {string[]} svgs  SVG de cada diapositiva, ya con las imágenes en data: (svgDiapositiva). */
export function presentacionHtml(svgs, { titulo = 'Presentación', notas = [], fondo = '#111', aspecto = '16:9' } = {}) {
  const [aw, ah] = aspecto === '4:3' ? [4, 3] : [16, 9];
  const diapos = svgs.map((s, i) => `<section class="d" id="d${i + 1}" aria-label="Diapositiva ${i + 1} de ${svgs.length}"${i ? ' hidden' : ''}>${s}${notas[i] ? `<aside class="n">${esc(notas[i])}</aside>` : ''}</section>`).join('\n');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="generator" content="Mi Uni"><title>${esc(titulo)}</title>
<style>
html,body{margin:0;height:100%;background:${fondo};overflow:hidden;font-family:Helvetica,Arial,sans-serif}
.d{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.d[hidden]{display:none}
.d svg{width:min(100vw,calc(100vh*${aw}/${ah}));height:auto;max-height:100vh;display:block}
.n{display:none}
#bar{position:fixed;left:0;bottom:0;height:3px;background:#7fb0ec;transition:width .2s}
#num{position:fixed;right:12px;bottom:10px;color:#bbb;font-size:13px;opacity:.6}
@media print{html,body{overflow:visible;height:auto;background:#fff}.d,.d[hidden]{position:static;display:block;break-after:page}.d svg{width:100%;max-height:none}#bar,#num{display:none}}
</style></head><body>
${diapos}
<div id="bar"></div><div id="num" aria-live="polite"></div>
<script>
(function(){var d=[].slice.call(document.querySelectorAll('.d')),i=0,b=document.getElementById('bar'),n=document.getElementById('num');
function ir(k){i=Math.max(0,Math.min(d.length-1,k));d.forEach(function(x,j){x.hidden=j!==i});b.style.width=((i+1)/d.length*100)+'%';n.textContent=(i+1)+' / '+d.length;if(history.replaceState)history.replaceState(null,'','#'+(i+1));}
document.addEventListener('keydown',function(e){var k=e.key;if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter'){ir(i+1);e.preventDefault()}else if(k==='ArrowLeft'||k==='PageUp'||k==='Backspace'){ir(i-1);e.preventDefault()}else if(k==='Home'){ir(0)}else if(k==='End'){ir(d.length-1)}else if(k==='f'||k==='F'){var r=document.documentElement;document.fullscreenElement?document.exitFullscreen():r.requestFullscreen&&r.requestFullscreen()}});
document.addEventListener('click',function(e){ir(e.clientX>innerWidth/3?i+1:i-1)});
var x0=null;document.addEventListener('touchstart',function(e){x0=e.touches[0].clientX},{passive:true});
document.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)ir(dx<0?i+1:i-1);x0=null},{passive:true});
ir((parseInt(location.hash.slice(1),10)||1)-1);})();
</script>
</body></html>`;
}
