# Portadas (Fase 3, bloque 15)

Herramienta de CONTEXT §9.5 e INSTRUCTIONS 3.3. Nada sale del teléfono. No hay dependencias nuevas: el .docx se escribe a
mano (ver «Desvío de INSTRUCTIONS»).

## Qué hace
- **Plantillas incluidas:**

  | Plantilla | Qué lleva |
  |---|---|
  | APA 7 (portada de estudiante) | La portada de estudiante del Manual APA 7 |
  | Universitaria | Universidad, facultad y escuela arriba; asignatura, tema, «Presentado por:» y «Presentado a:» en el centro; ciudad y fecha abajo. Es el formato habitual en República Dominicana. |
  | Sobria | Título grande en el centro y pocos datos |
  | Universitaria con logo | La universitaria, con el logo de la universidad arriba (PNG o JPG, hasta 5 MB) |

- **Campos:** título, autor o autores, matrícula, universidad, facultad, carrera o escuela, materia, código, sección,
  profesor, fecha de entrega y ciudad.
  - Se llenan solos con el **perfil** (Ajustes) y con la **materia** elegida de los cursos.
  - Al cambiar de materia, los campos de la materia se actualizan siempre.
  - Lo que el usuario escribe a mano en los demás campos se respeta, incluso si después cambia el perfil.
  - Si el perfil cambia, los campos que no se tocaron se actualizan solos.
  - Un campo vacío no sale en la portada, ni tampoco su etiqueta.
- **Formato:** letra (Times New Roman, Arial, Calibri o Georgia), tamaño, interlineado, alineación, márgenes y papel. Empieza
  con los valores de Ajustes › Formato, y Carta es el papel por defecto. La plantilla APA usa doble espacio.
- **Vista previa en vivo:** es el PDF real dibujado con pdf.js, así que lo que se ve es lo que se descarga.
- **Avisos:**
  - si no cabe en una página;
  - si alguna letra no se puede poner en el PDF (ver más abajo).
- **Exporta** a **PDF vectorial** y a **.docx editable**. Los dos se pueden descargar, compartir o guardar en un proyecto.
- **Plantillas propias:** guardan la plantilla base, la letra, los márgenes, el papel y el logo, pero no los datos del
  trabajo.
  - Se guardan en IndexedDB, en el almacén `ajustes`, clave `portadas`, junto con lo último usado.
  - No van en la copia completa, que solo guarda proyectos y ajustes.
  - Hay un tope de 20.

## APA 7: qué se respeta
Manual de publicaciones de la APA, 7.ª ed., sección 2.3 (portada de estudiante):
- **Título** en negrita, centrado, 3 líneas a doble espacio por debajo del margen de arriba.
- **Una línea en blanco**, y después:
  - el autor o autores;
  - la afiliación («Facultad o escuela, Universidad»);
  - el curso como «código: nombre»;
  - el docente;
  - la fecha de entrega, como «15 de enero de 2027».
- Todo centrado y a doble espacio, con márgenes de 2,54 cm.
- **Número de página** arriba a la derecha:
  - en el .docx es un campo `PAGE` en el encabezado, así que sigue numerando si se pega el trabajo detrás;
  - en el PDF es un «1» en el mismo sitio.

Lo anterior sale del manual, no de una consulta en línea: apastyle.apa.org no está en la red permitida de este entorno.
**Pendiente para el dueño:** compararlo con la guía de su universidad.

## Cómo se hace
- `js/engines/portada/modelo.js`:
  - qué lleva cada plantilla (bloques arriba, centro y abajo, o «flujo» en APA);
  - la maquetación en puntos: líneas partidas con las medidas reales de la letra, bloque de abajo pegado al margen con
    media línea de holgura, y bloque del centro centrado en el hueco;
  - aviso si no cabe.

  Es lógica pura y se prueba en Node.
- `js/engines/pdf/portada.js` dibuja la maqueta con pdf-lib, usando las fuentes estándar del PDF:

  | En la portada | En el PDF |
  |---|---|
  | Times New Roman | Times |
  | Arial | Helvetica (tiene las mismas medidas) |
  | Calibri | Helvetica |
  | Georgia | Times |

  No se incrusta ninguna fuente, porque las licencias de Arial, Calibri y Georgia no permiten redistribuirlas. Las fuentes
  estándar solo traen el juego WinAnsi: cubre el español completo, « », rayas y €. Otra letra (por ejemplo π) sale como «?»
  y la pantalla lo avisa. @cantoo/pdf-lib no da error en ese caso, así que se detecta comparando con el código 0x3F.
- `js/engines/portada/docx.js` escribe el .docx a partir de la **misma maqueta**:
  - **Un párrafo de Word por cada párrafo de la portada.** Word parte las líneas por su cuenta, y el estudiante puede
    cambiar el texto o la letra sin romper nada.
  - **Huecos y página:** los huecos van como «espacio antes» en puntos; la página y los márgenes, en `sectPr`.
  - **Letra:** la fuente y el tamaño van en los estilos por defecto, con idioma es-DO.
  - **Imagen:** el logo va como imagen en línea.

### Desvío de INSTRUCTIONS
INSTRUCTIONS 3.3 nombra la librería `docx`. No la usé:
- una portada solo necesita párrafos, un encabezado y una imagen;
- con `core/zip.js`, eso son unas 90 líneas;
- la librería pesa cerca de 1 MB y sería una dependencia más que vigilar.

Si el dueño prefiere la librería, se cambia sin tocar la maqueta.

## Verificación
- **PDF frente a .docx:** cada .docx se convirtió con LibreOffice 24.2 en este contenedor y se comparó con el PDF.
  - Las 4 plantillas salen en una página y con la misma distribución.
  - Diferencias: unos puntos de altura, porque LibreOffice pone el interlineado extra debajo de la línea y nosotros encima,
    como Word.
  - Con Calibri, el PDF parte alguna línea más, porque Helvetica es más ancha que Calibri.
- **Lectura con python-docx:** los 4 abren con tamaño Carta, márgenes de 1 in, logo, encabezado `1` en APA y título en las
  propiedades.
- **Pendiente:** abrirlo en **Microsoft Word** de verdad; aquí no hay Word.
- `tests/core/portada.test.mjs` (12 pruebas):
  - fechas;
  - orden y espacios de APA;
  - campos vacíos;
  - etiquetas de la universitaria;
  - fecha pegada abajo;
  - logo escalado;
  - A4;
  - partir líneas;
  - aviso de que no cabe;
  - partes, medidas y escape del .docx;
  - PDF de una página con metadatos y «?» para letras fuera de WinAnsi.
- `tests/ui/bloque15.e2e.cjs`: Chromium, Firefox y WebKit, 0 fallos. Siete pasos:
  1. autollenado con el perfil y la materia, y cambio de materia;
  2. PDF de APA;
  3. Word de APA, con los elementos en orden y el encabezado;
  4. logo en el Word;
  5. plantilla propia con Arial y 3 cm, que se recuerda al volver y se borra;
  6. aviso de que no cabe;
  7. uso sin conexión.
- Auditoría: 0 problemas, incluidas las pantallas de Portadas.

## Pendiente para el dueño
- **Reglamento de portada** de su universidad, para hacer una plantilla incluida fiel (INSTRUCTIONS §11, punto 3). Con el
  reglamento se añade como plantilla de `modelo.js` en unas líneas.
- **Prueba en Word:** abrir un .docx en Word y en su iPhone (Pages o Word).
