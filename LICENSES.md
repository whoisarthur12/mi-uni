# Licencias de terceros

Resumen de licencias de todo lo redistribuido. El detalle (versión exacta, peso, motivo, alternativa) está en [`js/vendor/VERSIONS.md`](js/vendor/VERSIONS.md).
Proyecto: **AGPL-3.0-only** (obligado por Ghostscript; ver `CONTEXT.md` §6).

| Componente | Licencia | Compatible con AGPL-3.0 | Notas |
|---|---|---|---|
| Ghostscript 10.06.0 vía `@okathira/ghostpdl-wasm` 1.1.0 | AGPL-3.0-or-later | Sí (obliga a AGPL en todo el proyecto) | Ver sección «Código fuente correspondiente» abajo; Artifex ofrece licencia comercial |
| citeproc-js 2.4.63 | CPAL-1.0 **o** AGPL-3.0-or-later (a elección): **se usa AGPL-3.0-or-later** | Sí | Ver «Código fuente correspondiente» abajo |
| Estilos y locales CSL | CC BY-SA 3.0 | Sí (datos con licencia propia; atribución y misma licencia en derivados) | `apa-es.csl` derivado de `apa.csl`, también CC BY-SA 3.0; ver `js/vendor/csl/README.md` |
| `@cantoo/pdf-lib` 2.11.1 | MIT | Sí | Ver «Código fuente correspondiente» abajo |
| pdf.js (`pdfjs-dist` 6.5.438) | Apache-2.0; wasm OpenJPEG (BSD-2), JBIG2 de PDFium (BSD-3), qcms (MIT) | Sí (Apache-2.0 compatible con AGPL-3.0) | Ver «Código fuente correspondiente» abajo; licencias de los wasm en `js/vendor/pdfjs-6.5.438/wasm/` |
| nspell 2.1.5 + is-buffer 2.0.5 | MIT | Sí | Ver «Código fuente correspondiente» abajo |
| Diccionario es_DO de RLA-ES 2.9 | GPL-3.0+ **o** LGPL-3.0+ **o** MPL-1.1+ (a elección): **se usa GPL-3.0-or-later** | Sí (GPL-3.0 y AGPL-3.0 son combinables, §13 de ambas) | Ver «Código fuente correspondiente» abajo |
| MathJax 3.2.2 | Apache-2.0 | Sí (Apache-2.0 compatible con AGPL-3.0) | Ver «Código fuente correspondiente» abajo |
| Inter 4.001 (fuente) | SIL Open Font License 1.1 | Sí (la OFL permite incluirla en software de cualquier licencia; no se vende sola) | Ver «Código fuente correspondiente» abajo |

## Código fuente correspondiente (AGPL §6 y §13)

### Ghostscript WASM — `js/vendor/ghostpdl-wasm-1.1.0/`
Los binarios `gs.wasm` y `gs.js` se redistribuyen **sin modificar**. Su código fuente exacto es:

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| Ghostscript/GhostPDL **10.06.0** | https://github.com/ArtifexSoftware/ghostpdl/tree/ghostpdl-10.06.0 — tag `ghostpdl-10.06.0`, commit `2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63` | El submódulo `ghostpdl` del empaquetado apunta a ese commit (comprobado con `git ls-tree`) |
| Empaquetado Emscripten `@okathira/ghostpdl-wasm` **1.1.0** (scripts `compile.sh`, `optimize_with_binaryen.sh`, flags de compilación) | https://github.com/okathira/ghostpdl-wasm/tree/a62b7d686b21cf88f6425b3e989d1062b9af4256 | `gitHead` del paquete npm; procedencia SLSA en https://registry.npmjs.org/-/npm/v1/attestations/@okathira%2fghostpdl-wasm@1.1.0 |
| Toolchain | `emscripten/emsdk:4.0.13` (imagen Docker declarada en `package.json` del empaquetado) | — |

SHA-256 de los archivos vendorizados:
- `gs.wasm`: `e8aaf3af75da65fe0af8d49b30fa717e4ff13eedbbdc0cdd5700f54fb8f667e6`
- `gs.js`: `5e7e3b3dfc7afc5e60de8dd6dab66145c75afb74f7d671f711f390b3bb69c6d0`

