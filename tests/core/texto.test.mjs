// Motor de texto (js/engines/text): palabras, oraciones, párrafos, sílabas, normalización, extracción y análisis.
// Uso: node --test tests/core/texto.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, limpiar, parrafos, palabrasWord, tokens, oraciones, silabas } from '../../js/engines/text/texto.js';
import { analizar, legibilidad, gradoInflesz, palabrasPorPagina, minutos } from '../../js/engines/text/analisis.js';
import { tipoDeArchivo, decodificar, textoDeMarkdown, textoDeDocumentXml, extraerTexto } from '../../js/engines/text/extraer.js';
import { textoDePagina } from '../../js/engines/pdf/texto.js';
import { buildZip } from '../../js/core/zip.js';

test('normalizar: minúsculas, sin tildes ni diéresis, conserva la ñ', () => {
  assert.equal(normalizar('ÁRBOL Pingüino Niño ÑANDÚ'), 'arbol pinguino niño ñandu');
});

test('limpiar: saltos de Windows, espacios no separables y de ancho cero, guion blando', () => {
  assert.equal(limpiar('a\r\nb\rc\u00a0d\u200be\u00adf\u202fg'), 'a\nb\nc def g');
});

test('palabras como Word: separadas por espacios; raya suelta cuenta, pegada no separa', () => {
  assert.equal(palabrasWord(''), 0);
  assert.equal(palabrasWord('   \n\t '), 0);
  assert.equal(palabrasWord('Hola mundo'), 2);
  assert.equal(palabrasWord('  Hola   mundo \n\n otra  '), 3);
  assert.equal(palabrasWord('hola — dijo'), 3);
  assert.equal(palabrasWord('hola—dijo'), 1);
  assert.equal(palabrasWord('franco-alemán 3,5 % 1.500'), 4);
  assert.equal(palabrasWord('a\u00a0b'), 2); // el espacio no separable separa en Word
});

test('tokens para el análisis: signos fuera, raya y barra separan, guion une, números cuentan', () => {
  assert.deepEqual(tokens('«Hola», dijo—¡sí!— y/o franco-alemán; 3,5 %… (fin).').map((x) => x.w), ['Hola', 'dijo', 'sí', 'y', 'o', 'franco-alemán', '3,5', 'fin']);
  assert.deepEqual(tokens('— ¿? ... %').map((x) => x.w), []);
  const t = tokens('uno  dos'); assert.equal(t[1].i, 5);
});

test('párrafos: los vacíos no cuentan', () => {
  assert.deepEqual(parrafos('Uno.\n\n\nDos.\n   \nTres'), ['Uno.', 'Dos.', 'Tres']);
});

test('oraciones: abreviaturas, números, iniciales, siglas, comillas, puntos suspensivos y URL', () => {
  const casos = [
    ['El Sr. Pérez llegó. Luego se fue.', 2],
    ['La Dra. Gómez y el Lic. Díaz firmaron.', 1],
    ['Vale 3.14 dólares. Son 1.500 personas.', 2],
    ['Lo dijo J. R. R. Tolkien en 1937. Fin.', 2],
    ['Viven en EE. UU. desde el año 300 a. C. y siguen.', 1],
    ['Llegaron en el 300 a. C. Luego se fueron.', 2],
    ['Viajó a EE. UU. Allí vive.', 2],
    ['Compré pan, leche, etc. Después volví.', 2],
    ['Pan, leche, etc. y más.', 1],
    ['Esperé... y nada. ¿Vienes? ¡Claro!', 3],
    ['Esperé… Nadie vino.', 2],
    ['«¿Por qué?», preguntó. Nadie respondió.', 2],
    ['¡Ay! dijo él. Bien.', 2],
    ['¿Vienes?! Sí.', 2],
    ['Visita www.uni.edu.do para más. Gracias.', 2],
    ['Ver pág. 23 y fig. 4 del cap. 2. Listo.', 2],
    ['Cuesta aprox. diez pesos. Fin.', 2],
    ['Dijo: «Ya voy.» Y se fue.', 2],
    ['Título sin punto\nPrimer párrafo. Segundo.', 3],
    ['(Ver anexo.) Sigue el texto.', 2],
    ['Sin punto final', 1],
    ['', 0],
  ];
  for (const [t, n] of casos) assert.equal(oraciones(t).length, n, `${JSON.stringify(t)} → ${JSON.stringify(oraciones(t))}`);
});

