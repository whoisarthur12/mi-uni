// Portadas (CONTEXT §9.5, INSTRUCTIONS 3.3): maquetación pura, sin DOM ni pdf-lib, probada en Node.
// Una sola maqueta alimenta el PDF (engines/pdf/portada.js) y el .docx (engines/portada/docx.js): así los dos salen
// iguales. Medidas en puntos (1 pt = 1/72 in), y desde el borde de arriba de la página.

export const PLANTILLAS = [
  { id: 'apa', nombre: 'APA 7 (portada de estudiante)', interlineado: 2, numeroPagina: true },
  { id: 'generica', nombre: 'Universitaria' },
  { id: 'sobria', nombre: 'Sobria' },
  { id: 'logo', nombre: 'Universitaria con logo', logo: true },
];
export const CAMPOS = [
  { id: 'titulo', etiqueta: 'Título del trabajo', perfil: null },
  { id: 'autor', etiqueta: 'Autor o autores', perfil: 'nombre' },
  { id: 'matricula', etiqueta: 'Matrícula', perfil: 'matricula' },
  { id: 'universidad', etiqueta: 'Universidad', perfil: 'universidad' },
  { id: 'facultad', etiqueta: 'Facultad', perfil: 'facultad' },
  { id: 'carrera', etiqueta: 'Carrera o escuela', perfil: 'carrera' },
  { id: 'materia', etiqueta: 'Materia', curso: 'nombre' },
  { id: 'codigo', etiqueta: 'Código de la materia', curso: 'codigo' },
  { id: 'seccion', etiqueta: 'Sección', curso: 'seccion' },
  { id: 'profesor', etiqueta: 'Profesor o profesora', curso: 'profesor' },
  { id: 'fecha', etiqueta: 'Fecha de entrega', perfil: null },
  { id: 'ciudad', etiqueta: 'Ciudad', perfil: 'ciudad' },
];
export const PAPEL_PT = { carta: [612, 792], a4: [595.28, 841.89] };
export const INTERLINEADOS = [1, 1.15, 1.5, 2];
const LINEA = 1.15; // alto de una línea sencilla, en tamaños de letra (Times New Roman y Arial en Word)
const MAX_LOGO_ALTO = 90; // 3,2 cm
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «2026-12-31» → «31 de diciembre de 2026». Sin zona horaria: la fecha es la que el usuario eligió. */
export function fechaLarga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return String(iso || '').trim();
  return `${+m[3]} de ${MESES[+m[2] - 1]} de ${m[1]}`;
}

const limpio = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Qué va en cada plantilla: bloques arriba / centro / abajo (o «flujo», de arriba hacia abajo) con grupos de párrafos.
 * Un grupo con todos sus valores vacíos no sale, ni su etiqueta. `antes` es el hueco antes del grupo, en líneas.
 */
export function contenido(plantilla, datos) {
  const d = Object.fromEntries(CAMPOS.map((c) => [c.id, limpio(datos?.[c.id])]));
  d.fecha = fechaLarga(d.fecha);
  const p = (texto, o = {}) => ({ texto, ...o });
  const g = (antes, ...parrafos) => ({ antes, parrafos });
  const etiquetado = (antes, etiqueta, ...valores) => (valores.some(Boolean) ? g(antes, p(etiqueta, { negrita: true }), ...valores.map((v) => p(v))) : g(antes));
  const curso = d.codigo && d.materia ? `${d.codigo}: ${d.materia}` : d.materia || d.codigo;
  if (plantilla === 'apa') {
    // Manual APA 7, 2.3: título en negrita 3-4 líneas por debajo del margen; una línea en blanco; autor, afiliación,
    // curso (código y nombre), docente y fecha de entrega; todo centrado y a doble espacio; número de página arriba a la derecha.
    return [{ pos: 'flujo', grupos: [
      g(3, p(d.titulo, { negrita: true })),
      g(1, p(d.autor), p([d.facultad || d.carrera, d.universidad].filter(Boolean).join(', ')), p(curso), p(d.profesor), p(d.fecha)),
    ] }];
  }
  if (plantilla === 'sobria') {
    return [
      { pos: 'arriba', grupos: [g(0, p(d.universidad.toLocaleUpperCase('es')), p(d.facultad), p(d.carrera))] },
      { pos: 'centro', grupos: [g(0, p(d.titulo, { negrita: true, escala: 1.6 })), g(1.5, p(d.autor), p(d.matricula ? `Matrícula ${d.matricula}` : ''))] },
      { pos: 'abajo', grupos: [g(0, p([curso, d.seccion ? `sección ${d.seccion}` : ''].filter(Boolean).join(', ')), p(d.profesor), p([d.ciudad, d.fecha].filter(Boolean).join(', ')))] },
    ];
  }
  // Universitaria (con o sin logo): el formato habitual en República Dominicana y buena parte de América Latina.
  const arriba = { pos: 'arriba', grupos: [g(0, p(d.universidad.toLocaleUpperCase('es'), { negrita: true }), p(d.facultad), p(d.carrera))] };
  if (plantilla === 'logo') arriba.logo = true;
  return [
    arriba,
    { pos: 'centro', grupos: [
      g(0, p(d.materia ? `Asignatura: ${d.materia}${d.codigo ? ` (${d.codigo})` : ''}` : d.codigo ? `Asignatura: ${d.codigo}` : ''), p(d.seccion ? `Sección: ${d.seccion}` : '')),
      etiquetado(1, 'Tema:', d.titulo),
      etiquetado(1, 'Presentado por:', d.autor, d.matricula ? `Matrícula: ${d.matricula}` : ''),
      etiquetado(1, 'Presentado a:', d.profesor),
    ] },
    { pos: 'abajo', grupos: [g(0, p(d.ciudad), p(d.fecha))] },
  ];
}