### citeproc-js — `js/vendor/citeproc-2.4.63/`
`citeproc.mjs` es `citeproc_commonjs.js` (código fuente legible, no minificado) con **un único cambio**: la última línea `module.exports = CSL` pasa a `export default CSL;` (para usarlo como ES module sin build).

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| citeproc-js **2.4.63** | https://github.com/Juris-M/citeproc-js/tree/73bc1b44bc7d54d0bfec4e070fd27f5efe024ff9 (commit del 16-abr-2023 que fija `"version": "2.4.63"`; el proyecto no publica tags 2.x) | `citeproc_commonjs.js` en ese commit tiene el mismo SHA-256 que el del paquete npm (comprobado) |
| Paquete npm | https://registry.npmjs.org/citeproc/-/citeproc-2.4.63.tgz — integridad `sha512-68F95Bp4UbgZU/DBUGQn0qV3HDZLCdI9+Bb2ByrTaNJDL5VEm9LqaiNaxljsvoaExSLEXe1/r6n2Z06SCzW3/Q==` | `npm view citeproc@2.4.63 dist.integrity` |

SHA-256:
- `citeproc_commonjs.js` original (npm y commit `73bc1b44`): `55abba1a8b8b48c14323fd053f9646013b4b7a0c977938064ecf5195a502b9f1`
- `citeproc.mjs` (parcheado): `ec98e1e6f5e183e3cb3fb516ca106b8a2b5331c82b91481fd5c9d85b4e7d7674`
- `LICENSE`: `b96ca8e1716f93449b480083c7510c18d129fa9afa4644d62c6347c06177ce30`

### Estilos y locales CSL — `js/vendor/csl/`
Sin modificar, salvo `apa-es.csl` (derivado generado por `spikes/s5-citas/tools/make_apa_es.py`) y `apa6-es.csl` (derivado de `apa-6th-edition.csl`, generado por `tools/make_apa6_es.py`). Fuentes: https://github.com/citation-style-language/styles/tree/7fa488bd2f765eb161e93c7963838ee2c9c17fe5 y https://github.com/citation-style-language/locales/tree/21a175a1d84cc1792dd73f5a627de004fba5b207.

| Archivo | SHA-256 |
|---|---|
| apa.csl | `3917def5fc951b104d64216c3373096042368b9704ba269ca83c14ebaba889fc` |
| apa-es.csl (derivado) | `5a481a5165773b9810c3b56e04f317ad7f544e6c922bdc079061455d777318c9` |
| chicago-author-date.csl | `002fade78d7e4fe9d42936a16b43a8066b097013f6255df40b1bfba6631eff9b` |
| harvard-cite-them-right.csl | `0ca3d2c7c881cd98cdd81098b5349f5921edf430498aa9a5a41918621cf7cc45` |
| ieee.csl | `b4c7619fc16c45a31e4cc3271eab94ffe83192d3b4c7fc729470a3b459448de3` |
| modern-language-association.csl | `e1432698ef28938d044b06bd45ddcc57d6b974cec25f71007075646a11f99484` |
| nlm-citation-sequence.csl | `492f7935df42054b33d515f7275122f419780df990ea35925dcbbff0fecf1137` |
| locales-es-ES.xml | `ae4a12f612be754e54843ba88ae6641eb708647cea164b5b922bb6bf9b21c91f` |
| locales-es-MX.xml | `2287c429cb73361034d3d1dc03a6a5444c5e4cd322d08a3b1e06854aa4c35477` |
| locales-es-CL.xml | `3e25e64d5f872dc139182ca71c142d97c863c0c709d58b87c8467f86b6acfe30` |
| locales-en-US.xml | `ac864c7c21166b4390d82c31792cdc509400727fa0060b43d8aa17e07f9cb079` |

