# Plantillas imprimibles (Fase 5, bloque 23)

INSTRUCTIONS 5.2 y CONTEXT §9.11. Sin dependencias nuevas: pdf-lib, que ya está vendorizado.

## Qué hace
- **12 plantillas:**
  - Rayada (con margen rojo opcional), Cornell (pistas, notas y resumen), cuadriculada, de puntos y milimetrada
    (líneas de 1, 5 y 10 mm con tres grosores);
  - planificador semanal (desde el lunes de la fecha elegida, con notas) y mensual (mes y año);
  - horario en blanco (franja de horas y sábado opcionales; **puede traer el horario fijado en Horarios**);
  - lista de tareas, cuadro de repaso espaciado, portada de cuaderno (con los datos del perfil) y tarjetas de
    estudio (4, 6, 8 o 10 por hoja, con líneas de corte).
- **Parámetros:**
  - papel (el de Ajustes; Carta por defecto) y orientación (cada plantilla trae la suya);
  - márgenes de 5 a 30 mm y **margen de perforación**: +10 mm a la izquierda, o arriba en horizontal;
  - separación o tamaño de cuadro de 3 a 20 mm, en pasos de 0,5;
  - color (5) y grosor (fino 0,3 pt, medio 0,6 pt, grueso 1 pt);
  - encabezado con nombre y materia (desde el perfil y las materias de Ajustes) y una línea para la fecha;
  - de 1 a 50 páginas.
- Se recuerdan los últimos ajustes (localStorage, sin los datos personales).
- **Vista previa** en canvas con las mismas figuras que el PDF. La pantalla de resultado ofrece Descargar, Guardar
  en… y Guardar en un proyecto. Funciona sin conexión.

## Medidas exactas
- Todo se calcula en puntos PDF: 1 mm = 72/25,4 pt.
- Las pruebas comprueban la separación entre líneas al centésimo de punto (8 mm y 7,1 mm), los cuadros de 5 mm,
  las líneas de 5 y 10 mm de la milimetrada, el tamaño de página exacto (Carta 612 × 792 pt, A4 595,28 × 841,89 pt)
  y el margen de perforación.
- La cuadrícula se centra en el ancho útil para que no quede un cuadro partido.
- El PDF avisa en la pantalla de resultado: hay que imprimir «a tamaño real» (100 %, sin «ajustar a la página»).
  Si no, el navegador encoge la hoja y las medidas dejan de ser exactas.
- **Falta comprobarlo con regla en una impresión real** (criterio de aceptación).

## Peso
La página se dibuja una sola vez y cada página del PDF la reutiliza como XObject (`embedPdf` + `drawPage`).
Helvetica estándar, sin fuentes incrustadas.

| Plantilla | 1 página |
|---|---|
| Portada | 3,0 KB |
| Rayada | 3,2 KB |
| Tarjetas | 3,2 KB |
| Cornell | 3,6 KB |
| Lista de tareas | 3,8 KB |
| Cuadro de repaso | 4,0 KB |
| Horario | 4,3 KB |
| Cuadriculada | 4,9 KB |
| Planificador semanal | 5,1 KB |
| Planificador mensual | 5,5 KB |
| Milimetrada | 14,1 KB |
| De puntos | 19,6 KB |

20 páginas rayadas pesan 9,7 KB.

## Pruebas
- `tests/core/plantillas.test.mjs` (8): catálogo y valores por defecto, caja y perforación, separación exacta,
  cuadrícula y milimetrada, planificadores (fechas en su columna), horario con clases, encabezado y portada, y el
  PDF de cada plantilla (30 páginas apenas pesan más que una).
- `tests/ui/bloque23.e2e.cjs` (3 motores):
  - desde Inicio, con el papel de Ajustes (A4) y el nombre del perfil, 20 páginas;
  - cada plantilla del catálogo, con su vista previa dibujada y la orientación correcta;
  - los parámetros, que se recuerdan al recargar;
  - el horario fijado y el mes de febrero de 2027;
  - guardar en un proyecto;
  - uso sin conexión.
- Auditoría: `plantillas-rayada` y `plantillas-horario`, claro y oscuro, 0 problemas.
