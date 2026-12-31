import { h, fmtMB } from '../../core/dom.js';
import { formulario as abrirFormulario } from '../../core/dialogo.js';
import { exportarTodo, leerRespaldo, importarTodo, marcarCopia } from '../../core/backup.js';
import { elegirArchivos, guardarArchivo } from '../../core/files.js';
import { resumenAlmacen, nivelCuota, fmtTamano } from '../../core/almacen.js';
import { registroRed, HOSTS_METADATOS } from '../../core/net-guard.js';
import { CODIGO_FUENTE } from '../../core/version.js';
import { TEMAS, NOMBRE_TEMA, temaActual, fijarTema } from '../../core/theme.js';
import { buscarActualizacion } from '../../core/sw-client.js';
import { ajustes, cargarAjustes, guardarAjustes, reemplazarAjustes, sePuedeGuardar } from '../../core/ajustes.js';
import { ESTILOS_CITA, PAPELES, FUENTES, ZONAS, fmtFecha, exportarJSON, importarJSON } from '../../core/ajustes-modelo.js';

const decimal = (n) => String(n).replace('.', ',');

function campoTexto(etiqueta, seccion, clave, attrs = {}) {
  return h('label.campo', {}, h('span', {}, etiqueta),
    h('input', { type: 'text', value: ajustes()[seccion][clave], dataset: { seccion, clave }, maxlength: '120', ...attrs }));
}
function campoLista(etiqueta, seccion, clave, opciones) {
  const valor = String(ajustes()[seccion][clave]);
  return h('label.campo', {}, h('span', {}, etiqueta),
    h('select', { dataset: { seccion, clave } }, ...opciones.map(([v, t]) => h('option', { value: v, selected: v === valor }, t))));
}

// Secciones de Ajustes: la pantalla principal es un panel con una fila por sección (como los Ajustes del teléfono);
// cada fila abre #/ajustes/<id> con solo esa sección y «‹ Ajustes» para volver. Cursos y Diagnóstico tienen su vista.
export const SECCIONES = [
  { id: 'perfil', titulo: 'Perfil', texto: 'Nombre, universidad, carrera y matrícula' },
  { id: 'cursos', titulo: 'Cursos', texto: 'Materias del semestre, para proyectos y portadas', ruta: '#/ajustes/cursos' },
  { id: 'formato', titulo: 'Formato de trabajos', texto: 'Estilo de cita, papel, márgenes, letra y zona horaria' },
  { id: 'apariencia', titulo: 'Apariencia', texto: 'Tema claro, oscuro o el del sistema' },
  { id: 'copias', titulo: 'Copias y respaldos', texto: 'Copia de todo, exportar o importar ajustes y avisos' },
  { id: 'almacenamiento', titulo: 'Almacenamiento', texto: 'Cuánto ocupan tus proyectos y las herramientas' },
  { id: 'red', titulo: 'Red y privacidad', texto: 'Qué se conecta y las búsquedas DOI/ISBN' },
  { id: 'app', titulo: 'App', texto: 'Versión, actualizaciones, créditos y código fuente' },
  { id: 'diagnostico', titulo: 'Diagnóstico', texto: 'Registro local de tiempos y errores, opcional', ruta: '#/ajustes/diagnostico' },
];

