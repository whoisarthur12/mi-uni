// Pantalla «Diagnóstico» (CONTEXT §8.8, ADR-014): registro local opt-in, tasa de éxito y tiempos por herramienta,
// indicador de integración, «Copiar reporte» y «Borrar». Nada se envía: copiar lo decide el usuario.
import { h, fmtNum } from '../../core/dom.js';
import { confirmar } from '../../core/dialogo.js';
import { cargarAjustes, guardarAjustes } from '../../core/ajustes.js';
import { listarDiag, borrarDiag, contextoDiag } from '../../core/diag.js';
import { estadisticas, integracion, reporte } from '../../core/diag-modelo.js';
import { listarTodosRecursos } from '../../core/proyectos.js';
import { herramienta } from '../registry.js';

const NOMBRE = { nucleo: 'App (núcleo)', app: 'App' };
const nombreModulo = (m) => herramienta(m)?.nombre || NOMBRE[m] || m;
const seg = (ms) => (ms == null ? '—' : ms < 1000 ? `${fmtNum(ms)}\u00a0ms` : `${(ms / 1000).toLocaleString('es', { maximumFractionDigits: 1 })}\u00a0s`);

export async function vistaDiagnostico(main) {
  const a = await cargarAjustes();
  const estado = h('p.suave.pequeno', { role: 'status' });
  const avisar = (t) => { estado.textContent = t; };
  const cuerpo = h('div');

  const interruptor = h('input', { type: 'checkbox', id: 'diag-activo', checked: a.datos.diagnostico });
  interruptor.addEventListener('change', async () => {
    try {
      await guardarAjustes({ datos: { diagnostico: interruptor.checked } });
      avisar(interruptor.checked ? 'Activado. Desde ahora se anota cada operación en este teléfono.' : 'Desactivado. No se anota nada nuevo; lo guardado sigue hasta que lo borres.');
      await pintar();
    } catch (e) { avisar(`No se pudo guardar: ${e.message}`); interruptor.checked = !interruptor.checked; }
  });

  const pintar = async () => {
    let rs = [], recursos = [];
    try { [rs, recursos] = await Promise.all([listarDiag(), listarTodosRecursos()]); } catch (e) { avisar(`No se pudo leer el registro: ${e.message}`); }
    const est = estadisticas(rs);
    const integ = integracion(recursos);
    const { versionApp, dispositivo } = contextoDiag();
    const bCopiar = h('button.pildora.pildora-prim', { type: 'button', disabled: !rs.length, on: { click: async () => {
      const txt = reporte(rs, { versionApp, dispositivo, integ });
      try { await navigator.clipboard.writeText(txt); avisar(`Reporte copiado (${fmtNum(rs.length)} registros). Pégalo donde quieras compartirlo.`); }
      catch { avisar('Este navegador no dejó copiar. Selecciona el texto de abajo y cópialo a mano.'); muestra.hidden = false; muestra.value = txt; muestra.select(); }
    } } }, 'Copiar reporte');
    const bBorrar = h('button.pildora.pildora-sec', { type: 'button', disabled: !rs.length, on: { click: async () => {
      if (!(await confirmar('¿Borrar el registro de diagnóstico?', `Se borrarán ${fmtNum(rs.length)} registros de este teléfono. Tus proyectos y ajustes no se tocan.`, { aceptar: 'Borrar', peligro: true }))) return;
      await borrarDiag(); avisar('Registro borrado.'); await pintar();
    } } }, 'Borrar registro');
    const muestra = h('textarea.reporte', { readonly: true, hidden: true, rows: '8', 'aria-label': 'Reporte de diagnóstico' });

    cuerpo.replaceChildren(
      h('h2.titulo-seccion', {}, 'Por herramienta'),
      est.length
        ? h('ul.lista', { role: 'list' }, ...est.map((e) => h('li.recurso', {},
          h('span.recurso-texto', {}, h('span.recurso-nombre', {}, nombreModulo(e.modulo)),
            h('span.suave.pequeno', {}, `${fmtNum(e.n)} ${e.n === 1 ? 'operación' : 'operaciones'} · ${Math.round(e.tasa * 100)}\u00a0% sin errores${e.medianaMs == null ? '' : ` · ${e.n === 1 ? 'tardó' : 'mediana'} ${seg(e.medianaMs)}`}${e.n >= 10 && e.p90Ms != null ? ` · 9 de cada 10 en menos de ${seg(e.p90Ms)}` : ''}`)))))
        : h('p.suave', {}, a.datos.diagnostico || interruptor.checked ? 'Todavía no hay operaciones anotadas. Usa una herramienta y vuelve aquí.' : 'El registro está desactivado y vacío.'),
      h('h2.titulo-seccion', {}, 'Proyectos'),
      h('div.grupo', {},
        h('p.dato', {}, h('span', {}, 'Con archivos de 2 o más herramientas'),
          h('span.suave', { id: 'integracion' }, integ.conRecursos ? `${integ.conVarios} de ${integ.conRecursos}\u00a0(${integ.pct}\u00a0%)` : 'Ninguno aún')),
      ),
      h('h2.titulo-seccion', {}, 'Este dispositivo'),
      h('div.grupo', {},
        h('p.dato', {}, h('span', {}, 'Registros (máximo 500)'), h('span.suave', { id: 'n-registros' }, fmtNum(rs.length))),
        h('p.dato', {}, h('span', {}, 'Tipo y motor'), h('span.suave', {}, dispositivo ? `${dispositivo.tipo === 'movil' ? 'Móvil' : 'Escritorio'}, ${dispositivo.motor}` : '—')),
        h('p.dato', {}, h('span', {}, 'Memoria (según el navegador)'), h('span.suave', {}, dispositivo?.ramGB ? `${dispositivo.ramGB} GB` : 'No la informa')),
        h('p.dato', {}, h('span', {}, 'Versión de la app'), h('span.suave', {}, `Shell ${versionApp ?? '?'}`)),
      ),
      h('div.acciones-fila', {}, bCopiar, bBorrar),
      muestra,
    );
  };

  main.append(
    h('h1.par', {}, 'Diagnóstico. ', h('span.suave', {}, 'Un registro que se queda en este teléfono.')),
    h('p.suave.intro', {}, 'Si lo activas, Mi Uni anota cuánto tarda cada operación y si salió bien, para encontrar fallos en teléfonos reales. Nunca anota nombres de archivo, textos ni contenido, y no envía nada: tú decides si copias el reporte y a quién se lo das.'),
    h('div.grupo', {}, h('label.opcion-check', { for: 'diag-activo' }, interruptor, h('span', {}, 'Anotar el diagnóstico en este teléfono'))),
    cuerpo,
    h('p', {}, h('a.enlace', { href: '#/ajustes' }, 'Volver a Ajustes')),
    h('div.estado-fijo', {}, estado),
  );
  await pintar();
}
