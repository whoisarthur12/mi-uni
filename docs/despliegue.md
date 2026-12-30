# Despliegue en GitHub Pages

> **Estado: documentado, no configurado.** Pages no está activado y el repositorio conserva su nombre. Activarlo
> o renombrar el repositorio es decisión del dueño (INSTRUCTIONS §0 y §9). Este documento explica cómo hacerlo y
> qué comprobar, para que sea un paso de 5 minutos cuando se decida.

## 1. Qué se publica

El sitio es la **raíz de la rama `main`, tal cual**: no hay paso de compilación, ni `package.json`, ni Actions.

| Hecho | Cómo está resuelto | Verificado con |
|---|---|---|
| Pages sirve bajo `/<repo>/` | Todas las rutas son relativas (`./js/…`); `manifest.webmanifest` usa `start_url: "./"` y `scope: "./"` | `tests/policy/` y las pruebas del navegador (servidor en `/mi-uni/`) |
| Recargar una ruta no da 404 | Router por hash (`#/proyectos/…`) | `tests/ui/shell.e2e.cjs` |
| Jekyll ignora carpetas que empiezan por `_` | Hay un `.nojekyll` en la raíz | — |
| Límite de 100 MB por archivo | El archivo mayor es `js/vendor/ghostpdl-wasm-1.1.0/gs.wasm`: **15,5 MB**. Todo el sitio ocupa unos 22 MB | `find . -size +50M` → nada |
| Sin cabeceras propias (sin COOP/COEP) | Nada necesita `SharedArrayBuffer` (S1, ADR-002); la CSP va en `<meta>` | `tests/ui/app.auditoria.cjs` (0 avisos de CSP) |
| Las cachés no se quedan viejas | `SHELL_VERSION` en `sw-config.js` y `js/core/version.js` (una prueba exige que coincidan) | `tests/core/sw-config.test.cjs` |

Lo que **no** se debe publicar ya está fuera del repositorio: `tests/real/` (PDFs del usuario) está en `.gitignore`.
Las carpetas `spikes/`, `pruebas/` y `tests/` sí se publican: no tienen datos personales, son pocas KB fuera de los
vendor y sirven de referencia reproducible. Si se prefiere no publicarlas, la opción es una rama `gh-pages` o una
Action que copie solo lo necesario (habría que decidirlo; hoy no hace falta).

## 2. Antes de cada publicación

1. **Subir la versión del shell** si cambió cualquier archivo de `SHELL_FILES` (`sw-config.js`): un número más en
   `sw-config.js` **y** en `js/core/version.js`. Los módulos pesados tienen su propia versión en su `manifest.json`.
2. Pruebas de Node, sin red:

   ```bash
   for t in tests/core/*.test.* tests/policy/*.test.mjs tests/compresor/*.test.mjs; do node --test "$t"; done
   ```
3. Pruebas en navegador (Chromium, Firefox y WebKit). El servidor imita Pages (sirve bajo `/mi-uni/`):

   ```bash
   node spikes/s10-plataforma/runner/pages-server.cjs
   ```

   ```bash
   for t in shell ajustes proyectos bloque5 bloque6; do node tests/ui/$t.e2e.cjs; done
   ```

   ```bash
   node tests/ui/app.auditoria.cjs
   ```

   `compresor.e2e.cjs` y `bloque6.e2e.cjs` usan PDFs sintéticos: `FX_S12=<carpeta>` con los de
   `spikes/s12-pdf/gen_fixtures.py` (y `FX_S1` para `spikes/s1-ghostscript/gen_fixtures.py`).
4. Fusionar a `main` solo con todo en verde (regla del proyecto: nada roto en `main`).

## 3. Activar Pages (cuando el dueño lo decida)

1. El repositorio debe ser **público** (Pages gratis lo exige).
2. GitHub → *Settings* → *Pages* → *Build and deployment* → *Source: Deploy from a branch* → rama `main`,
   carpeta `/ (root)` → *Save*.
3. La URL será `https://<usuario>.github.io/<repo>/`. Con el nombre actual: `https://whoisarthur12.github.io/mi-uni/`.
   Si se renombra el repositorio, la URL cambia y **los datos guardados en la URL anterior no se mudan** (IndexedDB es
   por origen y ruta del service worker): conviene decidir el nombre antes de que haya usuarios.
4. Pages tarda 1–10 minutos en publicar cada push a `main`.

## 4. Comprobación en la URL real

En la URL de Pages, no solo en local (INSTRUCTIONS §9.3):

- [ ] Abre en Chrome Android, Safari iPhone y un navegador de escritorio, sin errores en la consola.
- [ ] Recargar en `#/proyectos` y en `#/ajustes` funciona (no hay 404).
- [ ] *Ajustes → Red* dice «Solo a whoisarthur12.github.io».
- [ ] El service worker se registra con *scope* `/mi-uni/` (DevTools → Application).
- [ ] Modo avión: la app abre; *Comprimir PDF* funciona después de «Usar sin conexión».
- [ ] Publicar una versión nueva (con `SHELL_VERSION` + 1): aparece «Hay una versión nueva» y al aceptar se actualiza
      sin perder proyectos.
- [ ] Instalar en la pantalla de inicio (iPhone: Compartir → Añadir a pantalla de inicio) abre a pantalla completa.

## 5. Volver atrás

Pages publica lo que haya en `main`: para deshacer, `git revert` del commit malo y push. El service worker de los
usuarios toma la versión corregida en la siguiente visita **solo si `SHELL_VERSION` sube** también en el revert
(nunca bajar el número: una versión menor no se considera nueva).

## 6. Límites suaves de Pages

Repositorio publicado recomendado < 1 GB; ancho de banda ~100 GB/mes. Hoy: 22 MB de sitio. La primera visita baja
el shell (50 archivos, 279 KB); el WASM de 15,5 MB solo se baja al usar el Compresor, no al abrir la app. Con
~100 GB/mes caben unas 6.000 descargas completas del Compresor al mes antes de acercarse al límite.