### @cantoo/pdf-lib — `js/vendor/cantoo-pdf-lib-2.11.1/` (ADR-010)
`pdf-lib.esm.min.js` es `dist/pdf-lib.esm.min.js` del paquete npm, **sin modificar**.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| Paquete npm **2.11.1** (15-sep-2026) | https://registry.npmjs.org/@cantoo/pdf-lib/-/pdf-lib-2.11.1.tgz — integridad `sha512-lYuRJFfXgoP8WVE8HYSeoLfDcnSXmjMLmdZS7YvmYHngbcZfiqDOruHrZBqjYizkrNa4ad1yW4WCrPYyb26T3Q==`. **El tarball incluye el código fuente TypeScript (`src/`, 316 archivos)**: es la fuente exacta de esta versión | `dist/pdf-lib.esm.min.js` del tarball tiene el mismo SHA-256 que el vendorizado (comprobado) |
| Repositorio | https://github.com/cantoo-scribe/pdf-lib | El `gitHead` declarado (`c8c88e84dcd5510ec35921123bb5140fe02a7115`) **no está publicado** (GitHub: «not our ref»); último tag público `v2.9.2`; `master` `e2c09ed` (18-nov-2026) declara 2.11.0. Riesgo anotado en ADR-010 |

SHA-256:
- `pdf-lib.esm.min.js`: `ac197f002ca7b6f7789334be108ee13a97928b561eafa774d303d43bb7dd7fd1`
- `LICENSE.md`: `f2c9fc00fdb66eb99ac156ba52d734af66d8d309f65753ae809ad34ee2883bcb`

