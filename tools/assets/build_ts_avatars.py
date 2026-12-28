"""Portraits des personnages Tiny Swords publics (CC0) pour l'encyclopédie, dans le style des portraits
de l'Enemy Pack : le personnage, cerné d'un trait sombre, posé sur une plaque dorée de trophée inclinée.
(Le Gobelin dynamiteur et le Chaman gobelin de la Forêt n'existent que dans ces planches publiques.)"""
import json, os
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
TS = os.path.join(ROOT, 'public', 'assets', 'ts')
man = json.load(open(os.path.join(ROOT, 'src', 'game', 'ts.generated.json')))
OUT, GOLD, LIGHT, DARK, INK = (22, 28, 46, 255), (187, 181, 82, 255), (230, 225, 149, 255), (150, 138, 62, 255), (22, 28, 46, 255)

def plaque(size=128):
    """Plaque de trophée : rectangle aux coins rentrés, bord clair, contour sombre (dessinée à mi-taille puis agrandie)."""
    s = size // 2; im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im)
    m, c = 9, 6   # marge, taille des coins rentrés
    pts = [(m + c, m), (s - m - c, m), (s - m, m + c), (s - m, s - m - c), (s - m - c, s - m), (m + c, s - m), (m, s - m - c), (m, m + c)]
    d.polygon(pts, fill=OUT)
    inner = [(x + (1 if x < s / 2 else -1) * 2, y + (1 if y < s / 2 else -1) * 2) for x, y in pts]
    d.polygon(inner, fill=LIGHT)
    core = [(x + (1 if x < s / 2 else -1) * 4, y + (1 if y < s / 2 else -1) * 4) for x, y in pts]
    d.polygon(core, fill=GOLD)
    low = [(x + (1 if x < s / 2 else -1) * 7, y + (1 if y < s / 2 else -1) * 7) for x, y in pts]
    d.line(low[4:] + [low[0]], fill=DARK, width=1)
    im = im.rotate(-18, resample=Image.NEAREST, expand=False)
    return im.resize((size, size), Image.NEAREST)

def outline(im, w=3):
    """Trait sombre autour de la silhouette, comme les portraits de l'Enemy Pack."""
    a = im.getchannel('A').point(lambda v: 255 if v > 60 else 0)
    grown = a.filter(ImageFilter.MaxFilter(2 * w + 1))
    o = Image.new('RGBA', im.size, INK); o.putalpha(grown)
    o.alpha_composite(im); return o

os.makedirs(os.path.join(TS, 'avatars'), exist_ok=True)
for k, u in man['units'].items():
    fr = Image.open(os.path.join(TS, 'units', k + '.png')).convert('RGBA').crop((0, 0, u['w'], u['h']))
    fr = fr.crop(fr.getbbox())
    # le haut du personnage (tête et buste), agrandi au plus proche voisin
    body = fr.crop((0, 0, fr.width, max(1, int(fr.height * 0.85))))
    k2 = min(124 / body.width, 118 / body.height)
    body = body.resize((max(1, int(body.width * k2)), max(1, int(body.height * k2))), Image.NEAREST)
    pad = Image.new('RGBA', (body.width + 8, body.height + 8)); pad.alpha_composite(body, (4, 4)); body = outline(pad)
    W = 192; out = Image.new('RGBA', (W, W))
    pl = plaque(168); out.alpha_composite(pl, ((W - 168) // 2 + 8, (W - 168) // 2 - 10))
    out.alpha_composite(body, ((W - body.width) // 2, (W - body.height) // 2 + 6))
    out = out.crop(out.getbbox()); out.save(os.path.join(TS, 'avatars', k + '.png'))
    print(k, out.size)
