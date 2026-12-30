# Dividir PDF (Caja PDF, bloque 8)

Segunda herramienta de la Caja PDF (INSTRUCTIONS 2.3, CONTEXT §9.3).
- **Código:** `js/modules/dividir/` (interfaz en `index.js`, lógica pura en `modelo.js`).
- **Motor:** el worker editor de [Unir y ordenar](unir.md), con dos operaciones nuevas: `partes` y `porTamano`.

## Qué hace
Se elige un PDF (del teléfono, de un proyecto o soltándolo) y una de tres formas de dividirlo:
- **Por rangos:** «1-3, 5, 8-10». Admite comas, punto y coma o espacios entre partes, guiones o rayas, «8-» (hasta el
  final) y «-3» (desde el principio). Los errores se explican en el momento: «La página 12 no existe: el PDF tiene
  10», «En «5-2» el rango va al revés: escribe «2-5»». Las páginas pueden repetirse entre partes.
- **Cada N páginas:** de 5 en 5, etc.
- **Por tamaño máximo** (4,8 MB por defecto, la misma meta que el Compresor): salen las partes que hagan falta para
  que ninguna pase de ese tamaño. Una página que por sí sola pasa del máximo no se puede partir: sale sola, marcada,
  con la sugerencia de comprimirla.

Antes de dividir se ve la lista de partes que saldrán. El resultado ofrece:
- descargar cada parte;
- descargar todas en un ZIP;
- compartir;
- guardar en un proyecto (`documento:generado` con `origen: 'dividir'`).

Las partes se llaman «Tesis (parte 1 de 3, págs. 1-3).pdf». Máximo 200 partes.

## Cómo
- **Una parte = un PDF nuevo** armado con `copyPages`. Cada parte pasa la **guarda de salida** (ADR-010): que abra, que
  tenga sus páginas y que ninguna salga vacía si su origen tenía contenido.
- **Por tamaño:**
  1. Agrupa las páginas por su peso estimado (`pesos.js`, el mismo que usa el Compresor).
  2. **Mide cada parte de verdad.** Si se pasa, la parte por la mitad y la vuelve a medir.
  3. Intenta juntar partes vecinas si la suma medida cabe, y vuelve a medir la unión.

  Como mucho hace 4 × páginas construcciones. Medido: con 6 páginas de 4,6 MB y un máximo de 10 MB, la primera versión
  (margen del 90 % y sin juntar) daba 6 partes; con este sistema salen 3, de 9,3 MB.
- **Permisos y contraseñas:** se piden igual que en Unir, con `engines/pdf/abrir-ui.js`, que ahora comparten los dos
  módulos. Las restricciones del original no pasan a las partes, y se avisa.
- **Memoria:** `MODELOS.cajaPdf` (8 × la entrada, provisional). Cancelar termina el worker.
- **Sin conexión:** como Unir, descarga solo los motores PDF (unos 2,3 MB). `SHELL_VERSION` 8.

## Pruebas
- **`node --test tests/core/dividir.test.mjs`:** rangos, cada N, nombres y MB.
- **`LANG=C.UTF-8 FX_S12=… node tests/ui/bloque8.e2e.cjs`** en Chromium, Firefox y WebKit. Lee cada parte con pypdf,
  también dentro del ZIP:
  - rangos con errores;
  - ZIP con 3 partes y el texto correcto en cada página;
  - cada 4 páginas;
  - guardar en un proyecto;
  - por tamaño: 28 MB en partes de 10 MB (todas caben y suman las mismas páginas);
  - páginas más pesadas que el máximo.

## Hallazgo
En WebKit, un `<fieldset>` con `display: grid` no hacía crecer una opción cuyo texto ocupaba dos líneas, y el texto
se montaba sobre lo siguiente. Arreglado para toda la app: `.opciones` ya no usa grid, y el grupo de Dividir es un
`div role="radiogroup"` con un título enlazado.
