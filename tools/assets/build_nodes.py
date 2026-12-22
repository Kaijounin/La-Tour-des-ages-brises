#!/usr/bin/env python3
"""Points de récolte de la carte du monde (vue de dessus), à partir de Tiny Swords « Update 010 » (CC0).
Usage : python3 tools/assets/build_nodes.py "<dossier Tiny Swords (Update 010)>"
Sortie : public/assets/ts/nodes/{herbe,champi,fleur,bois,eau}.png (images CC0, ou dessinées ici)
         et public/assets/ts/props/{sign1,sign2,scarecrow}.png."""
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
# eau : une source qui bouillonne au milieu de la mare (rides d'écume autour d'un rocher)
c = canvas(); d = ImageDraw.Draw(c)
for (box, a) in (((8, 44, 88, 76), 150), ((18, 48, 78, 72), 210)): d.ellipse(box, outline=(235, 250, 255, a), width=2)
for (x, y) in ((24, 40), (70, 42), (30, 70), (66, 72), (48, 38)): d.ellipse((x, y, x + 4, y + 4), outline=(235, 250, 255, 220), width=1)
bottom(c, trim(L('Deco/05.png')), 48, 66)
c.save(f'{OUT}/eau.png')
# petits décors libres en plus (panneaux, épouvantail), utilisables dans l'éditeur de carte
PR = os.path.join(OUT, '..', 'props'); os.makedirs(PR, exist_ok=True)
for k, f in (('sign1', 'Deco/16.png'), ('sign2', 'Deco/17.png'), ('scarecrow', 'Deco/18.png')): trim(L(f)).save(os.path.join(PR, k + '.png'))
print('ok ->', OUT)
