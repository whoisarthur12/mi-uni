# ADR-014 — Eventos, diagnóstico local y buscador (bloque 5)

- **Estado:** propuesta (30-dic-2026). Pendiente de que el dueño la apruebe con el PR.
- **Contexto:** ADR-011 dejó para después del Compresor y antes del MVP tres requisitos de la Fase 1 de INSTRUCTIONS: los puntos 6, 7 y 8 (eventos, diagnóstico y buscador). Hasta ahora existían como puntos de enganche mínimos en `js/core/hooks.js`: un bus sin catálogo, un registro en memoria y un filtro de herramientas. Ese archivo desaparece.

## Decisión

### 1. Eventos — `js/core/events.js` (+ `events-modelo.js`, lógica pura)
- **Catálogo cerrado:** solo los nombres de CONTEXT §8.7. Publicar o suscribirse a otro nombre falla.
- **Payload:** objeto plano; cada evento tiene su lista de campos permitidos, más `origen`. Los valores solo pueden ser:
  - identificadores: `^[A-Za-z0-9_.:-]{1,64}$`, sin espacios, para que un nombre de archivo o una frase no pasen;
  - números finitos;
  - booleanos.

  Un payload inválido **no se publica**: se anota en consola y en el diagnóstico (código `payload` o `nombre`), y el flujo de la herramienta sigue. Lo que se entrega va congelado (`Object.freeze`).
- **Canal por módulo:** el shell crea `ctx.events = crearCanal(id)` al montar cada módulo y llama a `cerrar()` al desmontarlo, aunque `montar()` falle. Cerrar el canal cancela todas sus suscripciones. El canal añade `origen` a lo que el módulo publica.
- **Un oyente que lanza** no corta a los demás ni a quien publica.
- **Cambios de nombre:**
  - `perfil:cambiado` pasa a ser `perfil:actualizado`, que es el nombre del catálogo.
  - `compresor:resultado` se elimina porque no está en el catálogo; sus cifras van ahora al diagnóstico (`compresor:fin`).
  - `${tipo}:añadido` se elimina; `eventoDeRecurso()` decide el nombre según el tipo de recurso.
- **Qué publica el núcleo:**
  - `documento:generado` al guardar en un proyecto lo que produjo una herramienta (con `origen`);
  - `documento:importado` al guardar un archivo sin `origen`, es decir, añadido por el usuario;
  - `proyecto:creado` al crear un proyecto, y también al importar un ZIP (`origen: 'importacion'`);
  - `proyecto:exportado` al generar el ZIP;
  - `perfil:actualizado` al cambiar los ajustes.
- **`origen` de los recursos:** es el **id** del módulo (`'compresor'`), ya no su nombre visible. El panel del proyecto lo traduce con el catálogo de herramientas.

### 2. Diagnóstico local — `js/core/diag.js` (+ `diag-modelo.js`)
- **Opt-in**, apagado por defecto. Se guarda en `datos.diagnostico` de los ajustes, así que viaja con «Exportar ajustes».
  - Mientras la app no sabe todavía si está activado (durante el arranque), hasta 50 registros esperan en memoria y luego se guardan o se descartan.
  - Apagado, **no se escribe nada**: verificado en los 3 motores.
- **Almacenamiento:** almacén `diagnostico` en IndexedDB (la base pasa a la versión 3; migración que solo añade). Conserva los **últimos 500** registros: con 520 escritos quedan 500, del 20 al 519 (verificado en los 3 motores).
- **Registro:** `{ t, evento, modulo, duracionMs, exito, codigo, versionApp, dispositivo, …hasta 8 cifras }`.
  - `dispositivo` = `{ tipo: movil|escritorio, motor: chromium|gecko|webkit|otro, ramGB }`. Nunca el user agent completo. En iOS, el motor es siempre WebKit, aunque el navegador sea Chrome o Firefox.
  - **Nunca texto libre.** `e.message` no se guarda, porque puede contener una ruta o un nombre de archivo. Se usa `codigoDeError(e)`: `e.code`, si no `e.name`, si no `'error'`. Las cadenas que no parecen un código se descartan.
  - `diag()` nunca lanza.
- **Qué se anota hoy:**
  - el Compresor (`compresor:fin`: éxito o error, tiempo, bytes de entrada y salida, partes, pasadas y escalera);
  - la carga de cada módulo (`modulo:carga`);
  - la descarga para usar sin conexión (`offline:descarga`);
  - los errores del service worker, de los ajustes y de los eventos;
  - los cierres de pestaña detectados (ADR-003);
  - la limpieza de importaciones a medias.

  Las rutas visitadas ya no se anotan: no sirven para medir rendimiento.
- **Pantalla `#/ajustes/diagnostico`:**
  - interruptor con su explicación;
  - por herramienta: operaciones, porcentaje sin errores y mediana; el p90 solo con 10 o más operaciones;
  - **indicador de integración**: proyectos con archivos de 2 o más herramientas;
  - datos del dispositivo;
  - **«Copiar reporte»**: portapapeles, o un cuadro de texto seleccionable si el navegador no deja copiar;
  - **«Borrar registro»**, con confirmación.

  No hace ninguna petición de red: 0 peticiones a otros orígenes en los 3 motores.

### 3. Buscador — `js/core/search.js` (lógica pura)
- **Índice en memoria**, armado al abrir Inicio con:
  - herramientas: nombre, descripción, claves y categoría;
  - proyectos;
  - metadatos de los archivos guardados (`listarTodosRecursos()`, que no lee el contenido).

  Los archivos de proyectos que ya no existen no entran en el índice.
