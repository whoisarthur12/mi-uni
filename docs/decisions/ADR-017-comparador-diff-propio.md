# ADR-017: Comparador con diff propio (Myers + alineación por párrafos), sin jsdiff

- **Estado:** **propuesta, pendiente del dueño**. Ya está construida así en el bloque 20. Si el dueño prefiere jsdiff,
  el cambio queda dentro de `js/engines/text/diff.js`: la pantalla, el worker y el informe no cambian.
- **Contexto:** CONTEXT §5 dice «Diferencias de texto: `jsdiff` (o equivalente)», y §9.9 dice: «Cómo. `jsdiff`. Para
  documentos grandes: alinear primero por párrafos y luego comparar por palabras dentro de cada par». La segunda parte,
  la que importa para 20.000 palabras, **jsdiff no la trae**: hay que escribirla igual.

## Opciones
| Opción | Peso | Qué hay que escribir igual | Riesgo |
|---|---|---|---|
| **A. Propio (elegida)** | 13 KB sin minificar, sin dependencias | — | un algoritmo propio que mantener; lo cubren 3.000 casos al azar contra fuerza bruta |
| B. jsdiff 10.0.1 (BSD-3-Clause, 822 KB desempaquetado en npm; el módulo de palabras son unos 30 KB) | ~30 KB vendorizado | la alineación por párrafos, el emparejamiento de párrafos parecidos y la normalización | otra dependencia que fijar en VERSIONS.md, registrar en LICENSES.md y vigilar |

## Decisión (propuesta)
A: `engines/text/diff.js`.
- **Myers** O((N+M)·D), con recorte de prefijo y sufijo comunes y un tope de ediciones.
- **Alineación previa por párrafos.** Myers sobre los párrafos; en cada racha de quitados y añadidos, los párrafos se
  **emparejan** por parecido (Dice sobre pares de palabras seguidas, y las sueltas si el párrafo es corto) con
  programación dinámica que maximiza el parecido total, en orden. Un párrafo sin pareja es «quitado» o «nuevo».
- **Dentro de cada pareja**, Myers por palabra o por oración.
- **Normalización:** mayúsculas, espacios repetidos, signos y saltos de línea (un salto simple es un espacio).

## Medido
| | Resultado |
|---|---|
| Node: 20.000 palabras (5 % de palabras cambiadas, 4 párrafos quitados, 2 nuevos) | 73 ms por palabra · 52 ms por oración · 31 ms por párrafo |
| Navegador (worker), lo mismo pegado | 244 ms Chromium · 305 ms Firefox · 1.084 ms WebKit |
| Emparejamiento | 160 de 160 párrafos editados emparejados; los 4 quitados y los 2 nuevos, aparte |
| Corrección | 3.000 pares al azar: la distancia que da Myers es igual a la de fuerza bruta (LCS) |

## Consecuencias
- Sin dependencia nueva: nada que añadir a LICENSES.md ni a VERSIONS.md.
- CONTEXT §5 y §9.9 se actualizan cuando el dueño acepte (hoy dicen «jsdiff o equivalente»: esto es el equivalente).
