# Documentos sintéticos de Office para las pruebas del Bloque 29 (propios, sin datos de usuarios).
# Uso: cd tests/fixtures/office && python3 generar.py   (python-docx, openpyxl, python-pptx, Pillow;
# LibreOffice opcional: si está, recalcula hoja.xlsx para que las fórmulas traigan su valor guardado).
import os, shutil, subprocess, tempfile, datetime
import docx, openpyxl, pptx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from pptx.util import Inches as PI, Pt as PP
from PIL import Image, ImageDraw

tmp = tempfile.mkdtemp()
img = Image.new('RGB', (400, 225), '#2b6cb0'); d = ImageDraw.Draw(img); d.rectangle([50, 50, 350, 175], fill='#f6e05e'); png = os.path.join(tmp, 'img.png'); img.save(png)

def campo(par, instr):
  r = par.add_run(); a = OxmlElement('w:fldChar'); a.set(qn('w:fldCharType'), 'begin'); r._r.append(a)
  r = par.add_run(); t = OxmlElement('w:instrText'); t.set(qn('xml:space'), 'preserve'); t.text = f' {instr} '; r._r.append(t)
  r = par.add_run(); a = OxmlElement('w:fldChar'); a.set(qn('w:fldCharType'), 'separate'); r._r.append(a)
  par.add_run('1')
  r = par.add_run(); a = OxmlElement('w:fldChar'); a.set(qn('w:fldCharType'), 'end'); r._r.append(a)

# --- informe.docx: estilos, formato directo, listas, tabla con fusión, imagen, cabecera/pie, emoji, salto ---
D = docx.Document()
s = D.sections[0]; s.page_width, s.page_height = Inches(8.5), Inches(11)
for k in ('left_margin', 'right_margin', 'top_margin', 'bottom_margin'): setattr(s, k, Inches(1))
D.styles['Normal'].font.name = 'Times New Roman'; D.styles['Normal'].font.size = Pt(12)
h = s.header.paragraphs[0]; h.text = 'Informe de laboratorio · Biología II'; h.alignment = WD_ALIGN_PARAGRAPH.RIGHT
f = s.footer.paragraphs[0]; f.alignment = WD_ALIGN_PARAGRAPH.CENTER; f.add_run('Página '); campo(f, 'PAGE'); f.add_run(' de '); campo(f, 'NUMPAGES')
t = D.add_paragraph(); t.alignment = WD_ALIGN_PARAGRAPH.CENTER; r = t.add_run('Fotosíntesis y luz'); r.bold = True; r.font.size = Pt(18)
D.add_heading('1. Introducción', 1)
for i in range(4):
  p = D.add_paragraph('La fotosíntesis es el proceso por el cual las plantas, algas y algunas bacterias convierten la energía luminosa en energía química. ' * 3)
  p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY; p.paragraph_format.first_line_indent = Inches(0.5); p.paragraph_format.line_spacing = 1.5
p = D.add_paragraph(); r = p.add_run('Negrita, '); r.bold = True; r = p.add_run('cursiva, '); r.italic = True; r = p.add_run('subrayado, '); r.underline = True
r = p.add_run('en rojo, '); r.font.color.rgb = RGBColor(0xC0, 0, 0); r = p.add_run('resaltado'); r.font.highlight_color = WD_COLOR_INDEX.YELLOW
r = p.add_run(' y Arial'); r.font.name = 'Arial'; p.add_run(' con acentos: ñ á é í ó ú ü ¿¡ «comillas» "dobles" \\ barra #almohadilla $dólar.')
p = D.add_paragraph('Emojis para la fuente de color: 🌱 ☀️ 🧪')
D.add_heading('2. Resultados', 1)
tb = D.add_table(rows=1, cols=3); tb.style = 'Table Grid'
for c, x in zip(tb.rows[0].cells, ['Muestra', 'Luz (µmol)', 'O₂ (ml)']): c.text = x
for i in range(6):
  row = tb.add_row().cells; row[0].text = f'M{i+1}'; row[1].text = str(100 * i); row[2].text = f'{i * 1.5:.1f}'