- **Reglas de búsqueda:**
  - no distingue tildes ni mayúsculas;
  - con varias palabras, **deben aparecer todas**;
  - **sinónimos de uso estudiantil** («achicar», «bajar peso» → Comprimir; «carátula» → Portadas; «juntar» → Unir; «bibliografía» → Citas);
  - **un error de tecleo** en palabras de 5 letras o más («comprimri», «quimca»).
- **Orden:** el título pesa más que las claves, y las claves más que la descripción. Una palabra que *empieza* por el término gana a una que solo lo *contiene*, y esta gana a un sinónimo o a un error de tecleo.
- **En Inicio:**
  - resultados agrupados en «Herramientas», «Proyectos» y «Archivos» (hasta 20 archivos);
  - una región `aria-live` anuncia cuántos hay;
  - un archivo abre su proyecto con `?archivo=<id>`: la fila queda marcada (`aria-current`), centrada y con el foco.

## Medido (30-dic-2026, Chromium 159, Firefox 155 y WebKit 26.6, pantalla de 390×844)
- **Node:** 75 pruebas, 0 fallos. Antes eran 50; las 25 nuevas son: eventos 7, diagnóstico 7, buscador 8, versión del shell 1 y la política `tests/policy/imports.test.mjs` 2.
- **Navegador:** `tests/ui/bloque5.e2e.cjs` pasa en los 3 motores, con 0 errores de consola y 0 peticiones a otros orígenes.
  - Buscador: 6 consultas; los resultados son idénticos en los 3 motores.
  - Archivo resaltado y con el foco.
  - Diagnóstico apagado: 0 registros. Encendido: se anota y el ajuste persiste.
  - El reporte no contiene ni el nombre del archivo ni el del proyecto.
  - Rotación a 500.
  - Payload inválido no publicado.
- **Regresión en los 3 motores**, todo en verde:
  - `shell.e2e`: instalación, caché, uso sin conexión y actualización de v5 a v6;
  - `ajustes.e2e`;
  - `proyectos.e2e`;
  - `compresor.e2e`: 48 de 48 casos, entre ellos el PDF de 80 MB → 4,4 MB y la cancelación con 0 workers vivos;
  - auditoría de contraste y áreas táctiles, con 4 pantallas nuevas (resultados del buscador, archivo resaltado y diagnóstico vacío y con datos): 874 textos, el peor a 4,62:1, 0 por debajo de 4,5:1 y 0 áreas táctiles menores de 44 px.
- Las únicas peticiones a otro host fueron de Firefox a `aus5.mozilla.org`, su búsqueda de actualizaciones del navegador, fuera de la página. La app hizo 0.
- **«Copiar reporte»:** funciona en Firefox y WebKit. En Chromium sin interfaz, el navegador niega el portapapeles y aparece el cuadro para copiar a mano, que es la alternativa prevista.
- **Pantalla de 320 px** (Chromium y WebKit): 0 px de desborde horizontal; los valores de la pantalla Diagnóstico no se parten.
- **Error encontrado solo en el navegador:** `codigoDeError` se importaba desde `diag.js`, que no lo exportaba, y la app no arrancaba. Node no lo veía porque no carga las vistas. Ahora lo detecta `tests/policy/imports.test.mjs`: falla con el código anterior y pasa con el arreglo.
- **Error de ajustes que ya existía** (base: PR #13): dos cambios seguidos, como el margen y enseguida la zona horaria, partían del mismo estado, y el segundo borraba el primero.
  - Se veía en `ajustes.e2e.cjs` en Chromium 1 de cada 3 veces.
  - Con dos guardados lanzados a la vez, la base pierde el margen en **los 3 motores**.
  - Ahora `guardarAjustes()` guarda en fila. La prueba `dosSeguidos` falla sobre la base («3.5») y pasa en los 3 motores («4 America/Bogota»). El flujo original pasó 6 de 6 veces en Chromium.
- **Avisos de CSP en WebKit:** se deben a la hoja que inyecta `page.screenshot()` de Playwright, no a la app. Con 7 capturas hubo 7 avisos; con `SIN_FOTOS=1`, 0.

## Límites
- La tolerancia a errores de tecleo es de **una** letra. Los sinónimos son una lista fija en español; ampliarla es editar `SINONIMOS`.
- El buscador recorre todo el índice en cada tecla. Con cientos de proyectos y archivos se mide; hoy no se usa ningún índice invertido.
- Los eventos no se guardan: quien no está suscrito cuando ocurren, no se entera (CONTEXT §8.7).
- El diagnóstico solo funciona si el navegador deja guardar (en una ventana privada de WebKit, no).

## Lo que sigue pendiente de la Fase 1 de INSTRUCTIONS
Estos puntos quedan **fuera de este bloque**; se proponen como bloque 6 antes del MVP:
- `files.js`: File System Access API, «compartir» y arrastrar.
- `backup.js`: exportar e importar **todo** a la vez.
- Cursos y cifrado opcional del perfil.
- Plantillas de proyecto y papelera local.
- Uso de almacenamiento y estado de la red en Ajustes.
- Categorías en Inicio.
- Pipeline de despliegue documentado.
- Un segundo módulo «de ejemplo» que **lea** lo que guardó otro.