export async function vistaAjustes(main, ctx, seccion = '') {
  await cargarAjustes();
  const a = ajustes();
  const estado = h('p.suave.pequeno', { role: 'status' });
  const avisar = (t) => { estado.textContent = t; };

  // Tema (preferencia de este dispositivo)
  const segs = TEMAS.map((t) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(t === temaActual()), on: { click: () => { fijarTema(t); marcar(); } } }, NOMBRE_TEMA[t]));
  const marcar = () => segs.forEach((b, i) => b.setAttribute('aria-checked', String(TEMAS[i] === temaActual())));

  const zonas = ZONAS.includes(a.region.zonaHoraria) ? ZONAS : [a.region.zonaHoraria, ...ZONAS];
  const form = (...hijos) => h('form', { on: { submit: (e) => e.preventDefault(), change: alCambiar } }, ...hijos);
  const fPerfil = () => form(
    h('p.suave', {}, 'Se usa para rellenar portadas y documentos. Se guarda solo en este teléfono.'),
    h('div.grupo', {},
      campoTexto('Nombre completo', 'perfil', 'nombre', { autocomplete: 'name' }),
      campoTexto('Universidad', 'perfil', 'universidad', { autocomplete: 'organization' }),
      campoTexto('Facultad o escuela', 'perfil', 'facultad'),
      campoTexto('Carrera', 'perfil', 'carrera'),
      campoTexto('Matrícula (opcional)', 'perfil', 'matricula', { autocomplete: 'off', inputmode: 'text' }),
      campoTexto('Ciudad', 'perfil', 'ciudad', { autocomplete: 'address-level2' }),
    ));
  const fFormato = () => form(
    h('p.suave', {}, 'Valores por defecto. Las reglas propias de tu universidad se añadirán cuando tengamos su reglamento.'),
    h('div.grupo', {},
      campoLista('Estilo de cita', 'formato', 'estiloCita', ESTILOS_CITA.map((x) => [x.id, x.nombre])),
      campoLista('Papel', 'formato', 'papel', PAPELES.map((x) => [x.id, x.nombre])),
      h('label.campo', {}, h('span', {}, 'Márgenes (cm)'), h('input', { type: 'text', inputmode: 'decimal', value: decimal(a.formato.margenCm), dataset: { seccion: 'formato', clave: 'margenCm' } })),
      campoLista('Letra', 'formato', 'fuente', FUENTES.map((f) => [f, f])),
      campoLista('Tamaño de letra', 'formato', 'tamanoPt', [10, 11, 12, 13, 14].map((n) => [String(n), `${n} pt`])),
    ),
    h('h2.titulo-seccion', {}, 'Región'),
    h('div.grupo', {},
      campoLista('Zona horaria', 'region', 'zonaHoraria', zonas.map((z) => [z, z.replace(/_/g, ' ').replace('America/', 'América / ').replace('Europe/', 'Europa / ')])),
      h('p.dato', {}, h('span', {}, 'Hoy es'), h('span.suave', { id: 'hoy' }, fmtFecha(new Date(), a.region.zonaHoraria))),
    ));
  const fRespaldos = () => form(h('div.grupo', {},
    campoLista('Avisar si un proyecto no tiene copia en', 'datos', 'avisoRespaldoDias', [3, 7, 14, 30].map((n) => [String(n), `${n} días`]))));
  const pintarHoy = (zona) => { const x = main.querySelector('#hoy'); if (x) x.textContent = fmtFecha(new Date(), zona); };

  async function alCambiar(e) {
    const el = e.target; const { seccion, clave } = el.dataset;
    if (!seccion) return;
    let v = el.value;
    if (clave === 'tamanoPt' || clave === 'avisoRespaldoDias') v = Number(v);
    try {
      const n = await guardarAjustes({ [seccion]: { [clave]: v } });
      if (el.tagName === 'INPUT') el.value = clave === 'margenCm' ? decimal(n[seccion][clave]) : n[seccion][clave];
      if (clave === 'zonaHoraria') pintarHoy(n.region.zonaHoraria);
      avisar(sePuedeGuardar() ? 'Guardado.' : 'Cambiado solo en esta sesión: este navegador no deja guardar datos.');
    } catch (err) { avisar(`No se pudo guardar: ${err.message}`); }
  }
  // Exportar / importar perfil y ajustes (JSON)
  const archivo = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  const exportar = () => {
    const url = URL.createObjectURL(new Blob([exportarJSON(ajustes())], { type: 'application/json' }));
    const enlace = h('a', { href: url, download: 'mi-uni-ajustes.json' }); document.body.append(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    avisar('Copia descargada: mi-uni-ajustes.json');
  };
  archivo.addEventListener('change', async () => {
    const f = archivo.files[0]; if (!f) return;
    try {
      const n = await reemplazarAjustes(importarJSON(await f.text()));
      for (const el of main.querySelectorAll('[data-seccion]')) {
        const v = n[el.dataset.seccion][el.dataset.clave];
        el.value = el.dataset.clave === 'margenCm' ? decimal(v) : String(v);
      }
      pintarHoy(n.region.zonaHoraria);
      avisar('Ajustes importados.');
    }
    catch (err) { avisar(err.message); }
    archivo.value = '';
  });

  // Copia completa (core/backup.js)
  const progresoCopia = h('p.suave.pequeno', { role: 'status', 'aria-live': 'polite', hidden: true });
  const verProgreso = (t) => { progresoCopia.hidden = !t; progresoCopia.textContent = t || ''; };
  async function copiaCompleta(ev) {
    const b = ev.currentTarget;
    const v = await abrirFormulario('Exportar todo', [
      { clave: 'c1', etiqueta: 'Contraseña (opcional)', tipo: 'password', autocompletar: 'new-password', max: '200' },
      { clave: 'c2', etiqueta: 'Repite la contraseña', tipo: 'password', autocompletar: 'new-password', max: '200' },
    ], { aceptar: 'Exportar', texto: 'Con contraseña, la copia sale cifrada y nadie puede abrirla sin ella. Si la olvidas, no hay forma de recuperarla. Sin contraseña, sale un ZIP normal.',
      validar: ({ c1, c2 }) => (c1 !== c2 ? 'Las contraseñas no coinciden.' : c1 && c1.length < 8 ? 'Usa al menos 8 caracteres o déjala vacía.' : null) });
    if (!v) return;
    b.disabled = true;
    try {
      const r = await exportarTodo({ contrasena: v.c1 || undefined, alAvanzar: (i, n) => verProgreso(`Preparando proyecto ${i} de ${n}…`),
        alCifrar: (x, t) => verProgreso(`Cifrando ${fmtMB(x)} de ${fmtMB(t)}`) });
      verProgreso('');
      const como = await guardarArchivo(r.zip, r.nombre);
      if (como !== 'cancelado') await marcarCopia(r); // cancelar no cuenta como copia: el aviso sigue
      avisar(como === 'cancelado' ? 'No se guardó la copia.' : `Copia ${r.cifrada ? 'cifrada ' : ''}lista: ${r.nombre} (${fmtMB(r.bytes)}, ${r.proyectos} ${r.proyectos === 1 ? 'proyecto' : 'proyectos'}). Guárdala fuera del teléfono.`);
    } catch (e) { verProgreso(''); avisar(`No se pudo hacer la copia: ${e.message}`); }
    b.disabled = false;
  }
  async function restaurarCopia() {
    // Sin filtro de tipo: en iPhone un filtro con una extensión propia (.miuni) puede dejar el archivo en gris.
    const [f] = await elegirArchivos();
    if (!f) return;
    let info;
    try { info = await leerRespaldo(f); } catch (e) {
      if (e.code !== 'NECESITA_CONTRASENA') { avisar(e.message); return; }
      for (let fallo = ''; ;) {
        const c = await abrirFormulario('Copia cifrada', [{ clave: 'c', etiqueta: 'Contraseña de la copia', tipo: 'password', autocompletar: 'current-password', max: '200', requerido: true, mensajeVacio: 'Escribe la contraseña.' }],
          { aceptar: 'Abrir', texto: fallo || 'Esta copia está cifrada. Escribe la contraseña con la que se hizo.' });
        if (!c) return;
        verProgreso('Descifrando…');
        try { info = await leerRespaldo(f, { contrasena: c.c }); verProgreso(''); break; } catch (x) {
          verProgreso('');
          if (x.code !== 'CONTRASENA') { avisar(x.message); return; }
          fallo = 'La contraseña no es correcta. Inténtalo otra vez.';
        }
      }
    }
    const v = await abrirFormulario('Restaurar copia', [{ clave: 'que', etiqueta: 'Qué restaurar', tipo: 'select', valor: 'proyectos',
      opciones: [['proyectos', 'Solo los proyectos'], ['todo', 'Proyectos, perfil y ajustes (reemplaza los de ahora)']] }],
    { aceptar: 'Restaurar', texto: `Copia${info.cifrada ? ' cifrada' : ''} del ${fmtFecha(info.exportado, ajustes().region.zonaHoraria)}: ${info.proyectos} ${info.proyectos === 1 ? 'proyecto' : 'proyectos'}, ${fmtMB(info.bytes)}. Los proyectos se añaden a los que ya tienes; si uno ya existe, entra como copia.` });
    if (!v) return;
    try {
      const r = await importarTodo(info, { conAjustes: v.que === 'todo', alAvanzar: (b, t) => verProgreso(`Restaurando y verificando ${fmtMB(b)} de ${fmtMB(t)}`) });
      verProgreso('');
      const msg = `Restaurados ${r.proyectos} ${r.proyectos === 1 ? 'proyecto' : 'proyectos'} (${fmtMB(r.bytes)})${r.copias ? `, ${r.copias} como copia porque ya existían` : ''}${r.ajustes ? ', con el perfil y los ajustes' : ''}.`;
      if (r.ajustes) { main.replaceChildren(); await vistaAjustes(main, ctx, seccion); main.querySelector('.estado-fijo [role=status]').textContent = msg; } // pinta los ajustes restaurados
      else avisar(msg);
    } catch (e) { verProgreso(''); avisar(`No se terminó: ${e.message}`); }
  }

  // Almacenamiento (cuenta propia; la estimación del navegador solo como guía)
  const almacen = h('div.grupo', {}, h('p.dato', {}, h('span', {}, 'Calculando…')));
  const pintarAlmacen = async () => {
    let s; try { s = await resumenAlmacen(); } catch (e) { almacen.replaceChildren(h('p.dato', {}, h('span', {}, `No se pudo calcular: ${e.message}`))); return; }
    const nivel = nivelCuota(s.estimacion);
    const pedir = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
      const ok = await navigator.storage?.persist?.().catch(() => false);
      avisar(ok ? 'El navegador no borrará estos datos por su cuenta.' : 'El navegador no lo concedió. En iPhone ayuda instalar la app en la pantalla de inicio. Respalda tus proyectos igualmente.');
      await pintarAlmacen();
    } } }, 'Pedir que no se borren');
    almacen.replaceChildren(
      h('p.dato', {}, h('span', {}, 'Proyectos'), h('span.suave', { id: 'uso-proyectos' }, `${fmtMB(s.proyectos)} · ${s.archivos} ${s.archivos === 1 ? 'archivo' : 'archivos'}`)),
      h('p.dato', {}, h('span', {}, 'Papelera'), h('span.suave', {}, s.papelera ? fmtMB(s.papelera) : 'Vacía')),
      h('p.dato', {}, h('span', {}, 'Herramientas sin conexión'), h('span.suave', { id: 'uso-offline' }, s.sinConexion ? fmtMB(s.sinConexion) : 'Ninguna descargada')),
      s.estimacion ? h('p.dato', {}, h('span', {}, 'Según el navegador'), h('span.suave', {}, `${fmtTamano(s.estimacion.uso)} de ${fmtTamano(s.estimacion.cuota)}`)) : '',
      nivel === 'poco' || nivel === 'critico' ? h('p.estado-error', {}, nivel === 'critico' ? 'Casi no queda espacio: vacía la papelera o respalda y quita proyectos antes de guardar más.' : 'Queda poco espacio: considera vaciar la papelera o respaldar y quitar proyectos viejos.') : '',
      h('p.dato', {}, h('span', {}, 'Protección contra borrado'), h('span.suave', { id: 'persistente' }, s.persistente == null ? 'No disponible' : s.persistente ? 'Activada' : 'Sin activar')),
      s.persistente === false ? h('div.campo', {}, pedir) : '',
    );
  };

  // Red: qué se conectó en esta pestaña (net-guard) y el interruptor de las consultas DOI/ISBN (CONTEXT §8.4)
  const red = h('div.grupo', {});
  const interruptorRed = h('input', { type: 'checkbox', id: 'consultas-externas' });
  interruptorRed.checked = ajustes().datos.consultasExternas;
  interruptorRed.addEventListener('change', async () => {
    try {
      await guardarAjustes({ datos: { consultasExternas: interruptorRed.checked } });
      avisar(interruptorRed.checked ? 'Búsquedas DOI/ISBN activadas: solo ocurren cuando pulsas «Buscar».' : 'Búsquedas DOI/ISBN desactivadas: la app no se conecta a ningún sitio externo.');
    } catch (e) { avisar(`No se pudo guardar: ${e.message}`); interruptorRed.checked = !interruptorRed.checked; }
  });
  const pintarRed = () => {
    const rr = registroRed();
    red.replaceChildren(
      h('p.dato', {}, h('span', {}, 'Conexión'), h('span.suave', { id: 'en-linea' }, navigator.onLine ? 'Con internet' : 'Sin internet')),
      h('p.dato', {}, h('span', {}, 'Adónde se conecta la app'), h('span.suave', {}, `Solo a ${location.host}`)),
      h('p.dato', {}, h('span', {}, 'Peticiones en esta sesión'), h('span.suave', { id: 'peticiones' }, `${rr.permitidas}${rr.bloqueadas ? ` · ${rr.bloqueadas} bloqueadas` : ''}`)),
      h('p.dato', {}, h('span', {}, 'Búsquedas DOI/ISBN en esta sesión'), h('span.suave', { id: 'externas' }, String(rr.ultimas.filter((x) => x.externa).length))),
      h('label.opcion-check', { for: 'consultas-externas' }, interruptorRed, h('span', {}, 'Permitir buscar DOI e ISBN en internet (Citas y bibliografía)')),
      h('p.suave.pequeno', {}, `Al pulsar «Buscar» se envía solo ese número a ${Object.values(HOSTS_METADATOS).map((u) => new URL(u).host).join(', ')}. Apagado, la app no se conecta a ningún otro sitio. Mi Uni solo baja sus propios archivos de este sitio. Tus documentos, tu perfil y tus proyectos nunca se envían.`),
    );
  };
  const vigilarRed = () => {
    pintarRed();
    const enLinea = () => pintarRed();
    addEventListener('online', enLinea); addEventListener('offline', enLinea);
    // La vista no tiene desmontar(): el oyente se quita solo cuando el nodo deja de estar en el documento.
    const vigia = setInterval(() => { if (!red.isConnected) { removeEventListener('online', enLinea); removeEventListener('offline', enLinea); clearInterval(vigia); } }, 5000);
  };

  const bAct = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
    avisar('Buscando…');
    const r = await buscarActualizacion();
    avisar(r.error ? `No se pudo comprobar: ${r.error}` : r.hay ? 'Hay una versión nueva. Pulsa «Actualizar» arriba.' : 'Tienes la última versión.');
    if (r.hay) ctx.mostrarActualizacion();
  } } }, 'Buscar actualización');

  const sec = SECCIONES.find((x) => x.id === seccion && !x.ruta);
  const aviso = sePuedeGuardar() ? '' : h('p.estado-error', {}, 'Este navegador no deja guardar datos (¿ventana privada?). Los cambios se perderán al cerrar.');
  if (!sec) {
    const resumen = {
      perfil: a.perfil.nombre || 'Sin completar: tus portadas saldrán vacías',
      cursos: ((n) => (n === 0 ? 'Ningún curso activo' : n === 1 ? '1 curso activo' : `${n} cursos activos`))(a.cursos.filter((c) => !c.archivado).length),
      formato: `${ESTILOS_CITA.find((x) => x.id === a.formato.estiloCita)?.nombre || a.formato.estiloCita} · ${PAPELES.find((x) => x.id === a.formato.papel)?.nombre || a.formato.papel}`,
      apariencia: NOMBRE_TEMA[temaActual()],
      red: a.datos.consultasExternas ? 'Búsquedas DOI/ISBN activadas' : 'Búsquedas DOI/ISBN desactivadas',
      app: `Shell ${ctx.version}`,
      diagnostico: a.datos.diagnostico ? 'Activado' : 'Desactivado',
    };
    main.append(
      h('h1.par', {}, 'Ajustes. ', h('span.suave', {}, 'Elige una sección.')),
      aviso,
      seccion ? h('p.estado-error', {}, 'Esa sección no existe; aquí están todas.') : '',
      h('nav.panel-ajustes', { 'aria-label': 'Secciones de Ajustes' },
        ...SECCIONES.map((x) => h('a.fila-ajuste', { href: x.ruta || `#/ajustes/${x.id}`, dataset: { seccion: x.id } },
          h('span.fila-ajuste-texto', {}, h('span.fila-ajuste-titulo', {}, x.titulo), h('span.suave.pequeno', {}, resumen[x.id] || x.texto)),
          h('span.fila-ajuste-flecha', { 'aria-hidden': 'true' }, '›')))),
    );
    return;
  }
  const cuerpo = {
    perfil: () => [fPerfil()],
    formato: () => [fFormato()],
    apariencia: () => [h('p.suave', {}, 'Solo en este dispositivo. «Sistema» sigue el modo claro u oscuro del teléfono.'), h('div.segmentos', { role: 'radiogroup', 'aria-label': 'Tema' }, ...segs)],
    copias: () => [
      h('p.suave', {}, 'Un solo ZIP con tu perfil, tus ajustes y todos tus proyectos. Guárdalo fuera del teléfono; sirve para pasar a otro teléfono o recuperar todo.'),
      progresoCopia,
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', on: { click: copiaCompleta } }, 'Exportar todo'),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: restaurarCopia } }, 'Restaurar una copia')),
      h('h2.titulo-seccion', {}, 'Solo perfil y ajustes'),
      h('p.suave', {}, 'Un archivo pequeño (.json) sin proyectos, para llevar tus datos y preferencias a otro navegador.'),
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', on: { click: exportar } }, 'Exportar ajustes'),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: () => archivo.click() } }, 'Importar ajustes'),
        archivo),
      h('h2.titulo-seccion', {}, 'Avisos'),
      fRespaldos(),
    ],
    almacenamiento: () => { pintarAlmacen(); return [almacen]; },
    red: () => { vigilarRed(); return [red]; },
    app: () => [
      h('div.grupo', {},
        h('p.dato', {}, h('span', {}, 'Versión'), h('span.suave', {}, `Shell ${ctx.version}`)),
        h('div.campo', {}, bAct)),
      h('div.acciones-fila', {},
        h('a.enlace', { href: '#/privacidad' }, 'Privacidad'),
        h('a.enlace', { href: '#/creditos' }, 'Créditos y licencias'),
        h('a.enlace', { href: CODIGO_FUENTE, target: '_blank', rel: 'noopener noreferrer' }, 'Código fuente')),
      h('p', {}, h('a.enlace', { href: './pruebas/' }, 'Páginas de prueba de la Fase 0')),
    ],
  }[sec.id]();
  main.append(
    h('a.enlace.volver-ajustes', { href: '#/ajustes' }, '‹ Ajustes'),
    h('h1.par', {}, `${sec.titulo}. `, h('span.suave', {}, sec.texto + '.')),
    aviso,
    ...cuerpo,
    h('div.estado-fijo', {}, estado),
  );
}
