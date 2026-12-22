#!/usr/bin/env python3
"""Points de récolte de la carte du monde (vue de dessus), à partir de Tiny Swords « Update 010 » (CC0).
Usage : python3 tools/assets/build_nodes.py "<dossier Tiny Swords (Update 010)>"
Sortie : public/assets/ts/nodes/{herbe,champi,fleur,bois,eau}.png (images CC0, ou dessinées ici)."""
import os, sys
from PIL import Image, ImageDraw

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'ts', 'nodes')
os.makedirs(OUT, exist_ok=True)
L = lambda p: Image.open(os.path.join(SRC, p)).convert('RGBA')
def trim(im): return im.crop(im.getbbox())
def canvas(w=96, h=80): return Image.new('RGBA', (w, h))
def put(c, im, x, y): c.alpha_composite(im, (x, y))
def bottom(c, im, cx, by): put(c, im, cx - im.width // 2, by - im.height)

# herbes : deux touffes d'herbes médicinales
c = canvas(); bottom(c, trim(L('Deco/10.png')), 30, 72); bottom(c, trim(L('Deco/11.png')), 60, 76); c.save(f'{OUT}/herbe.png')
# champignons : un gros et deux petits
c = canvas(); bottom(c, trim(L('Deco/02.png')), 22, 70); bottom(c, trim(L('Deco/03.png')), 52, 76); bottom(c, trim(L('Deco/01.png')), 78, 72); c.save(f'{OUT}/champi.png')
# fleurs : un buisson fleuri (fleurs ajoutées au pixel)
c = canvas(); bush = trim(L('Deco/09.png')); bottom(c, bush, 48, 76)
d = ImageDraw.Draw(c)
def flower(x, y, petal, heart=(255, 222, 110, 255)):
    offs = ((0, -3), (-3, 0), (3, 0), (0, 3))
    for dx, dy in offs: d.rectangle((x + dx - 2, y + dy - 2, x + dx + 2, y + dy + 2), fill=(44, 26, 40, 255))
    for dx, dy in offs: d.rectangle((x + dx - 1, y + dy - 1, x + dx + 1, y + dy + 1), fill=petal)
    d.rectangle((x - 1, y - 1, x + 1, y + 1), fill=heart)
by, bh = 76, bush.height
for (fx, fy, col) in ((34, by - bh + 9, (255, 130, 196, 255)), (56, by - bh + 6, (196, 150, 255, 255)), (66, by - bh + 21, (255, 130, 196, 255)),
                      (28, by - bh + 25, (255, 255, 255, 255)), (47, by - bh + 19, (255, 180, 90, 255))):
    flower(fx, fy, col)
c.save(f'{OUT}/fleur.png')
# bois : une pile de bûches
log = trim(L('Resources/Resources/W_Idle_(NoShadow).png'))
c = canvas(); bottom(c, log, 40, 74); bottom(c, log, 58, 70); bottom(c, log, 49, 62)
sh = Image.new('RGBA', c.size); ImageDraw.Draw(sh).ellipse((14, 64, 84, 78), fill=(0, 0, 0, 60))
sh.alpha_composite(c); sh.save(f'{OUT}/bois.png')
# eau : une petite source (dessinée), avec un rocher
c = canvas(); d = ImageDraw.Draw(c)
d.ellipse((10, 36, 86, 76), fill=(36, 86, 110, 255))
d.ellipse((12, 38, 84, 74), fill=(62, 143, 176, 255))
d.ellipse((16, 40, 80, 64), fill=(84, 170, 200, 255))
d.arc((14, 39, 82, 72), 200, 330, fill=(170, 228, 240, 255), width=2)
for (x, y) in ((34, 48), (56, 54), (44, 60), (64, 46)): d.rectangle((x, y, x + 2, y), fill=(230, 250, 255, 255))
bottom(c, trim(L('Deco/04.png')), 78, 72)
c.save(f'{OUT}/eau.png')
print('ok ->', OUT)
