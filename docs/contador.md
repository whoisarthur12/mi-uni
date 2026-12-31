# Contador de palabras (Fase 3, bloque 14)

Herramienta de CONTEXT §9.8 e INSTRUCTIONS 3.2, sobre el motor de texto compartido `js/engines/text/` (INSTRUCTIONS 3.1).
No hay dependencias nuevas. El texto no sale del teléfono ni se guarda en ningún sitio; solo queda guardado si el usuario
guarda el informe en un proyecto.

## Qué hace
- **Entrada:**
  - texto pegado o escrito;
  - un archivo .txt, .md, .docx o .pdf (abierto, soltado o tomado de un proyecto).
- **Conteos:** palabras, caracteres con y sin espacios, oraciones, párrafos y páginas aproximadas.
- **Límite:** «Te quedan …» o «Te pasas del límite por …». Se recuerda entre visitas.
- **Tiempos:** lectura en silencio (230 palabras por minuto) y exposición oral (140 palabras por minuto). Las dos velocidades
  se pueden editar.
- **Legibilidad:** índice INFLESZ con su grado («Normal», «Algo difícil»…) e índice Fernández-Huerta. Solo se calcula con al
  menos 100 palabras y 3 oraciones.
- **Listas:**
  - palabras más usadas, sin palabras vacías;
  - palabras repetidas a menos de 30 palabras de distancia;
  - oraciones largas (desde 40 palabras, ajustable);
  - muletillas.
- **Informe** en Markdown: se puede copiar o guardar como `nota` en un proyecto (CONTEXT §9.0: el Contador guarda una
  nota con el informe, opcional).
- **Ajustes de páginas:**
  - fuente, tamaño, interlineado, márgenes y papel;
  - empiezan con los valores de Ajustes › Formato y se recuerdan en este dispositivo (no son datos personales).

## Motor de texto (`js/engines/text/`)
- `texto.js` — `limpiar`, `normalizar`, `parrafos`, `palabrasWord`, `tokens`, `oraciones` y `silabas`. Es lógica pura y
  corre igual en workers y en Node.
- `analisis.js` — `analizar`, `legibilidad`, `gradoInflesz`, `palabrasPorPagina` y `minutos`.
- `extraer.js` — texto de .txt (UTF-8 o Windows-1252), .md (sin marcas) y .docx. El .docx se lee con `core/zip.js` y se
  extrae con expresiones sobre `word/document.xml`, porque un worker no tiene `DOMParser`.
- `analizar-worker.js` — el análisis corre en un worker (`runOnce`). Medido con 100.000 palabras, del cambio al resultado:

  | Motor | Tiempo | Mayor bloqueo de la pantalla |
  |---|---|---|
  | Chromium | 0,51 s | 129 ms |
  | Firefox | 0,66 s | 149 ms |
  | WebKit | 0,49 s | 96 ms |

  El bloqueo es poner 600 KB en el cuadro de texto, no el análisis.
- `js/engines/pdf/texto.js` — texto de un PDF con pdf.js. Arma las líneas por posición y abre párrafo cuando el hueco vertical
  pasa de 1,5 líneas. Une las palabras cortadas con guion a final de línea. Si el PDF está escaneado (no tiene texto), avisa.

### Palabras «como Word»
La cifra grande cuenta como Word: secuencias separadas por espacios en blanco.
- Una raya o un guion sueltos entre espacios cuentan como palabra.
- «hola—dijo» cuenta como una sola.
- Los espacios no separables separan.

Para el análisis (sílabas, frecuencias, legibilidad) se usan los `tokens`:
- solo lo que lleva letras o números;
- la raya y la barra separan;
- el guion corto une («franco-alemán» es una palabra).

**Tolerancia frente a Word.** Este contenedor no tiene Word, así que la regla sale del comportamiento documentado de Word y
de las pruebas de `tests/core/texto.test.mjs`. Diferencias conocidas:
- Las notas al pie y al final de un .docx no se cuentan; Word las cuenta solo si se marca «Incluir cuadros de texto, notas al
  pie y notas al final», y la app lo avisa.
- Tampoco se cuentan los cuadros de texto.
- En un PDF, el número de párrafos es aproximado.

**Pendiente:** que el dueño compare 3 textos suyos con Word en su computador.

### Oraciones
Cada párrafo cierra su oración, así que un título sin punto cuenta como una oración. Un punto **no** cierra la oración:
- en números (3.14, 1.500) ni dentro de URL;
- tras una abreviatura de la lista (Sr., Dra., pág., fig., cap., aprox., etc.);
- tras una inicial suelta («J. R. R. Tolkien»);
- en siglas con puntos («EE. UU.», «a. C.»).

Además, si lo que sigue va en minúscula o con coma, la oración continúa: «¿Por qué?», preguntó; «Esperé... y nada».

«etc.», «EE. UU.» y «a. C.» sí cierran la oración si sigue una mayúscula. Hay 22 casos probados.