m = tb.add_row().cells; m[0].merge(m[2]).text = 'Fila fusionada de tres columnas'
D.add_picture(png, width=Inches(3)); D.add_paragraph('Figura 1. Montaje del experimento.').alignment = WD_ALIGN_PARAGRAPH.CENTER
D.add_heading('3. Conclusiones', 1)
for x in ['La luz aumenta la tasa', 'El CO₂ limita a partir de 600 µmol']: D.add_paragraph(x, style='List Bullet')
for x in ['Primero', 'Segundo', 'Tercero']: D.add_paragraph(x, style='List Number')
D.add_page_break(); D.add_heading('Referencias', 1)
p = D.add_paragraph('Taiz, L. y Zeiger, E. (2010). '); r = p.add_run('Fisiología vegetal'); r.italic = True; p.add_run('. Sinauer.')
p.paragraph_format.left_indent = Inches(0.5); p.paragraph_format.first_line_indent = Inches(-0.5)
D.save('informe.docx')

# --- hoja.xlsx: formatos de número, fecha, fusión, estilos, anchos, 2 hojas, fórmulas ---
W = openpyxl.Workbook(); h = W.active; h.title = 'Datos'
h.append(['Presupuesto del club', None, None, None]); h.merge_cells('A1:D1')
h['A1'].font = Font(bold=True, size=14); h['A1'].alignment = Alignment(horizontal='center')
h.append(['Mes', 'Ingresos', 'Gastos', 'Saldo'])
for c in h[2]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='2B6CB0')
fino = Side(style='thin'); borde = Border(left=fino, right=fino, top=fino, bottom=fino)
for i, mes in enumerate(['Enero', 'Febrero', 'Marzo', 'Abril']):
  h.append([mes, 1000 + i * 120.5, 800 + i * 50, f'=B{i+3}-C{i+3}'])
  for c in h[i + 3]: c.border = borde
  for k in 'BCD': h[f'{k}{i+3}'].number_format = '#,##0.00'
h.append(['Avance', 0.375]); h['B7'].number_format = '0.0%'
h.append(['Fecha', datetime.date(2026, 12, 31)]); h['B8'].number_format = 'dd/mm/yyyy'
h.column_dimensions['A'].width = 18
W.create_sheet('Resumen').append(['Total', '=SUM(Datos!B3:B6)'])
oc = W.create_sheet('Oculta'); oc.append(['no debe salir']); oc.sheet_state = 'hidden'
W.save('hoja-sin-valores.xlsx')
lo = shutil.which('soffice') or shutil.which('libreoffice')
if lo:
  subprocess.run([lo, '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', tmp, 'hoja-sin-valores.xlsx'], check=True, capture_output=True)
  shutil.copy(os.path.join(tmp, 'hoja-sin-valores.xlsx'), 'hoja.xlsx')

# --- presentacion.pptx: título, viñetas con niveles, notas, imagen, tabla ---
P = pptx.Presentation()
s = P.slides.add_slide(P.slide_layouts[0]); s.shapes.title.text = 'Fotosíntesis'; s.placeholders[1].text = 'Biología II · Ana Pérez'
s = P.slides.add_slide(P.slide_layouts[1]); s.shapes.title.text = 'Qué necesita la planta'
tf = s.placeholders[1].text_frame; tf.text = 'Luz'
for x, n in [('Solar o artificial', 1), ('Agua', 0), ('Dióxido de carbono', 0)]: q = tf.add_paragraph(); q.text = x; q.level = n
s.notes_slide.notes_text_frame.text = 'Recordar el experimento de la hoja tapada.'
s = P.slides.add_slide(P.slide_layouts[5]); s.shapes.title.text = 'Montaje'; s.shapes.add_picture(png, PI(1), PI(2), width=PI(5))
s = P.slides.add_slide(P.slide_layouts[5]); s.shapes.title.text = 'Datos'
t = s.shapes.add_table(3, 2, PI(1), PI(2), PI(6), PI(1.5)).table
for i, (a, b) in enumerate([('Luz', 'O₂'), ('100', '1,5'), ('200', '3,0')]): t.cell(i, 0).text = a; t.cell(i, 1).text = b
P.save('presentacion.pptx')
print('ok', 'con LibreOffice' if lo else 'sin LibreOffice (hoja.xlsx no se regeneró)')
