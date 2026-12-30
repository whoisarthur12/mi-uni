# Unir y ordenar PDF (Caja PDF, bloque 7)

Primera herramienta de la Caja PDF (INSTRUCTIONS 2.3, CONTEXT §9.3).
- **Código:** `js/modules/unir/` (interfaz en `index.js`, operaciones puras en `modelo.js`).
- **Motor:** `js/engines/pdf/` (`editor.js` y `editor-worker.js`, más `abrirVista` en `motores.js`).

## Qué hace
- **Añadir** hasta 20 PDF desde el teléfono, desde un proyecto o soltándolos en la pantalla (escritorio). Con varios
  PDF, cada uno lleva una letra (A, B, C…) y cada página muestra su origen («B2»).
- **Elegir páginas** tocándolas. Con la selección hecha, se pueden:
  - mover antes o después;
  - girar 90°;
  - duplicar;
  - quitar;
  - crear un PDF solo con esas páginas (extraer).
  Cada cambio se puede **deshacer** (hasta 50 pasos).
- **Arrastrar** para cambiar páginas de sitio: con el ratón, al moverlo; con el dedo, tras mantener la página pulsada
  350 ms, para que desplazar la pantalla no mueva nada. Si la página arrastrada está seleccionada, se mueve toda la
  selección como bloque.
- **Crear PDF:** sale con Descargar, Guardar en… (donde el navegador lo permite), Compartir y Guardar en un
  proyecto (publica `documento:generado` con `origen: 'unir'`).

## Cómo
- **Worker editor** (`editor-worker.js`, creado por `core/workers.js`: `blob:` + `lockdown`, ADR-004):
  - abre cada PDF con `openForEdit` (ADR-010) y lo deja abierto durante la sesión;
  - arma el PDF nuevo con `copyPages` y aplica el giro;
  - lo guarda y pasa la **guarda de salida**: que abra, que tenga el número de páginas esperado y que ninguna página
    salga vacía si su origen tenía contenido.
  El hilo principal no hace trabajo pesado.
- **Permisos:**
  - un PDF con restricciones del propietario pide «¿Es tuyo o tienes permiso?»; sin un «Sí» no se añade;
  - una contraseña de apertura se pide; nunca se intenta saltar.
  Un PDF dañado no se añade («N de M páginas no se pueden leer»).
- **Miniaturas:** pdf.js abre cada PDF **una vez** (`abrirVista`). Las páginas se pintan solo al entrar en pantalla
  (IntersectionObserver), una a la vez, con lado mayor de 120 px CSS. Una página duplicada reutiliza su miniatura.
  **Se liberan al alejarse** (CONTEXT §9.3):
  - el canvas de la tarjeta vuelve a 1×1 px;
  - la caché guarda como mucho 48 páginas pintadas (LRU, unos 15 MB);
  - solo se pinta lo que sigue cerca de la pantalla, así que al desplazarse rápido no se encola lo que se pasó de
    largo.

  Medido en el bloque 8, recorriendo 100 páginas: antes quedaban 84–93 canvas con contenido; ahora, 16 como mucho, en
  los 3 motores (`bloque7.e2e`, paso 7).
- **Cancelar** termina el worker y libera toda su memoria. El siguiente «Crear PDF» lo recrea y vuelve a abrir los
  PDF desde sus bytes, sin volver a preguntar permiso ni contraseña.
- **Memoria** (ADR-003 + ADR-010): se suma lo que ya está abierto y se clasifica con `MODELOS.cajaPdf` (pico ≈ 8 ×
  entrada, provisional). Al pasar el límite se pide confirmación antes de añadir otro PDF.
- **Sin conexión:** «Descargar» baja solo los motores PDF, unos 2,3 MB (sin Ghostscript). El service worker
  encuentra un archivo de motor aunque esté en la caché de otro módulo.

## Pruebas (`tests/ui/bloque7.e2e.cjs`, Chromium, Firefox y WebKit)
- Los PDF de prueba se generan con pdf-lib y cada página lleva su etiqueta. El resultado se lee con **pypdf**
  (python3): orden, giro y texto de cada página tienen que coincidir con la pantalla.
- Se prueban:
  - contraseña (errónea y correcta);
  - restricciones («No» y «Sí»);
  - PDF dañado;
  - cancelar a mitad con 100 páginas (30 MB) y volver a crear;
  - guardar en un proyecto;
  - descargar para usar sin conexión;
  - unir sin red.
- Lógica pura: `tests/core/unir.test.mjs`.

## Medido (30-dic-2026, contenedor de pruebas)
- Unir 2 PDF, 7 páginas: 0,4–0,6 s, con la guarda incluida.
- 100 páginas y 30,7 MB: unos 2 s tras cancelar y volver a crear.
- **Pendiente:** medir en el iPhone del dueño. El modelo de memoria `cajaPdf` (8 × entrada) es provisional.

## Fuera de este bloque
- Dividir (rangos, cada N, por tamaño), numerar, marca de agua, firmar, formularios, imágenes ↔ PDF y metadatos:
  son las siguientes herramientas de la Caja PDF.