### Sílabas
Por reglas de la *Ortografía* de la RAE (2010):
- **Vocales abiertas:** a, e, o; también í y ú con tilde, que rompen el diptongo.
- **Diptongo:** abierta con cerrada átona, o dos cerradas distintas.
- **Hiato:** dos abiertas, o dos vocales iguales.
- La h intercalada no impide el diptongo («ahu-mar», «prohi-bir»).
- La u de «que, qui, gue, gui» no suena.
- La y final es vocal («hoy», «muy»).
- «guion», «huir» y «truhan» son monosílabos (RAE 2010).

Hay 45 palabras probadas. El conteo es aproximado en extranjerismos y casos raros.

## Legibilidad: fórmulas y fuentes (verificadas el 31-dic-2026)
INSTRUCTIONS 3.2 pide verificar las fórmulas con la fuente original antes de publicarlas. Así quedó:

### INFLESZ (Flesch-Szigriszt)
**Fuente:** Barrio-Cantalejo I. M., Simón-Lorda P., Melguizo M., Escalona I., Marijuán M. I., Hernando P. «Validación de la
Escala INFLESZ para evaluar la legibilidad de los textos dirigidos a pacientes». *An. Sist. Sanit. Navar.* 2008; 31 (2):
135-152. Leído en recyt.fecyt.es.

**Fórmula usada:**

    IFSZ = 206,835 − 62,3 · (sílabas / palabras) − (palabras / frases)

El artículo la imprime como «206,835 – 62,3 x (Sílabas/Palabra – Palabras/Frases)». Tomado al pie de la letra, ese paréntesis
da resultados imposibles: con un texto de prensa, 996,8 en vez de 66,2. La forma correcta se deduce de tres cosas:
- es la adaptación de la fórmula de Flesch, que el mismo artículo cita como «206.835 − 0.846 Sílabas/Palabra − 1.015
  Palabras/Frase» (con otra errata, 0.846 por 84,6);
- en la de Flesch los dos términos se restan por separado;
- con esta forma, los textos de prensa caen en la zona que el artículo da como «Normal».

**Escala** (tabla 3 del artículo):

| Puntos | Grado |
|---|---|
| 0–40 | Muy difícil |
| 40–55 | Algo difícil |
| 55–65 | Normal |
| 65–80 | Bastante fácil |
| > 80 | Muy fácil |

En los límites compartidos se toma el tramo de arriba (40 es «Algo difícil», 55 es «Normal», 65 es «Bastante fácil»).
El 80 se queda en «Bastante fácil», porque la tabla dice «> 80» para «Muy fácil».

### Fernández-Huerta
**Fuente original:** Fernández Huerta J. «Medidas sencillas de lecturabilidad». *Consigna* 1959; (214): 29-32. No se consigue en
línea.

Se cita casi siempre como `206,84 − 0,60·P − 1,02·F`, con P = sílabas y F = frases en una muestra de 100 palabras. Gwillim Law
(LINGUIST List 22.2332, 2 de junio de 2011, leído en listserv.linguistlist.org) explica por qué esa forma tiene un error:
- con más frases en 100 palabras, las oraciones son más cortas y el texto debería ser más fácil, pero la fórmula baja la nota;
- comparada con la de Flesch, en la que se basa, la fracción está invertida.

**Fórmula usada:** la forma escalable que se deduce de esa corrección, con la longitud de oración como en Flesch:

    FH = 206,84 − 60 · (sílabas / palabras) − 1,02 · (palabras / frases)

Con una muestra de 100 palabras y 10 frases da lo mismo que la forma habitual. Se muestra como dato secundario y sin escala
propia: la escala de 7 tramos de Fernández-Huerta no está verificada.

**Pendiente para el dueño:** si su universidad usa otra variante, se ajusta.

Las dos medidas son **orientativas**: cuentan el largo de las palabras y de las oraciones, no la calidad del texto. La pantalla
lo dice.

## Páginas aproximadas
Se toman 550 palabras por página para Times New Roman 12 a espacio sencillo en Carta con márgenes de 2,54 cm (CONTEXT
§9.8: ~500–600). A doble espacio son 275 (CONTEXT: ~250–300). Esa cifra se ajusta con:
- un factor de ancho por fuente: Arial 0,86, Calibri 0,98 y Georgia 0,90, estimados por el ancho medio de sus letras;
- el cuadrado del tamaño;
- el área de texto;
- el interlineado.

Todo es ajustable y la pantalla dice que es aproximado.

## Pruebas
- `tests/core/texto.test.mjs` (16 pruebas):
  - normalizar y limpiar;
  - palabras al estilo Word y tokens;
  - párrafos y 22 casos de oraciones;
  - 45 palabras de sílabas;
  - legibilidad con números calculados a mano y límites de la escala;
  - análisis completo y 100.000 palabras en menos de 2 s;
  - páginas;
  - extracción de .md, .docx (de verdad, en ZIP), Windows-1252 y líneas de PDF.
- `tests/ui/bloque14.e2e.cjs` (Chromium, Firefox y WebKit), 8 pasos:
  1. pegar texto: conteos, límite en los dos sentidos, legibilidad y muletillas;
  2. ajustes que se recuerdan;
  3. .docx sin lo borrado con control de cambios;
  4. PDF con palabra cortada y dos párrafos;
  5. .md y .txt en Windows-1252;
  6. informe guardado como nota en un proyecto nuevo;
  7. 100.000 palabras;
  8. sin conexión.