/** Parte un texto en líneas que caben en `ancho` según `medir(texto) → ancho en pt`. */
export function partirLineas(texto, ancho, medir) {
  const lineas = []; let actual = '';
  for (const palabra of texto.split(' ')) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (medir(prueba) <= ancho) { actual = prueba; continue; }
    if (actual) lineas.push(actual);
    actual = palabra;
    while (medir(actual) > ancho && actual.length > 1) { // palabra más larga que la línea: se corta por letras
      let i = actual.length - 1;
      while (i > 1 && medir(actual.slice(0, i)) > ancho) i--;
      lineas.push(actual.slice(0, i)); actual = actual.slice(i);
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * Maqueta de la portada.
 * @param o.formato { papel, margenCm, fuente, tamanoPt, interlineado, alinear: 'centro'|'izquierda' }
 * @param o.logo { ancho, alto } en píxeles o null
 * @param o.medir (texto, tamano, negrita) → ancho en pt
 */
export function maquetar({ plantilla, datos, formato, logo = null, medir }) {
  const def = PLANTILLAS.find((x) => x.id === plantilla) || PLANTILLAS[0];
  const [W, H] = PAPEL_PT[formato.papel] || PAPEL_PT.carta;
  const margen = Math.min(Math.max(Number(formato.margenCm) || 2.54, 1), 5) / 2.54 * 72;
  const tam = Math.min(Math.max(Number(formato.tamanoPt) || 12, 8), 20);
  const interlineado = INTERLINEADOS.includes(Number(formato.interlineado)) ? Number(formato.interlineado) : (def.interlineado || 1.5);
  const alinear = formato.alinear === 'izquierda' ? 'izquierda' : 'centro';
  const lh = tam * LINEA * interlineado; // alto de línea base
  const anchoUtil = W - 2 * margen;
  const bloques = contenido(def.id, datos).map((b) => {
    const els = [];
    if (b.logo && logo?.ancho > 0 && logo?.alto > 0) {
      const k = Math.min(MAX_LOGO_ALTO / logo.alto, (anchoUtil * 0.6) / logo.ancho);
      els.push({ tipo: 'logo', ancho: logo.ancho * k, alto: logo.alto * k, antes: 0, despues: lh * 0.5, alinear });
    }
    for (const gr of b.grupos) {
      let primero = true;
      for (const par of gr.parrafos) {
        if (!par.texto) continue;
        const t = tam * (par.escala || 1); const lhp = t * LINEA * interlineado;
        const lineas = partirLineas(par.texto, anchoUtil, (s) => medir(s, t, !!par.negrita));
        els.push({ tipo: 'texto', texto: par.texto, lineas, negrita: !!par.negrita, tam: t, lh: lhp, alto: lineas.length * lhp, antes: primero && (els.length || b.pos === 'flujo') ? gr.antes * lh : 0, alinear });
        primero = false;
      }
    }
    if (els.length) els[els.length - 1].despues = 0;
    const alto = els.reduce((a, e, i) => a + e.antes + e.alto + (i < els.length - 1 && e.tipo === 'logo' ? e.despues : 0), 0);
    return { pos: b.pos, els, alto };
  }).filter((b) => b.els.length);

  // Posición vertical: arriba desde el margen; abajo pegado al margen de abajo (con media línea de holgura para que en
  // Word, con otra fuente o métricas, no salte a una segunda página); centro, centrado en el hueco que queda.
  const arriba = H - margen; // y del margen de abajo, desde arriba de la página
  const holgura = lh * 0.5;
  const sup = bloques.filter((b) => b.pos === 'arriba' || b.pos === 'flujo').reduce((a, b) => a + b.alto, 0);
  const inf = bloques.filter((b) => b.pos === 'abajo').reduce((a, b) => a + b.alto, 0);
  const cen = bloques.filter((b) => b.pos === 'centro').reduce((a, b) => a + b.alto, 0);
  const hueco = arriba - margen - holgura - sup - inf - cen;
  const minimo = lh; // hueco mínimo entre bloques
  const nb = bloques.some((b) => b.pos === 'centro') ? 2 : 1;
  const desborda = bloques.length > 1 && bloques.some((b) => b.pos !== 'flujo') ? hueco < minimo * nb : hueco < 0;
  let y = margen; const elementos = [];
  for (const b of bloques) {
    let delta = 0;
    if (b.pos === 'centro') delta = Math.max(minimo, hueco / 2);
    if (b.pos === 'abajo') delta = Math.max(minimo, arriba - holgura - inf - y);
    b.els.forEach((e, i) => {
      const antes = e.antes + (i === 0 ? delta : 0) + (i > 0 && b.els[i - 1].tipo === 'logo' ? b.els[i - 1].despues : 0);
      y += antes;
      elementos.push({ ...e, antes, y });
      y += e.alto;
    });
  }
  return {
    plantilla: def.id, pagina: { ancho: W, alto: H }, margen, fuente: formato.fuente || 'Times New Roman', tamano: tam, interlineado, alinear,
    numeroPagina: !!def.numeroPagina, elementos, desborda: desborda || y > arriba + 0.01,
  };
}
