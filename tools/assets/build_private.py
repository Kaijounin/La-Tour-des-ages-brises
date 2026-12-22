#!/usr/bin/env python3
"""Planches de la version ACTUELLE de Tiny Swords (Pixel Frog), pour le dépôt PRIVÉ d'images.

⚠️ Ces images ne doivent pas aller dans le dépôt public (la licence interdit de les redistribuer).
Le résultat va dans le dossier OUT (votre copie du dépôt privé) :
  OUT/public/assets/private/manifest.json
  OUT/public/assets/private/units/*.png
Usage : python3 tools/assets/build_private.py "<dossier Tiny Swords (Free Pack)>" "<dossier du dépôt privé>" ["<dossier Enemy Pack>"]
Le 3e dossier (facultatif) est le « Tiny Swords Enemy Pack » (payant) : monstres du Marais et de la Faille.
"""
import json, os, sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
ENEMY = sys.argv[3] if len(sys.argv) > 3 else None
DEST = os.path.join(OUT, 'public', 'assets', 'private')

def strip(path, size):
    paths = path if isinstance(path, (list, tuple)) else [path]
    out = []
    for p in paths:
        im = Image.open(p if os.path.isabs(p) else os.path.join(SRC, p)).convert('RGBA')
        out += [im.crop((c * size, 0, c * size + size, size)) for c in range(im.width // size)]
    return out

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
# monstres de l'Enemy Pack (payant) : nom -> (dossier, taille de case, anims, échelle)
enemy_kinds, projectiles, spell_fx = {}, {}, {}
if ENEMY:
    E = lambda d, f: os.path.join(ENEMY, d, f)
    G = 'Golem'
    enemies = {
        'golem': (256, {'idle': (E(G, 'Golem_Idle.png'), 10, True), 'run': (E(G, 'Golem_Walk.png'), 10, True),
                        'attack': ([E(G, 'Golem_Attack_Anticipation(1).png'), E(G, 'Golem_Attack_Start(2).png'), E(G, 'Golem_Attack_End(4).png')], 16, False)}, 0.68),
        'troll': (384, {'idle': (E('Troll', 'Troll_Idle.png'), 10, True), 'run': (E('Troll', 'Troll_Walk.png'), 10, True),
                        'attack': ([E('Troll', 'Troll_Windup.png'), E('Troll', 'Troll_Attack.png')], 16, False)}, 0.52),
        'bombfish': (192, {'idle': (E('Bomb Fish', 'Bomb Fish_Idle.png'), 9, True), 'run': (E('Bomb Fish', 'Bomb Fish_Run.png'), 12, True), 'attack': (E('Bomb Fish', 'Bomb Fish_Shoot.png'), 14, False)}, 0.95),
        'bee': (192, {'idle': (E('Bumblebee', 'Bumblebee_Idle.png'), 10, True), 'run': (E('Bumblebee', 'Bumblebee_Move.png'), 12, True), 'attack': (E('Bumblebee', 'Bumblebee_Attack.png'), 14, False)}, 0.95),
        'lizard': (192, {'idle': (E('Lizard', 'Lizard_Idle.png'), 9, True), 'run': (E('Lizard', 'Lizard_Run.png'), 12, True), 'attack': (E('Lizard', 'Lizard_Attack.png'), 14, False)}, 0.95),
        'hexshaman': (192, {'idle': (E('Hex Shaman', 'Hex Shaman_Idle.png'), 9, True), 'run': (E('Hex Shaman', 'Hex Shaman_Run.png'), 12, True), 'attack': (E('Hex Shaman', 'Hex Shaman_Attack.png'), 14, False)}, 1.0),
        'snake': (192, {'idle': (E('Snake', 'Snake_Idle.png'), 9, True), 'run': (E('Snake', 'Snake_Run.png'), 12, True), 'attack': (E('Snake', 'Snake_Attack.png'), 14, False)}, 1.0),
        'gnome': (192, {'idle': (E('Slingshot Gnome', 'Slingshot Gnome_Idle.png'), 9, True), 'run': (E('Slingshot Gnome', 'Slingshot Gnome_Run.png'), 12, True), 'attack': (E('Slingshot Gnome', 'Slingshot Gnome_Shoot.png'), 16, False)}, 1.0),
        'spider': (192, {'idle': (E('Spider', 'Spider_Idle.png'), 9, True), 'run': (E('Spider', 'Spider_Run.png'), 14, True), 'attack': (E('Spider', 'Spider_Attack.png'), 16, False)}, 0.9),
        'shark': (192, {'idle': (E('Harpoon Shark', 'Harpoon Shark_Idle.png'), 9, True), 'run': (E('Harpoon Shark', 'Harpoon Shark_Run.png'), 12, True), 'attack': (E('Harpoon Shark', 'Harpoon Shark_Throw.png'), 16, False)}, 1.0),
        'gnoll': (192, {'idle': (E('Gnoll', 'Gnoll_Idle.png'), 9, True), 'run': (E('Gnoll', 'Gnoll_Walk.png'), 12, True), 'attack': (E('Gnoll', 'Gnoll_Throw.png'), 16, False)}, 1.0),
    }
    for k, (size, anims, sc) in enemies.items(): unit(k, size, anims, sc, units)
    enemy_kinds = {'golem': 'golem', 'golem2': 'golem', 'w_golem': 'golem', 'toadking': 'troll', 'w_toad': 'troll',
                   'toad': 'bombfish', 'tadpole': 'bee', 'leech': 'lizard', 'witch': 'hexshaman', 'hydra': 'snake', 'w_hydra': 'snake',
                   'gnome': 'gnome', 'spider': 'spider', 'shark': 'shark', 'gnoll': 'gnoll'}
    # projectiles et explosions des sorts (planche horizontale, cases carrées, sans recadrage)
    os.makedirs(os.path.join(DEST, 'proj'), exist_ok=True)
    for k, (path, fps, sc) in {'acorn': (E('Slingshot Gnome', 'Acorn_Projectile.png'), 14, 0.7), 'bone': (E('Gnoll', 'Gnoll_Bone.png'), 16, 0.8),
                               'harpoon': (E('Harpoon Shark', 'Harpoon.png'), 1, 0.9), 'bomb': (E('Bomb Fish', 'Bomb_Spinning.png'), 14, 0.55),
                               'hex': (E('Hex Shaman', 'Hex Shaman_Projectile.png'), 12, 0.6), 'hexboom': (E('Hex Shaman', 'Hex Shaman_Explosion.png'), 18, 0.8)}.items():
        im = Image.open(path).convert('RGBA'); im.save(os.path.join(DEST, 'proj', k + '.png'))
        projectiles[k] = {'w': im.height, 'h': im.height, 'n': im.width // im.height, 'fps': fps, 'scale': sc}
    # quel sort lance quel projectile : arc = trajectoire en cloche, rot = angle du dessin (degrés), boom = explosion
    spell_fx = {'sling': {'p': 'acorn'}, 'bonetoss': {'p': 'bone', 'arc': 1}, 'harpoon': {'p': 'harpoon', 'rot': -45},
                'arrow': {'p': 'bomb', 'arc': 1}, 'venom': {'p': 'hex', 'boom': 'hexboom'}}
# hameau vivant : villageois au travail (Free Pack) et décor
PW = 'Units/Blue Units/Pawn/Pawn_'
for k, idle, run in [('hammer', 'Interact Hammer', 'Run Hammer'), ('axe', 'Interact Axe', 'Run Axe'), ('pick', 'Interact Pickaxe', 'Run Pickaxe'),
                     ('wood', 'Idle Wood', 'Run Wood'), ('meat', 'Idle Meat', 'Run Meat'), ('gold', 'Idle Gold', 'Run Gold')]:
    unit(f'pawn_{k}', 192, {'idle': (PW + idle + '.png', 10, True), 'run': (PW + run + '.png', 12, True)}, 0.9, units)
deco = {}
os.makedirs(os.path.join(DEST, 'deco'), exist_ok=True)
def deco_strip(k, path, size_h, fps=0):
    im = Image.open(path if os.path.isabs(path) else os.path.join(SRC, path)).convert('RGBA')
    im.save(os.path.join(DEST, 'deco', k + '.png'))
    fw = size_h if im.width % size_h == 0 and im.width > size_h else im.width
    deco[k] = {'w': fw, 'h': im.height, 'n': im.width // fw, 'fps': fps}
T = 'Terrain/'
for i in range(1, 5): deco_strip(f'bush{i}', T + f'Decorations/Bushes/Bushe{i}.png', 128, 8)
deco_strip('gold', T + 'Resources/Gold/Gold Stones/Gold Stone 3.png', 128)
deco_strip('woodpile', T + 'Resources/Wood/Wood Resource/Wood Resource.png', 64)
deco_strip('meatpile', T + 'Resources/Meat/Meat Resource/Meat Resource.png', 64)
deco_strip('stump', T + 'Resources/Wood/Trees/Stump 1.png', 256)
if ENEMY:
    X = lambda d, f: os.path.join(ENEMY, 'Extra', d, f)
    unit('pig', 192, {'idle': (X('Pig', 'Pig_Idle.png'), 10, True), 'run': (X('Pig', 'Pig_Run.png'), 12, True)}, 0.8, units)
    deco_strip('fence', X('Wooden Fence', 'Wooden Fence_64x64 tile.png'), 999)
    deco_strip('fishhut', X('Fish Hut', 'Fish Hut.png'), 192, 8)
    deco_strip('deadtree', X('Dead Tree', 'Dead Tree.png'), 999)
# bâtiments du hameau
buildings = {}
os.makedirs(os.path.join(DEST, 'buildings'), exist_ok=True)
for k, f in {'barracks': 'Barracks', 'archery': 'Archery', 'monastery': 'Monastery', 'house2': 'House2', 'house3': 'House3', 'tower': 'Tower', 'castle2': 'Castle'}.items():
    im = Image.open(os.path.join(SRC, 'Buildings', 'Blue Buildings', f + '.png')).convert('RGBA'); im = im.crop(im.getbbox())
    im.save(os.path.join(DEST, 'buildings', k + '.png')); buildings[k] = {'w': im.width, 'h': im.height}
# bâtiment de chaque lieu du hameau (remplace celui de la version libre)
places = {'barracks': 'barracks', 'dummy': 'archery', 'alch': 'monastery', 'smith': 'house2', 'pigeon': 'tower'}
# quel type de combattant prend quelle image (remplace la correspondance par défaut du jeu)
kinds = {'lame': 'warrior2_blue', 'tank': 'lancer_blue', 'prie': 'monk_blue', **enemy_kinds}
json.dump({'units': units, 'kinds': kinds, 'deco': deco, 'projectiles': projectiles, 'spellFx': spell_fx, 'buildings': buildings, 'places': places, 'credit': 'Tiny Swords (Pixel Frog) — version actuelle' + (' + Enemy Pack' if ENEMY else '')}, open(os.path.join(DEST, 'manifest.json'), 'w'), indent=1)
print('ok :', len(units), 'personnages ->', DEST)
