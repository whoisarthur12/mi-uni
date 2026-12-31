# Spike S3: documentos sintéticos (informe .docx, presentación .pptx, hoja .xlsx). Uso: python3 gen_fixtures.py
import os; os.makedirs('fixtures-gen', exist_ok=True)
import io, docx, pptx, openpyxl
from docx.shared import Pt, Inches
from PIL import Image, ImageDraw
img = Image.new('RGB', (800, 450), '#2b6cb0'); d = ImageDraw.Draw(img); d.rectangle([100, 100, 700, 350], fill='#f6e05e'); img.save('fixtures-gen/img.png')
# Informe
D = docx.Document(); D.add_heading('Informe de laboratorio: fotosíntesis', 0)
D.add_paragraph('Universidad Autónoma de Santo Domingo · Biología II · Ana Pérez')
D.add_heading('1. Introducción', 1)
for i in range(6): D.add_paragraph('La fotosíntesis es el proceso por el cual las plantas, algas y algunas bacterias convierten la energía luminosa en energía química. ' * 4)
p = D.add_paragraph(); r = p.add_run('Texto en negrita, '); r.bold = True; r = p.add_run('cursiva'); r.italic = True; p.add_run(' y normal, con acentos: ñ á é í ó ú ü ¿¡.')
D.add_heading('2. Resultados', 1)
t = D.add_table(rows=1, cols=4); t.style = 'Table Grid'
for c, h in zip(t.rows[0].cells, ['Muestra', 'Luz (µmol)', 'O₂ (ml)', 'Notas']): c.text = h
for i in range(12):
  row = t.add_row().cells; row[0].text = f'M{i+1}'; row[1].text = str(100 * i); row[2].text = f'{i * 1.5:.1f}'; row[3].text = 'Sin novedad' if i % 2 else 'Burbujeo visible'
D.add_picture('fixtures-gen/img.png', width=Inches(5)); D.add_paragraph('Figura 1. Montaje del experimento.')
D.add_heading('3. Conclusiones', 1)
for x in ['La luz aumenta la tasa', 'El CO₂ limita a partir de 600 µmol', 'Repetir con temperatura controlada']: D.add_paragraph(x, style='List Bullet')
for x in ['Primero', 'Segundo']: D.add_paragraph(x, style='List Number')
D.add_page_break(); D.add_heading('Referencias', 1); D.add_paragraph('Taiz, L. y Zeiger, E. (2010). Fisiología vegetal. Sinauer.')
D.save('fixtures-gen/informe.docx')
# Presentación
P = pptx.Presentation()
s = P.slides.add_slide(P.slide_layouts[0]); s.shapes.title.text = 'Fotosíntesis'; s.placeholders[1].text = 'Biología II'
for k in range(5):
  s = P.slides.add_slide(P.slide_layouts[1]); s.shapes.title.text = f'Tema {k+1}'; tf = s.placeholders[1].text_frame; tf.text = 'Punto principal con texto'
  for j in range(3): tf.add_paragraph().text = f'Detalle {j+1}'
s = P.slides.add_slide(P.slide_layouts[5]); s.shapes.title.text = 'Montaje'; s.shapes.add_picture('fixtures-gen/img.png', Inches(1), Inches(2), width=Inches(6))
P.save('fixtures-gen/presentacion.pptx')
# Hoja
W = openpyxl.Workbook(); h = W.active; h.title = 'Datos'; h.append(['Mes', 'Ingresos', 'Gastos', 'Saldo'])
for i, m in enumerate(['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun']): h.append([m, 1000 + i * 120, 800 + i * 50, f'=B{i+2}-C{i+2}'])
W.create_sheet('Resumen').append(['Total', '=SUM(Datos!B2:B7)'])
W.save('fixtures-gen/hoja.xlsx')
print('ok')
