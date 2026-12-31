"""Fotos sintéticas de páginas para el spike S2 (escáner): una página de texto real (renderizada de un PDF) puesta en
perspectiva sobre una mesa, con sombra, luz desigual, ruido y desenfoque, a 4032×3024 (12 MP, como un iPhone).
Guarda cada JPEG y sus 4 esquinas verdaderas (sup-izq, sup-der, inf-der, inf-izq) en verdad.json.
Uso: python3 -I fotos_sinteticas.py pagina1.png [pagina2.png …] DIR_SALIDA"""
import json, math, random, sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 4032, 3024
random.seed(7); np.random.seed(7)

def homografia(src, dst):
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b = np.array([c for p in dst for c in p], float)
    h = np.linalg.solve(np.array(A, float), b)
    return np.append(h, 1).reshape(3, 3)

def mesa(tipo):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if tipo == 'madera':
        vetas = (np.sin(xx / 37 + np.sin(yy / 290) * 6) * 0.5 + 0.5) * 40
        base = np.stack([120 + vetas, 80 + vetas * 0.7, 45 + vetas * 0.4], -1)
    elif tipo == 'oscura':
        base = np.stack([np.full_like(xx, 45), np.full_like(xx, 47), np.full_like(xx, 52)], -1)
    elif tipo == 'gris':   # caso difícil: mesa clara, poco contraste con la hoja
        base = np.stack([np.full_like(xx, 175), np.full_like(xx, 172), np.full_like(xx, 165)], -1)
    else:                  # tela azul con trama
        trama = ((xx.astype(int) // 9 + yy.astype(int) // 9) % 2) * 12
        base = np.stack([40 + trama, 70 + trama, 130 + trama], -1)
    return base + np.random.normal(0, 6, base.shape)

def foto(pagina, tipo, i, entera=True):
    # entera: la hoja cabe en la foto con margen (lo normal al encuadrar); si no, alguna esquina queda fuera.
    for _ in range(200):
        r = _foto(pagina, tipo, i)
        dentro = all(0.03 * W < x < 0.97 * W and 0.03 * H < y < 0.97 * H for x, y in r[1])
        if dentro == entera: return r
    raise RuntimeError('no salió una foto válida')

def _foto(pagina, tipo, i):
    pw, ph = pagina.size
    # Hoja ocupando 45–80 % del ancho, con giro y perspectiva al azar.
    escala = random.uniform(0.45, 0.8) * W / pw if random.random() < 0.5 else random.uniform(0.55, 0.85) * H / ph
    cw, ch = pw * escala, ph * escala
    cx, cy = W / 2 + random.uniform(-0.12, 0.12) * W, H / 2 + random.uniform(-0.1, 0.1) * H
    ang = math.radians(random.uniform(-25, 25))
    esquinas = []
    for sx, sy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        x, y = sx * cw / 2, sy * ch / 2
        # perspectiva: la parte de arriba más estrecha (la cámara mira desde abajo)
        x *= 1 - (0.18 * random.uniform(0.3, 1) if sy < 0 else 0)
        esquinas.append((cx + x * math.cos(ang) - y * math.sin(ang) + random.uniform(-0.02, 0.02) * W,
                         cy + x * math.sin(ang) + y * math.cos(ang) + random.uniform(-0.02, 0.02) * H))
    Hm = homografia(esquinas, [(0, 0), (pw, 0), (pw, ph), (0, ph)])  # destino → origen
    fondo = mesa(tipo)
    # Sombra suave de la hoja
    img = Image.fromarray(np.clip(fondo, 0, 255).astype(np.uint8))
    sombra = Image.new('L', (W, H), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(sombra).polygon([(x + 25, y + 35) for x, y in esquinas], fill=110)
    sombra = sombra.filter(ImageFilter.GaussianBlur(40))
    img = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), img, sombra)
    hoja = pagina.convert('RGB').transform((W, H), Image.PERSPECTIVE, tuple(Hm.flatten()[:8]), Image.BILINEAR)
    mascara = Image.new('L', (W, H), 0); ImageDraw.Draw(mascara).polygon(esquinas, fill=255)
    img.paste(hoja, (0, 0), mascara)
    a = np.asarray(img).astype(np.float32)
    # Luz desigual (más oscuro en una esquina) y tono cálido
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    luz = 0.72 + 0.28 * (1 - np.hypot((xx - random.uniform(0, W)) / W, (yy - random.uniform(0, H)) / H))
    a = a * luz[..., None] * np.array([1.0, 0.97, 0.9])
    a += np.random.normal(0, 4, a.shape)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(random.uniform(0.6, 1.8)))
    return img, esquinas

if __name__ == '__main__':
    *paginas, salida = sys.argv[1:]
    verdad = {}
    tipos = ['madera', 'oscura', 'tela', 'gris']
    for i in range(16):
        pag = Image.open(paginas[i % len(paginas)])
        tipo = tipos[i % 4]
        entera = i < 12
        img, esq = foto(pag, tipo, i, entera)
        nombre = f'foto-{i + 1:02d}-{tipo}{"" if entera else "-cortada"}.jpg'
        img.save(f'{salida}/{nombre}', quality=88)
        verdad[nombre] = {'mesa': tipo, 'entera': entera, 'esquinas': [[round(x, 1), round(y, 1)] for x, y in esq]}
        print(nombre, tipo)
    json.dump(verdad, open(f'{salida}/verdad.json', 'w'), indent=1)
