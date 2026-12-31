# Gráficos desde datos pegados (Fase 6, bloque 24)

INSTRUCTIONS 6.1 y CONTEXT §9.12. Motor propio en SVG (ADR-019). Sin dependencias.

## Qué hace
1. **Tus datos.**
   - Pegar desde Excel o Google Sheets (TSV), un CSV (con `,` `;` o `|`, comillas incluidas), JSON o columnas
     separadas por espacios. También se puede importar un archivo `.csv`, `.tsv`, `.txt` o `.json` (hasta 2 MB) o
     usar un ejemplo.
   - Resumen: «4 filas y 3 columnas, de Excel o Sheets; 2 de números».
   - **Separador decimal**: se detecta y se muestra para confirmarlo («Coma: 1.234,56» o «Punto: 1,234.56»). Si es
     ambiguo («1,500» puede ser mil quinientos o uno y medio), lo dice y pide revisar los números.
   - «La primera fila son los nombres de las columnas» se detecta y se puede corregir.
2. **El gráfico.**
   - 8 tipos: barras, barras apiladas, barras horizontales, líneas, áreas, circular, dispersión e histograma.
   - Columna de categorías (eje X) y series (columnas de números). Título y títulos de los ejes.
   - **Estilo y tamaño:**
     - leyenda, cuadrícula y valores sobre los datos;
     - letra pequeña, mediana o grande: 15, 20 o 26 px sobre 960, unos 7, 9,5 o 12 pt a 16 cm de ancho;
     - colores aptos para daltonismo: Okabe-Ito, Paul Tol o una sobria sin rojo-verde;
     - proporción 16:9, 4:3 o cuadrada;
     - fondo transparente.
3. **Vista previa** con el mismo SVG que se exporta. Las advertencias aparecen debajo: muestreo, números negativos
   en el circular, una sola serie en el histograma. Para lectores de pantalla, la imagen lleva una descripción y
   «Ver los datos como tabla».
4. **Exportar:**
   - **PNG** a 2× (1920 × 1080) o 3× (2880 × 1620);
   - **SVG** vectorial;
   - **Copiar imagen** al portapapeles, para pegarla en Word o Docs. En Safari, la imagen se entrega como promesa
     dentro del toque, como exige.
   - **Guardar en un proyecto**: el recurso queda como tipo `grafico` y publica `grafico:generado`.
- Datos y opciones se recuerdan en este navegador (si los datos pegados no pasan de 300 KB).
- Funciona sin conexión: no necesita descargar nada pesado.

## Medido (31-dic-2026)
- SVG de un gráfico típico: de 2 a 6 KB. PNG a 2×: unos 70 KB.
- 5.000 puntos en líneas: se dibuja 1 de cada 3 y se avisa.

## Pruebas
- `tests/core/graficos.test.mjs` (8):
  - separadores y comillas;
  - **aceptación**: Excel en español con coma decimal;
  - inglés y casos ambiguos;
  - JSON y tablas sin encabezado;
  - marcas, formato e histograma;
  - SVG válido y escapado para los 8 tipos;
  - formato según el separador, avisos y errores;
  - paletas.
- `tests/ui/bloque24.e2e.cjs` (3 motores):
  - pegar de Excel y ver números correctos;
  - cambiar el separador;
  - los 8 tipos;
  - PNG a 2× y 3× y SVG, que se recuerdan al recargar;
  - CSV en inglés importado, JSON pegado y guardar en un proyecto;
  - uso sin conexión.
- Auditoría: `graficos-datos` y `graficos-exportar`, claro y oscuro.
