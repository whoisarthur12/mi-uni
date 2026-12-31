"""Genera js/vendor/csl/apa6-es.csl a partir del apa-6th-edition.csl oficial (CC BY-SA 3.0: la derivada también lo es).

Mismas adaptaciones al español que apa-es.csl (spikes/s5-citas/tools/make_apa_es.py), PROVISIONALES hasta tener el
reglamento de la universidad del dueño:
  1. "y" en lugar de "&" entre autores, sin coma antes de "y".
  2. Fechas con día: "(2024, 15 de marzo)" en lugar de "(2024, marzo 15)".
  3. Raya (–) en rangos de páginas.
  4. "Recuperado de URL" sin el "X website:" en inglés que el estilo oficial añade a páginas web e informes.
Uso: python3 -I tools/make_apa6_es.py
"""
import re
from pathlib import Path

d = Path(__file__).resolve().parents[1] / 'js' / 'vendor' / 'csl'
out = (d / 'apa-6th-edition.csl').read_text(encoding='utf-8')

def sub(pattern, repl, s, count, flags=0):
    new, n = re.subn(pattern, repl, s, flags=flags)
    if n != count:
        raise SystemExit(f'Se esperaban {count} reemplazos para {pattern!r} y hubo {n}: apa-6th-edition.csl cambió, revisar.')
    return new

n_and = len(re.findall(r'and="symbol"', out))
n_dpl = len(re.findall(r'delimiter-precedes-last="always"', out))
out = sub(r'and="symbol"', 'and="text"', out, n_and)
out = sub(r'delimiter-precedes-last="always"', 'delimiter-precedes-last="never"', out, n_dpl)
# Las citas en el texto («Pérez, Gómez y Ruiz (2014)») tampoco llevan coma antes de «y».
n_sin = len(re.findall(r'<name (?![^>]*delimiter-precedes-last)([^>]*and="text")', out))
out = sub(r'<name (?![^>]*delimiter-precedes-last)([^>]*and="text")', r'<name delimiter-precedes-last="never" \1', out, n_sin)
out = sub(r'<date-part prefix=", " name="month"/>\s*<date-part prefix=" " name="day"/>',
          '<date-part prefix=", " name="day" suffix=" de "/>\n                <date-part name="month"/>', out, None or len(re.findall(r'<date-part prefix=", " name="month"/>\s*<date-part prefix=" " name="day"/>', out)))
out = sub(r'\s*<!-- This should be localized -->\s*<text variable="(publisher|container-title)" suffix=" website:"/>', '', out, 2)
out = sub(r'<locale xml:lang="es">\s*<terms>\s*<term name="from">de</term>',
          '<locale xml:lang="es">\n    <terms>\n      <term name="from">de</term>\n      <term name="page-range-delimiter">–</term>', out, 1)
out = sub(r'<title>APA Style 6th edition</title>', '<title>APA 6.ª edición, adaptación al español (Mi Uni)</title>', out, 1)
out = sub(r'<id>http://www.zotero.org/styles/apa-6th-edition</id>', '<id>https://github.com/whoisarthur12/mi-uni/estilos/apa6-es</id>', out, 1)
out = sub(r'<link href="http://www.zotero.org/styles/apa-6th-edition" rel="self"/>',
          '<link href="https://github.com/whoisarthur12/mi-uni/estilos/apa6-es" rel="self"/>\n    <link href="http://www.zotero.org/styles/apa-6th-edition" rel="template"/>', out, 1)
out = out.replace('<style ', '<style default-locale="es-ES" ', 1) if 'default-locale=' not in out else sub(r'default-locale="[^"]*"', 'default-locale="es-ES"', out, 1)
(d / 'apa6-es.csl').write_text(out, encoding='utf-8')
print(f'apa6-es.csl generado: {n_and} and="symbol" -> "text", {n_dpl} delimiter-precedes-last')
