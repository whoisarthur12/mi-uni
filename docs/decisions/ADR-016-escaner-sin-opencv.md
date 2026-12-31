# ADR-016: Escáner sin OpenCV.js (detección y perspectiva en JS propio)

- **Estado:** **propuesta, pendiente del dueño** (31-dic-2026). Se aparta de CONTEXT §5 y §9.2, que nombran
  «OpenCV.js (o una librería construida sobre él)».
- **Contexto:** el spike S2 ([`spikes/s2-escaner/`](../../spikes/s2-escaner/README.md)) midió las dos vías con 16 fotos
  sintéticas de 12 MP y la CSP de la app.

## Hallazgo
OpenCV.js (`@techstark/opencv-js` 5.0.0, 13,3 MB) **no arranca con nuestra CSP** en Chromium, Firefox ni WebKit:
- su capa embind usa `new Function`;
- `script-src 'self' 'wasm-unsafe-eval'` lo bloquea;
- haría falta `'unsafe-eval'`.

| Opción | Peso | CSP | Esfuerzo | Riesgo |
|---|---|---|---|---|
| **A. JS propio (recomendada)** | unos 10 KB | sin cambios | ya medido: 12/12 hojas enteras a ≤ 1,04 %, 100–300 ms por foto | algoritmos propios que mantener; sin contornos «de libro» (curvatura) |
| B. OpenCV.js a medida (emsdk, `-sDYNAMIC_EXECUTION=0`, solo `imgproc`) | 3–5 MB estimados | sin cambios | compilar y vendorizar un WASM propio; nuevo paso fuera del «sin build» | build reproducible que mantener, licencia Apache-2.0 que registrar |
| C. OpenCV.js tal cual + `'unsafe-eval'` | 13,3 MB | **se debilita en toda la app** | bajo | **rechazada**: abre la puerta a ejecutar texto como código (CONTEXT §8) |

## Decisión propuesta
- **Opción A.** El motor del escáner (`js/engines/escaner/`) nace del spike:
  - detección por umbral de Otsu, relleno del fondo desde el borde, envolvente y cuadrilátero máximo;
  - homografía con muestreo bilineal;
  - blanco y negro adaptativo con imagen integral.
- Todo corre en un worker creado por `core/workers.js`, con una página a la vez y la foto reducida al cargar (lado
  ≤ 3500 px).
- **El ajuste manual de las 4 esquinas es obligatorio** (CONTEXT §9.2). Si la confianza de la detección baja de 0,6,
  la pantalla pide revisarlas.
- Si las fotos reales del dueño muestran una tasa de aciertos baja, se reabre con la opción B.

## Consecuencias
- Ninguna dependencia nueva y nada que vendorizar. La descarga sin conexión del módulo pesa decenas de KB, no 13 MB.
- CONTEXT §5 y §9.2 se actualizan para decir «detección propia en JS (ADR-016)» **cuando el dueño apruebe**.
- Pendiente de dispositivo: la memoria en el iPhone y 10 fotos reales.