test('sílabas: diptongos, hiatos, h intercalada, u muda, y final (RAE 2010)', () => {
  const casos = {
    casa: 2, árbol: 2, aéreo: 4, poeta: 3, país: 2, baúl: 2, ciudad: 2, cuidado: 3, guerra: 2, guitarra: 3, pingüino: 3, queso: 2,
    hoy: 1, muy: 1, rey: 1, reyes: 2, ahumar: 2, prohibir: 2, búho: 2, leer: 2, chiita: 3, creer: 2, héroe: 3, oír: 2, reír: 2,
    huir: 1, buey: 1, Uruguay: 3, construir: 2, estudiante: 4, ahí: 2, transeúnte: 4, ferrocarril: 4, murciélago: 4, aún: 2, aun: 1,
    día: 2, guion: 1, y: 1, a: 1, constitucionalidad: 7, electroencefalograma: 9, ñandú: 2, ÁRBOL: 2, 'franco-alemán': 5,
  };
  for (const [w, n] of Object.entries(casos)) assert.equal(silabas(w), n, w);
  assert.equal(silabas('123'), 0);
});

test('legibilidad: INFLESZ y Fernández-Huerta (forma de Law) con números conocidos', () => {
  // 100 palabras, 200 sílabas, 5 frases → 206,835 − 124,6 − 20 = 62,2 ; 206,84 − 120 − 20,4 = 66,4
  const l = legibilidad({ palabras: 100, silabas: 200, oraciones: 5 });
  assert.equal(l.inflesz, 62.2); assert.equal(l.huerta, 66.4); assert.equal(l.grado.nombre, 'Normal');
  assert.equal(legibilidad({ palabras: 0, silabas: 0, oraciones: 0 }), null);
  assert.deepEqual([39.9, 40, 54.9, 55, 64.9, 65, 80, 80.1].map((x) => gradoInflesz(x).nombre),
    ['Muy difícil', 'Algo difícil', 'Algo difícil', 'Normal', 'Normal', 'Bastante fácil', 'Bastante fácil', 'Muy fácil']);
});

test('análisis: conteos, frecuentes sin palabras vacías, repeticiones cercanas, largas y muletillas', () => {
  const t = 'El proyecto avanza. El proyecto, o sea, el proyecto mejora bastante.\n\nBueno, otra idea distinta aparece aquí.';
  const r = analizar(t, { largaDesde: 6 });
  assert.equal(r.conteos.palabras, 17);
  assert.equal(r.conteos.oraciones, 3);
  assert.equal(r.conteos.parrafos, 2);
  assert.equal(r.conteos.caracteres, t.replace(/\n/g, '').length);
  assert.equal(r.conteos.caracteresSinEspacios, t.replace(/\s/g, '').length);
  assert.deepEqual(r.frecuentes[0], { palabra: 'proyecto', veces: 3 });
  assert.ok(!r.frecuentes.some((f) => ['el', 'sea'].includes(f.palabra)));
  assert.deepEqual(r.repeticiones[0], { palabra: 'proyecto', veces: 2 });
  assert.deepEqual(r.muletillas.map((m) => m.expresion).sort(), ['bueno', 'o sea']);
  assert.equal(r.totalLargas, 2);
});

test('análisis: 100.000 palabras en menos de 2 s (Node)', () => {
  const base = 'El Gobierno aprobó ayer un plan para mejorar el transporte público en las principales ciudades del país. ';
  const t = base.repeat(Math.ceil(100000 / 17));
  const t0 = performance.now(); const r = analizar(t);
  assert.ok(r.conteos.palabras >= 100000);
  assert.ok(performance.now() - t0 < 2000);
});

