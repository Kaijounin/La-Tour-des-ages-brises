#!/usr/bin/env python3
"""Planches de la version ACTUELLE de Tiny Swords (Pixel Frog), pour le dépôt PRIVÉ d'images.

⚠️ Ces images ne doivent pas aller dans le dépôt public (la licence interdit de les redistribuer).
Le résultat va dans le dossier OUT (votre copie du dépôt privé) :
  OUT/public/assets/private/manifest.json
  OUT/public/assets/private/units/*.png
Usage : python3 tools/assets/build_private.py "<dossier Tiny Swords (Free Pack)>" "<dossier du dépôt privé>"
"""
import json, os, sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
DEST = os.path.join(OUT, 'public', 'assets', 'private')

def strip(path, size):
    im = Image.open(os.path.join(SRC, path)).convert('RGBA')
    return [im.crop((c * size, 0, c * size + size, size)) for c in range(im.width // size)]

def unit(name, size, anims, scale, units):
    allf, spec = [], {}
    for a, (path, fps, loop) in anims.items():
        fr = strip(path, size); spec[a] = [len(allf), len(allf) + len(fr) - 1, fps, loop]; allf += fr
    box = None
    for f in allf:
        b = f.getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    cx = size // 2; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
    allf = [f.crop(box) for f in allf]; W, H = allf[0].size
    sheet = Image.new('RGBA', (W * len(allf), H))
    for i, f in enumerate(allf): sheet.alpha_composite(f, (i * W, 0))
    os.makedirs(os.path.join(DEST, 'units'), exist_ok=True); sheet.save(os.path.join(DEST, 'units', f'{name}.png'))
    b0 = allf[0].getbbox()
    units[name] = {'w': W, 'h': H, 'n': len(allf), 'foot': b0[3], 'top': b0[1], 'scale': scale, 'anims': spec}

units = {}
for color in ('Blue', 'Yellow', 'Purple'):
    c = color.lower(); U = f'Units/{color} Units/'
    unit(f'monk_{c}', 192, {'idle': (U + 'Monk/Idle.png', 9, True), 'run': (U + 'Monk/Run.png', 12, True), 'attack': (U + 'Monk/Heal.png', 16, False)}, 1.0, units)
    unit(f'lancer_{c}', 320, {'idle': (U + 'Lancer/Lancer_Idle.png', 10, True), 'run': (U + 'Lancer/Lancer_Run.png', 12, True), 'attack': (U + 'Lancer/Lancer_Right_Attack.png', 12, False)}, 1.0, units)
    unit(f'warrior2_{c}', 192, {'idle': (U + 'Warrior/Warrior_Idle.png', 9, True), 'run': (U + 'Warrior/Warrior_Run.png', 12, True), 'attack': (U + 'Warrior/Warrior_Attack1.png', 14, False)}, 1.0, units)
    unit(f'archer2_{c}', 192, {'idle': (U + 'Archer/Archer_Idle.png', 9, True), 'run': (U + 'Archer/Archer_Run.png', 12, True), 'attack': (U + 'Archer/Archer_Shoot.png', 14, False)}, 1.0, units)
# bâtiments du hameau
buildings = {}
os.makedirs(os.path.join(DEST, 'buildings'), exist_ok=True)
for k, f in {'barracks': 'Barracks', 'archery': 'Archery', 'monastery': 'Monastery', 'house2': 'House2', 'house3': 'House3', 'tower': 'Tower', 'castle2': 'Castle'}.items():
    im = Image.open(os.path.join(SRC, 'Buildings', 'Blue Buildings', f + '.png')).convert('RGBA'); im = im.crop(im.getbbox())
    im.save(os.path.join(DEST, 'buildings', k + '.png')); buildings[k] = {'w': im.width, 'h': im.height}
# bâtiment de chaque lieu du hameau (remplace celui de la version libre)
places = {'barracks': 'barracks', 'dummy': 'archery', 'alch': 'monastery', 'smith': 'house2', 'pigeon': 'tower'}
# quel type de combattant prend quelle image (remplace la correspondance par défaut du jeu)
kinds = {'lame': 'warrior2_blue', 'tank': 'lancer_blue', 'prie': 'monk_blue'}
json.dump({'units': units, 'kinds': kinds, 'buildings': buildings, 'places': places, 'credit': 'Tiny Swords (Pixel Frog) — version actuelle'}, open(os.path.join(DEST, 'manifest.json'), 'w'), indent=1)
print('ok :', len(units), 'personnages ->', DEST)
