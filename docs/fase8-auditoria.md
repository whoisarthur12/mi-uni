# Auditoría del modelo de proyectos y eventos (Fase 8)

INSTRUCTIONS, Fase 8: comprobar que ningún módulo se salta el contrato (CONTEXT §8.6–8.7) y que exportar e importar
proyectos sigue siendo fiable con el catálogo completo. Revisado el 31-dic-2026 con SHELL 31 y 23 herramientas.

| Punto | Cómo se comprobó | Resultado |
|---|---|---|
| **Almacenes ajenos** | `tests/policy/almacenes-ajenos.test.mjs`: cada clave de `ajustes` es del módulo que la escribe; ninguna lleva el nombre de otro módulo | **1 violación:** Plantillas leía `ajustes/horarios`. Corregida con el contrato `horario-fijado`. La prueba falla con el código anterior |
| **Imports entre módulos** | La misma prueba: ningún módulo importa archivos de otro. `js/modules/estampar/` es la UI común de Numerar y Marca de agua: no es una herramienta, no tiene almacén y se permite | **0** |
| **Eventos con contenido** | `fase8.e2e.cjs`, paso 1: escucha los 10 eventos del catálogo mientras se guardan 26 recursos con nombres «delatores» | 26 eventos (1 `proyecto:creado`, 23 `documento:generado`, 1 `documento:importado`, 1 `referencia:añadida`). **0** con texto, **0** con campos fuera del catálogo, **0** rechazados |
| **Automatismos silenciosos** | Búsqueda de `suscribir(` en `js/` | **Nadie se suscribe:** ningún módulo reacciona solo a lo que hace otro |
| **Exportar e importar** | Paso 2: proyecto con un recurso de cada herramienta, uno de 8,3 MB (dos trozos), una nota y una referencia. Exportar, borrar e importar | 26 de 26 iguales en nombre, tipo, origen, MIME, tamaño y **SHA-256**. El mismo ZIP importado otra vez entra como «(copia)» con ids nuevos |
| **Copia completa** | Paso 3: el horario fijado viaja en la copia y vuelve para Plantillas | Bien |

Todo en Chromium, Firefox y WebKit: **0 fallos**.

## Hallazgo de WebKit
- **Qué pasa:** el Blob que devuelve `exportarProyecto()` sigue apuntando a los trozos guardados en IndexedDB. Si se
  borra el proyecto **antes de leer el ZIP**, WebKit ya no puede leerlo («The object can not be found here»).
- **Por qué no afecta hoy:** en la app no ocurre, porque la descarga lee el ZIP enseguida y no existe ningún flujo de
  «exportar y borrar».
- **Si algún día se añade** «borrar tras respaldar», hay que materializar el ZIP antes (`arrayBuffer()`), como hace la
  prueba.

## Contrato nuevo: `horario-fijado`
- **Dónde:** `js/core/horario-fijado.js`, guardado en la clave `ajustes/horario-fijado`, formato
  `{ v: 1, bloques: [...], modificado }`.
- **Qué lleva cada bloque:** solo `dia`, `ini`, `fin`, `materia`, `codigo`, `color`, `seccion`, `profesor` y `aula`. El
  resto se descarta al escribir y al leer.
- **Quién lo escribe:** solo Horarios, cada vez que guarda. También al abrirse, para los horarios que se fijaron antes de
  SHELL 31.
- **Quién lo lee:** Plantillas (horario en blanco).
- **Copia completa:** viaja en `respaldo.json` como `horarioFijado`.