### pdf.js — `js/vendor/pdfjs-6.5.438/` (ADR-010)
Archivos de `pdfjs-dist` 6.5.438 **sin modificar** (`build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, `wasm/`, `LICENSE`).

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| pdf.js **6.5.438** | https://github.com/mozilla/pdf.js/tree/v6.5.438 — tag `v6.5.438`, commit `0a4153349dc473ba950fc17941c5ca7eda43c1de` | El tag apunta al `gitHead` del paquete npm (comprobado con `git ls-remote`) |
| Paquete npm | https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz — integridad `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==` | `npm view pdfjs-dist@6.5.438 dist.integrity` |
| wasm (OpenJPEG, JBIG2 de PDFium, qcms) | Compilados por Mozilla desde el mismo tag; licencias y avisos en `wasm/LICENSE_*` | — |

| Archivo | SHA-256 |
|---|---|
| pdf.min.mjs | `3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440` |
| pdf.worker.min.mjs | `1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa` |
| LICENSE | `0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594` |
| wasm/jbig2.wasm | `466f45c2a61a698152fb5400c27e56ff2ceb73dcb71fde3fc366a502308eaab0` |
| wasm/openjpeg.wasm | `7ea4b2b04613370ad4e9c1162da750cc88b4b176eac0d0c164b3caff23fc0a46` |
| wasm/qcms_bg.wasm | `663d86126d5f5fcb1c61490f94353e2a8375660b8c5498ab3ebab5a34b08800e` |
| wasm/LICENSE_JBIG2 | `9e66b7f1b934a28b37f3bc4dac97915de1674271e79a0a88182a18ed9731b4d1` |
| wasm/LICENSE_OPENJPEG | `a6af136f3e15038a666b61f376612a07d9a4e48cb7c01adbf3e33b3f14ab49b6` |
| wasm/LICENSE_PDFJS_JBIG2 | `aad3cce09842e00e9e11ad5e8fef8cc02fbc3a3768fe2f007443b9cee37aaee5` |
| wasm/LICENSE_PDFJS_OPENJPEG | `717fc62da03292dbb4dd0c8280bd4ce7bb8550dcf31d772bc93455fb50313425` |
| wasm/LICENSE_PDFJS_QCMS | `508a77d2e7b51d98adeed32648ad124b7b30241a8e70b2e72c99f92d8e5874d1` |
| wasm/LICENSE_QCMS | `36d847ae882f6574ebc72f56a4f354e4f104fde4a584373496482e97d52d31bc` |

### nspell — `js/vendor/nspell-2.1.5/` (ADR-018)
`nspell.mjs` = los 19 archivos de `lib/` de `nspell` 2.1.5 y el `index.js` de `is-buffer` 2.0.5, **sin modificar**, envueltos
en funciones con un `require` mínimo por `tools/empaquetar-nspell.mjs` (reproducible). Licencias en `LICENSE-nspell` y
`LICENSE-is-buffer`.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| nspell **2.1.5** | https://github.com/wooorm/nspell/tree/2.1.5 — tag `2.1.5`, commit `9f57ccdedb53f4e0b498db55474443dbbfc4bd8a`; npm `sha512-PSStyugKMiD9mHmqI/CR5xXrSIGejUXPlo88FBRq5Og1kO5QwQ5Ilu8D8O5I/SHpoS+mibpw6uKA8rd3vXd2Sg==` | El tag apunta al `gitHead` del paquete npm (comprobado con `git ls-remote`) |
| is-buffer **2.0.5** | https://registry.npmjs.org/is-buffer/-/is-buffer-2.0.5.tgz — `sha512-i2R6zNFDwgEHJyQUtJEk0XFi1i0dPFn/oqjK3/vPCcDeJvW5NQ83V8QbicfF1SupOaB0h8ntgBC2YiE7dfyctQ==` | `npm view is-buffer@2.0.5 dist.integrity` |

| Archivo | SHA-256 |
|---|---|
| nspell.mjs | `ee60b549e54ce1d5fce3ea770926c92cac6fd669d86d2785ee049f0f1472f16e` |
| LICENSE-nspell | `ca4662cb5d1b738fbe5350c0d5485ba11773b4b7208974082ae6e129a52d631d` |
| LICENSE-is-buffer | `c7cc929b57080f4b9d0c6cf57669f0463fc5b39906344dfc8d3bc43426b30eac` |

### Diccionario es_DO — `js/vendor/rla-es-2.9-es_DO/` (ADR-018)
`es_DO.aff`, `es_DO.dic` y `LICENSE.md` de LibreOffice/dictionaries, **sin modificar**. Es el diccionario de RLA-ES
(proyecto «Recursos lingüísticos abiertos del español») versión 2.9, variante República Dominicana. Se usa bajo
GPL-3.0-or-later; los diccionarios Hunspell son a la vez su forma fuente.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| es_DO 2.9 | https://github.com/LibreOffice/dictionaries/tree/79195b017e6d70151337856c59e7d13d311d6630/es (`description.xml` declara 2.9) | Archivos descargados de ese commit (`raw.githubusercontent.com`) |
| Proyecto de origen | https://github.com/sbosio/rla-es | — |

| Archivo | SHA-256 |
|---|---|
| es_DO.aff | `dc8213bb8fb08e51dd5869b348d873de23f89e3315656396ca3031fe1d7ffcea` |
| es_DO.dic | `194293e1785b2a0ce9b8166cdc4164afebc1ef57db92305786b32350fcb13832` |
| LICENSE.md | `2b70fd5cb8d3b34cc6ae322c969557a2270b99017594addb2531ef5ffd9e1b17` |

### Inter — `js/vendor/inter-4.001/` (ADR-013)
`inter-latin-wght-normal.woff2`: subconjunto latino (U+0000–00FF y signos comunes) de la fuente variable Inter, eje `wght` 100–900, versión **4.001** (`git-66647c0bb`), **sin modificar**, tal como lo publica Fontsource. `OFL.txt` es la licencia del paquete.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| Inter 4.001 | https://github.com/rsms/inter/tree/66647c0bbbe41a850d79d9c76fb13add3378940f (commit del que se compiló, 24-may-2024; antecesor del tag `v4.1`); copyright 2016 The Inter Project Authors | La tabla `name` de la fuente dice «Version 4.001;git-66647c0bb»; el commit existe y es antecesor de `v4.1` (comprobado con git) |
| Paquete npm | https://registry.npmjs.org/@fontsource-variable/inter/-/inter-5.3.0.tgz — integridad `sha512-OupL48va4JNofb97w6NYeF9S7W/kHNKM0Er8Dem5nqi4jeOLrVJDoE8tZEpnMJmtkvNbB1EIPPwHcdkF6b1oUA==` | `npm view @fontsource-variable/inter@5.3.0 dist.integrity` |

SHA-256:
- `inter-latin-wght-normal.woff2`: `3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62`
- `OFL.txt`: `3b0a5fca3d17942cde889069889dedbbbd075e9b599968c82a95f4d944e9b345`

La interfaz de la app enlazará a este archivo y al repositorio de Mi Uni (obligación de ofrecer el código a los usuarios que interactúan por red, AGPL §13).

### MathJax — `js/vendor/mathjax-3.2.2/` (ADR-021)
Seis componentes de `es5/` del paquete npm `mathjax` 3.2.2, **sin modificar** (solo renombrados al copiarlos). Licencia en
`LICENSE` (Apache-2.0). Se cargan como módulos en un worker sin red, con el adaptador liteDOM: ni `document` ni estilos en
línea.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| mathjax **3.2.2** | https://registry.npmjs.org/mathjax/-/mathjax-3.2.2.tgz — `sha512-Bt+SSVU8eBG27zChVewOicYs7Xsdt40qm4+UpHyX7k0/O9NliPc+x77k1/FEsPsjKPZGJvtRZM1vO+geW0OhGw==`; SHA-256 del .tgz `1b9c0a1c44df864e915690558e72adb9cc5203360daefd385084ced3b6c64c09`; código fuente: https://github.com/mathjax/MathJax-src/tree/3.2.2 (`gitHead` del paquete de componentes: `600692ad9d3552cc25f85510d5797bc942ecc9f7`, repo `mathjax/MathJax`) | `npm view mathjax@3.2.2 dist.integrity gitHead` |

| Archivo (origen en el paquete) | SHA-256 |
|---|---|
| startup.js (`es5/startup.js`) | `84f4ec49041b12a6dadc5d1689babc80f417435cfcbd890ec712e374152bbb88` |
| core.js (`es5/core.js`) | `44d9c29f77d89537e024d165e2c0d7e981a98d75ed53b6c236fac899ed631abb` |
| liteDOM.js (`es5/adaptors/liteDOM.js`) | `30e7d3f231e5c86b0c6ecdc283e5b6f2a46d6ddee140745a050bd5ccfe62b3ef` |
| tex-full.js (`es5/input/tex-full.js`) | `de76b151355304bde8217d8056264d9c2bec2f47acb7ffd4d142cbe14f5b0035` |
| svg.js (`es5/output/svg.js`) | `6fdee599b240851fd27b31017e1a18802d99743ac4fae8204998997176647609` |
| svg-fuente-tex.js (`es5/output/svg/fonts/tex.js`) | `6afb8e7f4f7f19255c4b111f4a00c06716b70ea9b977516127c054e7799d2da4` |
| LICENSE | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |

### Typst (typst.ts) — `js/vendor/typst.ts-0.7.0/` y `js/vendor/typst-ts-web-compiler-0.7.0/` (ADR-023)
Compilador de [Typst](https://typst.app) a WASM y su envoltorio de JS, **sin modificar**. Licencia Apache-2.0 (`LICENSE`;
el paquete del compilador no trae copia propia: es la del mismo repositorio). Corre en un worker sin red; la página compila
el WASM y le pasa las fuentes. No se usa el cargador de fuentes de `init.mjs` (tiene `new Function`, que la CSP bloquearía):
el worker añade los bytes con `add_raw_font`.

| Pieza | Fuente exacta | Verificación |
|---|---|---|
| typst.ts **0.7.0** | https://registry.npmjs.org/@myriaddreamin/typst.ts/-/typst.ts-0.7.0.tgz — `sha512-JtO5Td/1QesH1IBKAZtbayFNK8u2sl3iz18Y67uYqBEdcXiu3z+wpZcDDKlmVJvAcCgSjHTnuk6ZLfkYclrGGQ==`; SHA-256 del .tgz `64531402581285b5a16e578b1386884b40c54949a8e146377bc09a3652ce6bc6`; código: https://github.com/Myriad-Dreamin/typst.ts (`gitHead` `61cd6bdf5c08f508ce63406f58a92b0971ee84b8`) | `npm view @myriaddreamin/typst.ts@0.7.0 dist.integrity gitHead` |
| typst-ts-web-compiler **0.7.0** | https://registry.npmjs.org/@myriaddreamin/typst-ts-web-compiler/-/typst-ts-web-compiler-0.7.0.tgz — `sha512-nMwMcfOBy5pABPDuVM7/u8425SxhPUM+OJe6daqqgVOT3+neCTz4JKwx2L8XasfEHTNvd0cUI07LR9q5ADo7Gw==`; SHA-256 del .tgz `07aa4e9a92632eba4898df1e09c9b91456e3c0c6e0ac8d44375979f2375e4cca`; mismo `gitHead` | `npm view @myriaddreamin/typst-ts-web-compiler@0.7.0 dist.integrity gitHead` |

| Archivo (origen en el paquete) | SHA-256 |
|---|---|
| typst.ts-0.7.0/compiler.mjs (`dist/esm/compiler.mjs`) | `177542abd7f2e7bac627242151034a02a2b48663165a9a3af213af5e9ef0e8a8` |
| typst.ts-0.7.0/init.mjs (`dist/esm/init.mjs`) | `c5d8390f2cb1a91b29b6f2d539ea5b19ed67247aa41ba35b76d14bc5244926f3` |
| typst.ts-0.7.0/internal.types.mjs (`dist/esm/internal.types.mjs`) | `949173641e52b965e42e53f5f834f2ba23295aae6bfdda211728b2b6d501c68d` |
| typst.ts-0.7.0/options.init.mjs (`dist/esm/options.init.mjs`) | `980a5ddd6f022c379264d23140346b6248fec3bc7df4a17e6931598f97920ed2` |
| typst.ts-0.7.0/wasm.mjs (`dist/esm/wasm.mjs`) | `ea7b0961cd5c9b2d3ef3b9d92fb881f84db1b756f2664ab817bba1e51c311dcc` |
| typst.ts-0.7.0/LICENSE y typst-ts-web-compiler-0.7.0/LICENSE | `06292ffcdd7d313747999255a8411e14933df33e24427a46d169cc5ff845227c` |
| typst-ts-web-compiler-0.7.0/typst_ts_web_compiler.mjs (`pkg/typst_ts_web_compiler.mjs`) | `96735c6da3dd220255ba368e34c695227fc67e0b4104e7a8e039dd9bc2fc5312` |
| typst-ts-web-compiler-0.7.0/typst_ts_web_compiler_bg.wasm (`pkg/typst_ts_web_compiler_bg.wasm`) | `1fc968438a672366dfec39c96c842c26ed29caff4eb1bcaab19a6c60867de5fd` |

### Fuentes de Office — `js/vendor/fuentes-office-ubuntu24.04/` (ADR-023)
Archivos **sin modificar** (ni subconjuntos ni renombrados: la OFL lo exige para usar el nombre reservado), tomados de los
paquetes oficiales de Ubuntu 24.04 «noble» (`archive.ubuntu.com`). Cada paquete trae su `copyright` (copiado como
`COPYRIGHT-<paquete>.txt`) con el texto completo de la licencia. Las cinco primeras tienen las mismas medidas que Times New
Roman, Arial, Courier New, Calibri y Cambria; EB Garamond solo se parece a Garamond. Noto Color Emoji se descarga aparte,
solo cuando un documento tiene emojis.

| Paquete Debian/Ubuntu | Licencia | SHA-256 del .deb |
|---|---|---|
| `fonts-liberation` 1:2.1.5-3 (Liberation 2.1.5, https://github.com/liberationfonts/liberation-fonts) | OFL-1.1 | `065c2ab1abc9108b17d401016dc594b79750904390f095845c93bb06e1153acc` |
| `fonts-crosextra-carlito` 20230309-2 (https://github.com/googlefonts/carlito) | OFL-1.1 | `c238087a909a4f1d1c5c1a5e1ed42ab9cb522f09ea2715e8deab6ee2751b9a01` |
| `fonts-crosextra-caladea` 20200211-2 (https://github.com/huertatipografica/Caladea) | Apache-2.0 u OFL-1.1 | `1a85651d71331a0e07dafa5d54e9aa54b445c29ae0dacb8c7cd224b1b7baaf82` |
| `fonts-ebgaramond` 0.016+git20210310.42d4f9f2-1 (https://github.com/georgd/EB-Garamond) | OFL-1.1 | `b74198e51e69e2509b191e141d2b4632d4147b8b7cf19b96edbe26144ee87ee0` |
| `fonts-noto-color-emoji` 2.047-0ubuntu0.24.04.1 (https://github.com/googlefonts/noto-emoji) | OFL-1.1 (fuente), Apache-2.0 (imágenes) | `b102b62ce6a7313315223cff5e052bdf8fc0ad162c9e961ce0dc2202bc139ce2` |

| Archivo | SHA-256 |
|---|---|
| COPYRIGHT-crosextra-caladea.txt | `fdcbde3df55bf0305856d516a80d795463824abcfce755ba76fb41d91e359e2a` |
| COPYRIGHT-crosextra-carlito.txt | `207ec1cf5426235729d4a5b869377e41b6aacf17abd181480096a1a05ef80b65` |
| COPYRIGHT-ebgaramond.txt | `36deb8323ecc0e8fea2a181a9b7fce65f139ae557a44e9b4606d33417218ae06` |
| COPYRIGHT-liberation.txt | `f32df582a2aab128c07b2f7e36e7b928dc5f6bd82657b905c04f91459f9e5cf9` |
| COPYRIGHT-noto-color-emoji.txt | `3720722d2046accb40e1696f096b57c658b0b47d74031b3d114cf7545b840b3c` |
| Caladea-Bold.ttf | `ae3cb2dcbc925809dd29d2a44e9802211cab66be541bacbfc9c08c74b27c3742` |
| Caladea-BoldItalic.ttf | `ccabaa7b7e2fdf253d2b1a5fa699dd8a3df8d835a9eb285ad82631a677eb76c0` |
| Caladea-Italic.ttf | `4359a8e24f748b6447b1ff6d7a174febe70961d29f8bb8634b56dacd740a3deb` |
| Caladea-Regular.ttf | `f1e899278b7b4491aba5b6a8253c4b04c050cc59b21865be5c37559a775153cd` |
| Carlito-Bold.ttf | `bb5d20f79b82599ec72983597437373a80f2d2085fa91fc144fd74e876a594db` |
| Carlito-BoldItalic.ttf | `b32928186c119599e03ca6a1ffc680fdcb7fac95772f4b95d989cf6cd3861517` |
| Carlito-Italic.ttf | `0b019225e58d702bfedcbd35c21696769f8ee115cb6343f84c2f240312450d1c` |
| Carlito-Regular.ttf | `f6418f708baede9789daef5d458c0f53d2a888af9820e8062934e504fedc6595` |
| EBGaramond12-Bold.otf | `f58cd4bb02b0dfa215513b2d7033db0d86d5d25c214006dc282955795f45e00e` |
| EBGaramond12-Italic.otf | `86368d83c243438e640106bc33fd27942a5f70962a334546d1e3b4bb4a42de05` |
| EBGaramond12-Regular.otf | `222794214c518fc0c3913585eb1e662a69153ad460a9eb75dde87718fe992a42` |
| LiberationMono-Bold.ttf | `626655e94dd82f3f42549daf995c921b0915fa8ab1f4b839559e8892ea41d240` |
| LiberationMono-BoldItalic.ttf | `15eb161953e3ecc7fc05a3fec8a59e0f4e0a54a4e375736adf8e98d65981f813` |
| LiberationMono-Italic.ttf | `a71b2c25c89da05cf0e7c4dbba8d473fdead0b181ae56165217747d2c1f39215` |
| LiberationMono-Regular.ttf | `395fa5ab8d40c8eba390ced528744ea75a7f69aabf3e68b6f925ca0e39a27370` |
| LiberationSans-Bold.ttf | `3973aa5054fb467dd5627245d3dc82e37bf16fe075756156a570455871351582` |
| LiberationSans-BoldItalic.ttf | `c80fa7f2ffa0e01d4d8dcd6a6d1e43eda665222d1b4db597dde1174c456006cf` |
| LiberationSans-Italic.ttf | `830c5fa600505fb4c1a271b4271c53c44bae43f492b2a240d0e98a3a7a380121` |
| LiberationSans-Regular.ttf | `4659bc0c58c5028dd488ec928d41d9265db43d9b669fc14ca8b0832daca7b144` |
| LiberationSerif-Bold.ttf | `9e66c25e20868756bf12eb24a520a4552727c9cd108f577f7ae33e3c0110e39c` |
| LiberationSerif-BoldItalic.ttf | `379010e87421a883f7bbfa7936d23dfe0257a54ce850819b74556e9f2c615a8a` |
| LiberationSerif-Italic.ttf | `eaeaf7f2b12544ecde64290c1fa7ec403ff70fd58b313637b265400b20249242` |
| LiberationSerif-Regular.ttf | `705903ae1382f0150f115d6f10a30f5b2f3d6ade649c474afe6366c39174fb65` |
| NotoColorEmoji.ttf | `93cdc4ee9aa40e2afceecc63da0ca05ec7aab4bec991ece51a6b52389f48a477` |