test('páginas y minutos orientativos', () => {
  assert.equal(palabrasPorPagina({ interlineado: 1 }), 550);
  assert.equal(palabrasPorPagina({ interlineado: 2 }), 275);
  assert.ok(palabrasPorPagina({ fuente: 'Arial', interlineado: 2 }) < 275);
  assert.ok(palabrasPorPagina({ tamano: 11, interlineado: 2 }) > 275);
  assert.equal(minutos(460, 230), 2);
  assert.equal(minutos(10, 0), 0);
});

test('extraer: tipo de archivo y codificación (UTF-8 con BOM y Windows-1252)', () => {
  assert.equal(tipoDeArchivo('a.DOCX'), 'docx'); assert.equal(tipoDeArchivo('a.md'), 'md'); assert.equal(tipoDeArchivo('a.txt'), 'txt');
  assert.equal(tipoDeArchivo('a.pdf'), 'pdf'); assert.equal(tipoDeArchivo('a.odt'), null);
  assert.equal(decodificar(new Uint8Array([0xef, 0xbb, 0xbf, 0x63, 0x61, 0xc3, 0xb1, 0x61])), 'caña');
  assert.equal(decodificar(new Uint8Array([0x63, 0x61, 0xf1, 0x61])), 'caña');
});

test('extraer: Markdown sin marcas', () => {
  const md = '# Título\n\nTexto con **negrita**, _cursiva_ y [un enlace](https://x.y).\n\n- uno\n- dos\n\n```js\nconst x = 1;\n```\n\n> cita';
  assert.equal(textoDeMarkdown(md).replace(/\n+/g, ' | ').trim(), 'Título | Texto con negrita, cursiva y un enlace. | uno | dos | cita');
});

test('extraer: document.xml de Word (texto, tabulaciones, saltos, entidades; sin borrados ni códigos de campo)', () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Hola</w:t></w:r><w:r><w:t xml:space="preserve"> mundo &amp; más</w:t></w:r></w:p>' +
    '<w:p/><w:p><w:r><w:t>A</w:t><w:tab/><w:t>B</w:t><w:br/><w:t>C</w:t></w:r><w:del><w:r><w:delText>borrado</w:delText></w:r></w:del>' +
    '<w:r><w:instrText> PAGE </w:instrText></w:r></w:p></w:body></w:document>';
  assert.equal(textoDeDocumentXml(xml), 'Hola mundo & más\n\nA\tB\nC');
});

test('extraer: .docx de verdad (ZIP con word/document.xml) y aviso de notas al pie', async () => {
  const xml = '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Uno dos tres.</w:t></w:r></w:p></w:body></w:document>';
  const zip = buildZip([{ name: 'word/document.xml', blob: new Blob([xml]) }, { name: 'word/footnotes.xml', blob: new Blob(['<x/>']) }]);
  const r = await extraerTexto(new File([zip], 'Ensayo.docx'));
  assert.equal(r.texto, 'Uno dos tres.'); assert.equal(r.avisos.length, 1);
  await assert.rejects(extraerTexto(new File([new Uint8Array([1, 2, 3])], 'roto.docx')), /docx válido/);
  await assert.rejects(extraerTexto(new File(['x'], 'a.odt')), /no se puede leer/);
});

test('PDF: líneas, párrafos por hueco vertical y palabras cortadas con guion', () => {
  const tr = (str, y, eol = true) => ({ str, x: 72, y, alto: 12, eol });
  const t = textoDePagina([tr('Primera línea del pá-', 700), tr('rrafo sigue aquí.', 686), tr('Otro párrafo.', 640), tr('', 630)]);
  assert.equal(t, 'Primera línea del párrafo sigue aquí.\n\nOtro párrafo.');
});
