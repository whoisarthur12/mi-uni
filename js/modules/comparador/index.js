// Comparador de versiones (INSTRUCTIONS 4.2, CONTEXT §9.9): qué cambió entre dos borradores. Pegar o abrir los dos
// textos (.txt, .md, .docx o .pdf, también desde un proyecto) → comparar en un worker → vista en línea o lado a lado,
// por palabra, oración o párrafo, con cifras, recorrido cambio a cambio e informe PDF o HTML.
import { h } from '../../core/dom.js';
import { pedirTexto } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { elegirDeProyecto } from '../../core/elegir-proyecto.js';
import { runOnce } from '../../core/workers.js';
import { ajustes } from '../../core/ajustes.js';
import { fmtFecha } from '../../core/ajustes-modelo.js';
import { ventanaResultado } from '../../core/resultado.js';
import { TIPOS_TEXTO, tipoDeArchivo, extraerTexto } from '../../engines/text/extraer.js';
import { resumen, textoOpciones, informeHtml } from '../../engines/text/informe.js';
import { textoDePdf } from '../../engines/pdf/texto.js';

const WORKER = new URL('../../engines/text/comparar-worker.js', import.meta.url).href;
const CLAVE = 'mi-uni:comparador';
const DEF = { nivel: 'palabra', mayusculas: false, espacios: true, signos: false, saltos: false, vista: 'linea', soloCambios: false };
let ctrl = null, limpiar = [];
const leerPrefs = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { ...DEF }; } };
const guardarPrefs = (p) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* modo privado */ } };
const base = (n) => (n || '').replace(/\.[^.]+$/, '');

