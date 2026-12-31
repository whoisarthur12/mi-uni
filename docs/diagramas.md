# Diagramas desde texto (Fase 6, bloque 25)

INSTRUCTIONS 6.2 y CONTEXT §9.13. Motor propio (ADR-020). Sin dependencias nuevas: pdf-lib, que ya está vendorizado,
solo para el PDF.

## Qué hace
- **Tres modos.**
  - **Diagrama de flujo.** Con sintaxis de Mermaid (`A([Inicio]) --> B{¿Promedio ≥ 70?}`, `B -->|Sí| C[Aprobado]`) o
    con texto llano (`Inicio -> Leer los datos -> ¿Son válidos?`).
  - **Mapa mental.** Desde un esquema en Markdown: la primera línea o `#` es el centro; `##` y `- ` con sangría son las
    ramas.
  - **Línea de tiempo.** `fecha: hito`; la descripción va con sangría debajo o detrás de `|`.
- **Vista previa en vivo:** se actualiza 150 ms después de dejar de escribir. Debajo salen los errores con su número
  de línea y las cifras: nodos, tamaño y milisegundos.
- **Ejemplos** de cada modo, listos para usar. **Tema** claro u oscuro y **letra** de tres tamaños.
- **Exportar:**
  - **PNG** a 2×;
  - **SVG**, con el texto como texto;
  - **PDF vectorial**, «A la medida», en Carta o en A4;
  - **Copiar imagen**;
  - **Guardar en un proyecto**: tipo `diagrama`, publica `grafico:generado`.
- **Mis diagramas:** biblioteca local (hasta 100) para guardar con nombre, abrir y borrar.
- El texto de cada modo se recuerda solo.
- Funciona sin conexión.

## Medido (31-dic-2026)
- 30 nodos con un ciclo y una vuelta punteada: se maquetan en unos pocos ms en Node y el PDF pesa menos de 30 KB.
- Los ejemplos generan PDF de 2 a 6 KB.

## Pruebas
- `tests/core/diagramas.test.mjs` (7):
  - sintaxis de Mermaid y texto llano;
  - maqueta sin solapes y con ciclos;
  - **aceptación de 30 nodos** en SVG y PDF;
  - mapa;
  - línea de tiempo;
  - métricas de Helvetica;
  - todos los ejemplos y temas.
- `tests/ui/bloque25.e2e.cjs` (3 motores):
  - el ejemplo, el texto llano en vivo y los errores con número de línea;
  - **30 nodos** exportados a PNG, SVG y PDF (a la medida y en Carta);
  - mapa y línea de tiempo con tema oscuro y letra grande;
  - Mis diagramas;
  - guardar en un proyecto;
  - uso sin conexión.
- Auditoría: `diagramas-flujo` y `diagramas-mapa`, claro y oscuro.
