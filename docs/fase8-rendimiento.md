# Rendimiento y memoria contra los presupuestos de §2 (Fase 8)

Medido el 31-dic-2026 en Chromium (Playwright), con viewport de 390 × 844 y SHELL 32.

**Condiciones de «4G medio»:**
- 1,6 Mbps de bajada y 150 ms de latencia;
- CPU a ×4 más lenta, que se acerca a un teléfono de gama media.

**Falta el dispositivo del dueño** (iPhone 14 Pro Max, §8). Allí las cifras serán mejores en CPU; en memoria, iOS es
más estricto.

| Presupuesto (§2) | Antes | Después | Cómo |
|---|---|---|---|
| Carga inicial del shell ≤ ~150 KB gzip | 140 KB, 48 peticiones | **109 KB, 34 peticiones** | Las vistas de Proyectos, Ajustes, Proyecto, Diagnóstico, Papelera, Cursos, Privacidad y Créditos se cargan al abrirlas (`import()`); Inicio y el marco de módulo siguen en el arranque |
| Interactivo en ≤ 3 s en 4G medio | 2,93 s | **2,25 s** (3 de 3 medidas iguales) | Ídem |
| Cambio entre módulos livianos < 500 ms | — | **37–375 ms** (CPU ×4; la primera vez de Portadas es la más lenta) | Sin cambios |
| Sin bloqueos > 100 ms | — | Arranque: 1 tarea de 61 ms. Ajustes y Proyectos la primera vez: 0. Office (Word): ≤ 77–111 ms, **solo en la primera conversión** (preparar Typst y las fuentes, con el progreso visible); la segunda, 0 | Aceptado: es la carga única del motor |
| Memoria ≤ ~1/3 de la RAM y avisar antes de que se cierre la pestaña | El modelo `office` estimaba un pico de 210 MB | **Medido: +202–230 MB** de pico sobre la pantalla abierta (docs de 9–39 KB) | Modelo recalibrado (`initMB` 200 → 345 MB con el margen de 1,5); en un iPhone de 3 GB, aviso desde 18 MB y bloqueo desde 75 MB. Al salir de Office se suelta Typst compilado (~40 MB menos) |

**Guarda de regresión:** `tests/policy/presupuesto-shell.test.mjs` suma con gzip el grafo de imports estáticos desde
`js/app.js`, más el HTML, el CSS y la fuente. Da 109,5 KB en 34 archivos, igual que el navegador, y falla por encima
de 150 KB.

## Recordatorio de respaldo (ADR-006), revisado en todos los flujos
- **Qué cuenta como cambio.** El aviso depende de `modificado` frente a `ultimoRespaldo` del proyecto. Actualizan
  `modificado`:
  - guardar un recurso desde cualquier herramienta;
  - borrarlo, mandarlo a la papelera o restaurarlo;
  - cambiar el curso.
- **Corregido: renombrar no contaba como cambio.** Una copia anterior traería el nombre viejo.
- **Corregido: «Exportar todo» marcaba todos los proyectos como respaldados al preparar el ZIP**, aunque luego se
  cancelara el selector de guardado.
  - Ahora solo se marcan si la copia se guarda (`marcarCopia`).
  - La descarga de un solo proyecto sigue marcando al generarse: la descarga clásica no avisa si se completa.
- **Prueba:** `tests/ui/fase8.e2e.cjs`, paso 4, en los 3 navegadores.
  - Chromium cancela el selector y el proyecto queda sin marcar.
  - Firefox y WebKit no tienen selector: la descarga clásica cuenta.
- **Datos fuera de proyectos** (biblioteca de fuentes, firmas, horarios, ajustes): viajan en la copia completa, pero no
  tienen aviso propio. Queda como propuesta para el dueño; el ADR-006 habla de proyectos.

## Hallazgo: volver a una herramienta podía dejarla rota (Firmar), corregido
- **Síntoma:** abrir Firmar, salir y volver enseguida dejaba a veces el PDF sin abrir («Cancelado por el usuario»), y
  luego ningún botón respondía. Era la prueba bloque10 «intermitente»: con el código anterior se reprodujo en **7 de
  15** intentos.
- **Causa:**
  - La vista de módulo no terminaba hasta pintar la tarjeta «Usar sin conexión», que pregunta a la caché y, en la
    primera visita con el SW instalándose, tarda.
  - Mientras tanto la herramienta ya se usaba. Al volver a entrar, el turno viejo terminaba y llamaba a `desmontar()`.
  - Como los módulos son únicos (estado a nivel de módulo), ese `desmontar()` mataba el editor de **la instancia
    nueva**.
- **Arreglo:**
  - La tarjeta sin conexión se pinta aparte, sin retener la vista.
  - El shell no desmonta un turno viejo si uno más nuevo ya montó la misma herramienta.
- **Resultado:** 0 fallos en 25 intentos.