/** Trozo de texto marcado: <ins>, <del> o texto, con el número de cambio para recorrerlos. */
const marca = ([op, s, c]) => (op === '=' ? s : h(op === '+' ? 'ins' : 'del', { dataset: c ? { c } : {} }, s));

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = [];
  },

  async montar(zona) {
    const prefs = leerPrefs();
    let ultimo = null; let actual = 0;
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    // ---------- Las dos versiones ----------
    const lados = {};
    function lado(id, titulo, ayuda) {
      const area = h('textarea', { id: `texto-${id}`, rows: '7', spellcheck: 'false', placeholder: ayuda, 'aria-describedby': `origen-${id}` });
      const origen = h('span.suave.pequeno', { id: `origen-${id}` }, '');
      const L = { area, origen, nombre: '' };
      area.addEventListener('input', () => { L.nombre = ''; origen.textContent = ''; });
      const bAbrir = h('button.pildora.pildora-sec', { type: 'button', id: `b-abrir-${id}`, on: { click: async () => { const [f] = await elegirArchivos({ accept: TIPOS_TEXTO }); if (f) abrir(L, f, f.name); } } }, 'Abrir un archivo');
      const bProy = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
        const r = await elegirDeProyecto({ titulo: 'Elige un texto', filtro: (x) => !!tipoDeArchivo(x.nombre, x.mime || '') });
        if (r === null) { avisar('No hay textos (.txt, .md, .docx o .pdf) en tus proyectos todavía.'); return; }
        if (r.length) abrir(L, r[0].blob, r[0].nombre);
      } } }, 'De un proyecto');
      lados[id] = L;
      return h('div.pila.lado-comparar', {},
        h('label.campo.campo-texto', { for: `texto-${id}` }, h('span', {}, titulo), area, origen),
        h('div.acciones-fila', {}, bAbrir, bProy));
    }

    async function abrir(L, f, nombre) {
      const tipo = tipoDeArchivo(nombre, f.type || '');
      if (!tipo) { avisar(`«${nombre}» no es un texto que se pueda leer aquí. Usa .txt, .md, .docx o .pdf.`); return; }
      avisar(`Leyendo «${nombre}»…`); const t0 = performance.now();
      try {
        let texto, avisos = [];
        if (tipo === 'pdf') {
          const bytes = new Uint8Array(await f.arrayBuffer()); let password;
          for (;;) {
            try { const r = await textoDePdf(bytes, { password, alAvanzar: (p) => avisar(`Leyendo «${nombre}»: página ${p.pagina} de ${p.total}…`) }); texto = r.texto; if (r.sinTexto) avisos.push('Este PDF no tiene texto (parece escaneado).'); break; }
            catch (e) {
              if (e.code !== 'PDF_CONTRASENA') throw e;
              const pw = await pedirTexto(password ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', { tipo: 'password', etiqueta: `Contraseña de «${nombre}»`, autocomplete: 'off', mensajeVacio: 'Escribe la contraseña.' }, { aceptar: 'Abrir' });
              if (pw == null) { avisar(`Sin la contraseña no se puede leer «${nombre}».`); return; }
              password = pw;
            }
          }
          avisos.push('En un PDF los párrafos se adivinan por la posición del texto: si comparas con un .docx, marca «Saltos de línea».');
        } else ({ texto, avisos } = await extraerTexto(f, nombre));
        L.area.value = texto; L.nombre = nombre; L.origen.textContent = `De «${nombre}».`;
        avisar([`Texto de «${nombre}».`, ...avisos].join(' '));
        diag('comparador:abrir', { modulo: 'comparador', exito: true, duracionMs: performance.now() - t0, entrada: f.size });
        if (ultimo) comparar();
      } catch (e) {
        avisar(`No se pudo leer «${nombre}»: ${e.message}`);
        diag('comparador:abrir', { modulo: 'comparador', exito: false, codigo: codigoDeError(e) });
      }
    }

    const ladoA = lado('a', 'Versión anterior', 'Pega aquí el borrador viejo…');
    const ladoB = lado('b', 'Versión nueva', 'Pega aquí el borrador nuevo…');
    const bCambiar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-intercambiar', on: { click: () => {
      const { a, b } = lados; [a.area.value, b.area.value] = [b.area.value, a.area.value]; [a.nombre, b.nombre] = [b.nombre, a.nombre];
      [a.origen.textContent, b.origen.textContent] = [b.origen.textContent, a.origen.textContent]; if (ultimo) comparar();
    } } }, '⇅ Intercambiar');

    // ---------- Opciones ----------
    const radio = (nombre, v, txt) => h('label.opcion-check.opcion', { for: `${nombre}-${v}` }, h('input', { id: `${nombre}-${v}`, type: 'radio', name: nombre, value: v, checked: prefs[nombre] === v }), h('span', {}, txt));
    const caja = (k, txt, nota) => h('label.opcion-check', { for: `ig-${k}` }, h('input', { id: `ig-${k}`, type: 'checkbox', checked: !!prefs[k], dataset: { k } }), h('span', {}, txt, nota ? h('span.suave.pequeno.bloque', {}, nota) : ''));
    const opciones = h('div.pila', {},
      h('div.pila', {}, h('span', { id: 't-nivel' }, 'Comparar por'),
        h('div.opciones', { role: 'radiogroup', 'aria-labelledby': 't-nivel' }, radio('nivel', 'palabra', 'Palabra'), radio('nivel', 'oracion', 'Oración'), radio('nivel', 'parrafo', 'Párrafo'))),
      h('details.plegable', {}, h('summary', {}, 'Qué no contar como cambio'),
        h('div.pila', {},
          caja('mayusculas', 'Mayúsculas', '«Hola» y «hola» son iguales.'),
          caja('espacios', 'Espacios repetidos', 'Dos espacios o uno, da igual.'),
          caja('signos', 'Signos de puntuación', 'Comas, puntos, comillas…'),
          caja('saltos', 'Saltos de línea', 'Solo una línea en blanco separa párrafos (útil con PDF).'))));
    opciones.addEventListener('change', (e) => {
      const t = e.target; if (t.name === 'nivel') prefs.nivel = t.value; else if (t.dataset.k) prefs[t.dataset.k] = t.checked; else return;
      guardarPrefs(prefs); if (ultimo) comparar();
    });
    const bComparar = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-comparar', on: { click: () => comparar() } }, 'Comparar');

    // ---------- Resultado ----------
    const cifras = h('div.cifras', { id: 'cifras-comparar' });
    const detalle = h('p.suave.pequeno', { id: 'detalle-comparar' });
    const vista = h('div.vista-comparar', { id: 'vista-comparar', tabindex: '-1' });
    const contador = h('span', { id: 'pos-cambio', 'aria-live': 'polite' });
    const bAnt = h('button.pildora.pildora-sec', { type: 'button', id: 'b-anterior', 'aria-label': 'Cambio anterior', on: { click: () => ir(-1) } }, '‹ Anterior');
    const bSig = h('button.pildora.pildora-sec', { type: 'button', id: 'b-siguiente', 'aria-label': 'Cambio siguiente', on: { click: () => ir(1) } }, 'Siguiente ›');
    const navegar = h('div.navegar-cambios', {}, bAnt, contador, bSig);
    const radioVista = (v, txt) => h('label.opcion-check.opcion', { for: `vista-${v}` }, h('input', { id: `vista-${v}`, type: 'radio', name: 'vista', value: v, checked: prefs.vista === v }), h('span', {}, txt));
    const soloCambios = h('input', { id: 'solo-cambios', type: 'checkbox', checked: prefs.soloCambios });
    const controlesVista = h('div.pila', { on: { change: (e) => {
      if (e.target.name === 'vista') prefs.vista = e.target.value; else if (e.target === soloCambios) prefs.soloCambios = soloCambios.checked; else return;
      guardarPrefs(prefs); pintar();
    } } },
      h('div.opciones', { role: 'radiogroup', 'aria-label': 'Vista' }, radioVista('linea', 'En línea'), radioVista('lado', 'Lado a lado')),
      h('label.opcion-check', { for: 'solo-cambios' }, soloCambios, h('span', {}, 'Solo los párrafos con cambios')));
    const resultadoVentana = h('div', { hidden: true });
    const bPdf = h('button.pildora.pildora-prim', { type: 'button', id: 'b-informe-pdf', on: { click: () => exportar('pdf') } }, 'Informe PDF');
    const bHtml = h('button.pildora.pildora-sec', { type: 'button', id: 'b-informe-html', on: { click: () => exportar('html') } }, 'Informe HTML');
    const resultados = h('div.pila', { id: 'resultados-comparar', hidden: true },
      h('h2.titulo-seccion', {}, 'Qué cambió'), cifras, detalle, controlesVista, navegar, vista,
      h('h2.titulo-seccion', {}, 'Informe'),
      h('p.suave.pequeno', {}, 'Con lo añadido en verde y subrayado y lo quitado en rojo y tachado. Usa la vista y la opción «Solo los párrafos con cambios» de arriba.'),
      h('div.acciones-fila', {}, bPdf, bHtml), resultadoVentana);

    function pintar() {
      if (!ultimo) return;
      const r = ultimo; const rs = resumen(r);
      cifras.replaceChildren(...rs.cifras.map(([c, t]) => h('div.cifra-caja', {}, h('span.cifra-valor', {}, c), h('span.suave.pequeno', {}, t))));
      detalle.replaceChildren(rs.parrafos, h('br'), rs.versiones, h('br'), textoOpciones(r.opciones), ...r.avisos.map((a) => [h('br'), a]).flat());
      const filas = []; let iguales = [];
      const cerrar = () => {
        if (!iguales.length) return;
        const grupo = iguales; iguales = [];
        const b = h('button.salto-iguales', { type: 'button' }, `… ${grupo.length === 1 ? '1 párrafo sin cambios' : `${grupo.length} párrafos sin cambios`} (mostrar) …`);
        b.addEventListener('click', () => b.replaceWith(...grupo.map(fila)));
        filas.push(b);
      };
      const fila = (b) => {
        if (prefs.vista === 'lado') {
          return h(`div.fila-lado.bloque-${b.tipo === 'añadido' ? 'nuevo' : b.tipo}`, {},
            h('p.celda-lado', { 'aria-label': b.a ? undefined : 'No estaba en la versión anterior' }, ...(b.a || []).map(marca)),
            h('p.celda-lado', { 'aria-label': b.b ? undefined : 'Ya no está en la versión nueva' }, ...(b.b || []).map(marca)));
        }
        return h(`p.parrafo-comparar.bloque-${b.tipo === 'añadido' ? 'nuevo' : b.tipo}`, {}, ...b.inline.map(marca));
      };
      for (const b of r.bloques) {
        if (prefs.soloCambios && b.tipo === 'igual') { iguales.push(b); continue; }
        cerrar(); filas.push(fila(b));
      }
      cerrar();
      vista.className = `vista-comparar vista-${prefs.vista}`;
      vista.replaceChildren(...(prefs.vista === 'lado' ? [h('div.fila-lado.cabecera-lado', {}, h('p', {}, 'Anterior'), h('p', {}, 'Nueva'))] : []), ...filas);
      if (!r.cambios) vista.prepend(h('p.estado-ok', {}, 'No hay diferencias con estas opciones.'));
      actual = Math.min(actual, r.cambios); navegar.hidden = !r.cambios; actualizarNav();
    }
    function actualizarNav() {
      const n = ultimo?.cambios || 0;
      contador.textContent = actual ? `Cambio ${actual} de ${n}` : `${n} ${n === 1 ? 'cambio' : 'cambios'}`;
      bAnt.disabled = actual <= 1; bSig.disabled = actual >= n;
    }
    function ir(d) {
      const n = ultimo?.cambios || 0; if (!n) return;
      actual = Math.max(1, Math.min(n, actual + d));
      let els = vista.querySelectorAll(`[data-c="${actual}"]`);
      if (!els.length) { // está dentro de un grupo de párrafos iguales plegado: no pasa (los iguales no tienen cambios)
        vista.querySelectorAll('.salto-iguales').forEach((b) => b.click()); els = vista.querySelectorAll(`[data-c="${actual}"]`);
      }
      vista.querySelectorAll('.cambio-actual').forEach((e) => e.classList.remove('cambio-actual'));
      els.forEach((e) => e.classList.add('cambio-actual'));
      els[0]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      actualizarNav();
    }

    async function comparar() {
      const a = lados.a.area.value, b = lados.b.area.value;
      if (!a.trim() || !b.trim()) { avisar(!a.trim() && !b.trim() ? 'Pega o abre las dos versiones.' : `Falta la versión ${a.trim() ? 'nueva' : 'anterior'}.`); return; }
      ctrl?.abort(); const yo = ctrl = new AbortController();
      bComparar.disabled = true; avisar('Comparando…'); resultadoVentana.hidden = true;
      const opciones = { nivel: prefs.nivel, mayusculas: prefs.mayusculas, espacios: prefs.espacios, signos: prefs.signos, saltos: prefs.saltos };
      try {
        const r = await runOnce(WORKER, { a, b, opciones }, { signal: yo.signal, name: 'comparador' });
        ultimo = { ...r, opciones, nombreA: lados.a.nombre, nombreB: lados.b.nombre }; actual = 0;
        resultados.hidden = false; pintar();
        avisar(r.cambios ? `${r.cambios === 1 ? '1 cambio' : `${r.cambios} cambios`}. Usa «Siguiente» para recorrerlos.` : 'Las dos versiones son iguales con estas opciones.');
        diag('comparador:comparar', { modulo: 'comparador', exito: true, duracionMs: r.ms, palabras: r.stats.palabrasA + r.stats.palabrasB, cambios: r.cambios, nivel: opciones.nivel });
      } catch (e) {
        if (e.name === 'AbortError') return;
        avisar(`No se pudo comparar: ${e.message}`);
        diag('comparador:comparar', { modulo: 'comparador', exito: false, codigo: codigoDeError(e) });
      } finally { if (ctrl === yo) { ctrl = null; bComparar.disabled = false; } }
    }

    async function exportar(formato) {
      if (!ultimo) return;
      const r = ultimo; const t0 = performance.now();
      const a = ajustes(); const fecha = fmtFecha(new Date(), a?.region?.zonaHoraria);
      const nombreA = r.nombreA || 'Versión anterior', nombreB = r.nombreB || 'Versión nueva';
      const o = { nombreA, nombreB, fecha, opciones: r.opciones, soloCambios: prefs.soloCambios, papel: a?.formato?.papel || 'carta' };
      const nombre = `Comparación ${r.nombreB ? `de ${base(r.nombreB)}` : 'de versiones'}.${formato}`;
      try {
        let blob, cifra, avisos = [];
        if (formato === 'pdf') {
          avisar('Armando el informe…');
          const { crearInformePdf } = await import('../../engines/pdf/informe-comparacion.js');
          const p = await crearInformePdf(r, o);
          blob = new Blob([p.bytes], { type: 'application/pdf' }); cifra = `${p.paginas} ${p.paginas === 1 ? 'página' : 'páginas'}`;
          if (p.sustituidos) avisos.push(`${p.sustituidos === 1 ? 'Una letra no se puede' : `${p.sustituidos} letras no se pueden`} mostrar con las fuentes del PDF y salen como «?». El informe HTML las muestra todas.`);
        } else { blob = new Blob([informeHtml(r, o)], { type: 'text/html' }); cifra = 'Abre en cualquier navegador'; }
        ventanaResultado(resultadoVentana, { id: 'comparador', blob, nombre, origen: 'comparador', avisar, avisos, cifra,
          titulo: 'Informe listo', tipo: formato === 'pdf' ? 'application/pdf' : 'text/html', nota: 'Los textos no salieron de este teléfono.' });
        avisar('');
        diag('comparador:informe', { modulo: 'comparador', exito: true, duracionMs: performance.now() - t0, salida: blob.size, formato });
      } catch (e) {
        avisar(`No se pudo armar el informe: ${e.message}`);
        diag('comparador:informe', { modulo: 'comparador', exito: false, codigo: codigoDeError(e) });
      }
    }

    // Soltar archivos: el primero va al lado vacío (o al anterior); dos a la vez, uno a cada lado.
    limpiar.push(zonaSoltar(zona, { accept: TIPOS_TEXTO, multiple: true, alSoltar: (fs) => {
      const [f1, f2] = fs;
      if (f2) { abrir(lados.a, f1, f1.name).then(() => abrir(lados.b, f2, f2.name)); return; }
      abrir(!lados.a.area.value.trim() || lados.b.area.value.trim() ? lados.a : lados.b, f1, f1.name);
    }, alRechazar: () => avisar('Eso no es un texto que se pueda leer aquí.') }));

    zona.append(
      h('h1.par', {}, 'Comparador. ', h('span.suave', {}, 'Qué cambió entre dos borradores.')),
      h('p.suave.pequeno', {}, 'Abre o pega las dos versiones (.txt, .md, .docx o .pdf). No es un detector de plagio: compara solo los dos textos que das, y un .docx se compara sin su formato.'),
      ladoA, bCambiar, ladoB, opciones, bComparar, resultados,
      h('div.estado-fijo', {}, estado));
  },
};
