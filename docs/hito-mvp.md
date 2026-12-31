# Hito MVP: estado (31-dic-2026)

Lista de INSTRUCTIONS «HITO MVP», punto por punto. **No se pasa a la Fase 4 hasta cumplirla entera.** Varios puntos solo
los puede cerrar el dueño: aquí se dice cuáles y qué hace falta.

| # | Punto | Estado | Qué falta |
|---|---|---|---|
| 1 | Los 7 componentes (Perfil, Proyectos, Compresor, Caja PDF, Portadas, Fuentes/Bibliografía, Contador) cumplen su criterio de aceptación | **Hecho por mi parte**: cada uno tiene pruebas Node, e2e en Chromium, Firefox y WebKit, y su `docs/<módulo>.md` con lo medido | Lo que solo se ve en un equipo real (abajo) |
| 2 | El flujo de referencia (CONTEXT §3.3) de punta a punta **por el dueño**, en su celular y en su computador, con exportar el proyecto a ZIP e importarlo en otro navegador | **Pendiente del dueño** | Hacerlo en el iPhone 14 Pro Max (iOS 26) y en el computador |
| 3 | Cada módulo guarda en proyecto, lee del proyecto lo que le toca y publica sus eventos; todos funcionan sin proyecto | **Hecho**: las herramientas PDF y el Contador toman archivos de un proyecto; todas guardan su resultado con «Guardar en un proyecto» (evento `documento:generado`); las fuentes se agrupan por proyecto | — |
| 4 | Probado con **PDFs reales** del dueño | **Parcial**: el Compresor se probó con los PDF que pasó el dueño (alias real-01…, nunca en el repo) | Más PDF pesados de sus tareas, sobre todo escaneos |
| 5 | Instalación PWA, uso sin conexión de los módulos descargados y **auditoría de red limpia** | **Hecho en navegadores de escritorio**: cada e2e comprueba «sin conexión tras descargar» y que no haya peticiones ajenas. La CSP solo permite este sitio y los 3 hosts de ADR-007 | Instalar en el iPhone y usarlo en modo avión |
| 6 | README, página de privacidad, enlace al código fuente (AGPL) y créditos | **Hecho** (bloque 17): `#/privacidad`, `#/creditos` (generados desde `js/vendor/VERSIONS.md`), aviso fijo en Inicio y enlaces al código en Inicio, Ajustes y Créditos | El dueño confirmó la licencia «después»: hasta entonces se mantiene AGPL-3.0, que es la del repositorio y la que exige Ghostscript |
| 7 | Informe breve al dueño | **Este documento** | — |

**Al revisar el flujo de referencia** (paso 4: unir portada + documento + bibliografía) faltaba la bibliografía en PDF.
El bloque 18 la añade («PDF» en Citas → «Guardar en un proyecto» → «Usar PDF de un proyecto» en Unir; lo recorre
`tests/ui/bloque18.e2e.cjs`). El mismo bloque convierte Ajustes en un panel de secciones, como pidió el dueño tras
probar la app.

## Qué funcionó
- **Todo en el teléfono:** no hay servidor. Compresión con Ghostscript WASM, PDF con pdf-lib y pdf.js, citas con
  citeproc. Todo en workers con red bloqueada (`core/lockdown.js`).
- **Pruebas en 3 motores desde el principio.** Encontraron fallos que un solo navegador no muestra: carreras en Ajustes,
  workers que nacen de `blob:` en WebKit y el service worker saltado en Firefox con Playwright.
- **Descarga por módulo:** el arranque solo baja el shell. Cada herramienta pesada se baja al usarla o con «Usar sin
  conexión».

## Qué no funcionó o queda flojo
- **Fórmulas publicadas con erratas** (INFLESZ, Fernández-Huerta): hubo que ir a la fuente original
  (`docs/contador.md`).
- **El `.docx` se escribe a mano**, no con la librería `docx` que pedía INSTRUCTIONS (desvío documentado en
  `docs/portadas.md`). Abre en LibreOffice y en python-docx; **falta verlo en Word de verdad**.
- **Google Books sin clave** responde 429 a menudo. Solo es respaldo de Open Library.
- **Una prueba intermitente**: el Contador en WebKit agotó el tiempo una vez en la regresión y pasó al repetirla. Se
  vigila.

## Para la Fase 4
- Medir memoria **en el iPhone** antes del Escáner (OpenCV.js). El tope por dispositivo de S1 es la base.
- Mantener la regla: toda petición externa nueva pasa por el net-guard, la CSP, el interruptor de Ajustes › Red y la
  prueba de política.
