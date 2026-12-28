#!/usr/bin/env python3
"""Planches de la version ACTUELLE de Tiny Swords (Pixel Frog), pour le dépôt PRIVÉ d'images.

⚠️ Ces images ne doivent pas aller dans le dépôt public (la licence interdit de les redistribuer).
Le résultat va dans le dossier OUT (votre copie du dépôt privé) :
  OUT/public/assets/private/manifest.json
  OUT/public/assets/private/units/*.png
Usage : python3 tools/assets/build_private.py "<dossier Tiny Swords (Free Pack)>" "<dossier du dépôt privé>" ["<dossier Enemy Pack>"] ["<dossier Modern_Exteriors_32x32>"]
Le 3e dossier (facultatif) est le « Tiny Swords Enemy Pack » (payant) : monstres du Marais et de la Faille.
Le 4e (facultatif) est « Modern Exteriors » de LimeZu (payant) : la ville d'Hautefaille (voir build_city.py).
Les 5e et 6e (facultatifs, ensemble) : « Modern Interiors » de LimeZu (payant, dossier 1_Interiors/32x32) et
Gothicvania/Characters de la Legacy Collection d'ansimuz (CC0) : arènes et monstres du Musée (voir build_floor2.py).
"""
import json, os, sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
ENEMY = sys.argv[3] if len(sys.argv) > 3 else None
LIMEZU = sys.argv[4] if len(sys.argv) > 4 else None   # dossier Modern_Exteriors_32x32 (ville d'Hautefaille)
INTERIORS = sys.argv[5] if len(sys.argv) > 5 else None  # dossier 1_Interiors/32x32 de Modern Interiors (arènes du Musée)
GOTHIC = sys.argv[6] if len(sys.argv) > 6 else None     # dossier Gothicvania/Characters de la Legacy Collection (Échappés)
# 7e (facultatif) : dossier qui contient RPGW_Caves_v2.1, Free-Top-Down-Pixel-Art-Cave-Objects et Free-Cursed-Land-… (Grotte du Minotaure)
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
    # planche en grille de 4096 px de large au plus : certains téléphones refusent les images plus larges (carré noir).
    # Phaser lit les cases ligne par ligne, de gauche à droite : les numéros d'images ne changent pas.
    cols = max(1, min(len(allf), 4096 // W)); rows = -(-len(allf) // cols)
    sheet = Image.new('RGBA', (W * cols, H * rows))
    for i, f in enumerate(allf): sheet.alpha_composite(f, ((i % cols) * W, (i // cols) * H))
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
enemy_kinds, projectiles, spell_fx, avatars = {}, {}, {}, {}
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
        'bear': (256, {'idle': (E('Bear', 'Bear_Idle.png'), 9, True), 'run': (E('Bear', 'Bear_Run.png'), 12, True), 'attack': (E('Bear', 'Bear_Attack.png'), 16, False)}, 0.62),
        'gnome': (192, {'idle': (E('Slingshot Gnome', 'Slingshot Gnome_Idle.png'), 9, True), 'run': (E('Slingshot Gnome', 'Slingshot Gnome_Run.png'), 12, True), 'attack': (E('Slingshot Gnome', 'Slingshot Gnome_Shoot.png'), 16, False)}, 1.0),
        'spider': (192, {'idle': (E('Spider', 'Spider_Idle.png'), 9, True), 'run': (E('Spider', 'Spider_Run.png'), 14, True), 'attack': (E('Spider', 'Spider_Attack.png'), 16, False)}, 0.9),
        'shark': (192, {'idle': (E('Harpoon Shark', 'Harpoon Shark_Idle.png'), 9, True), 'run': (E('Harpoon Shark', 'Harpoon Shark_Run.png'), 12, True), 'attack': (E('Harpoon Shark', 'Harpoon Shark_Throw.png'), 16, False)}, 1.0),
        'turtle': (320, {'idle': (E('Turtle', 'Turtle_Idle.png'), 9, True), 'run': (E('Turtle', 'Turtle_Walk.png'), 10, True), 'attack': (E('Turtle', 'Turtle_Attack.png'), 14, False)}, 0.9),
        'gnoll': (192, {'idle': (E('Gnoll', 'Gnoll_Idle.png'), 9, True), 'run': (E('Gnoll', 'Gnoll_Walk.png'), 12, True), 'attack': (E('Gnoll', 'Gnoll_Throw.png'), 16, False)}, 1.0),
    }
    # Grotte du Minotaure (Île aux Naufrageurs)
    enemies.update({
        'bat': (192, {'idle': (E('Giant Bat', 'Giant Bat_Idle.png'), 10, True), 'run': (E('Giant Bat', 'Giant Bat_Move.png'), 12, True), 'attack': (E('Giant Bat', 'Giant Bat_Attack.png'), 16, False)}, 0.9),
        'skull': (192, {'idle': (E('Skull', 'Skull_Idle.png'), 10, True), 'run': (E('Skull', 'Skull_Run.png'), 12, True), 'attack': (E('Skull', 'Skull_Attack.png'), 16, False)}, 0.95),
        'thief': (192, {'idle': (E('Thief', 'Thief_Idle.png'), 9, True), 'run': (E('Thief', 'Thief_Run.png'), 14, True), 'attack': (E('Thief', 'Thief_Attack.png'), 16, False)}, 1.0),
        'spear': (256, {'idle': (E('Spear Goblin', 'Spear Goblin_Idle.png'), 10, True), 'run': (E('Spear Goblin', 'Spear Goblin_Run.png'), 12, True), 'attack': (E('Spear Goblin', 'Spear Goblin_Attack Fast.png'), 16, False)}, 0.8),
        'torchgob': (192, {'idle': (E('Torch Goblin', 'Torch Goblin_Idle.png'), 9, True), 'run': (E('Torch Goblin', 'Torch Goblin_Run.png'), 12, True), 'attack': (E('Torch Goblin', 'Torch Goblin_Attack.png'), 16, False)}, 1.0),
        'imp': (192, {'idle': (E('Imp', 'Imp_Idle.png'), 10, True), 'run': (E('Imp', 'Imp_Move.png'), 12, True), 'attack': ([E('Imp', 'Imp_Attack_Start.png'), E('Imp', 'Imp_Attack_Loop.png'), E('Imp', 'Imp_Attack_End.png')], 18, False)}, 1.0),
        'paddleshark': (192, {'idle': (E('Paddle Shark', 'Paddle Shark_Idle.png'), 9, True), 'run': (E('Paddle Shark', 'Paddle Shark_Run.png'), 12, True), 'attack': (E('Paddle Shark', 'Paddle Shark_Attack.png'), 16, False)}, 1.0),
        'minotaur': (320, {'idle': (E('Minotaur', 'Minotaur_Idle.png'), 10, True), 'run': (E('Minotaur', 'Minotaur_Walk.png'), 10, True), 'attack': (E('Minotaur', 'Minotaur_Attack.png'), 16, False)}, 0.75),
    })
    # Slime (une seule image, dans le fichier Aseprite) et Mimique (seulement un portrait) : on les fait rebondir
    import tempfile
    from ase import read_ase
    gen = tempfile.mkdtemp()
    def bounce(img, size, name):
        base = Image.new('RGBA', (size, size)); base.alpha_composite(img.resize((size, size)) if img.size != (size, size) else img)
        b = base.getbbox(); body = base.crop(b)
        def squash(fy, fx=1.0, dy=0):
            fr = Image.new('RGBA', (size, size)); w, h = max(1, round(body.width * fx)), max(1, round(body.height * fy))
            fr.alpha_composite(body.resize((w, h), Image.NEAREST), (b[0] + (body.width - w) // 2, b[3] - h - dy)); return fr
        out = {}
        for a, seq in {'idle': [(1, 1), (0.96, 1.02), (0.92, 1.04), (0.96, 1.02)], 'run': [(1, 1), (1.06, 0.95, 6), (1.08, 0.94, 10), (1.04, 0.97, 4), (0.9, 1.06)],
                       'attack': [(0.85, 1.1), (1.12, 0.92, 8), (1.15, 0.9, 14), (1.0, 1.0, 4), (0.92, 1.05)]}.items():
            strip_im = Image.new('RGBA', (size * len(seq), size))
            for i, t in enumerate(seq): strip_im.alpha_composite(squash(t[0], t[1], t[2] if len(t) > 2 else 0), (i * size, 0))
            f = os.path.join(gen, f'{name}_{a}.png'); strip_im.save(f); out[a] = f
        return out
    sl = bounce(read_ase(E('Slime', 'Slime.aseprite'))[0][0][0], 192, 'slime')
    mm = bounce(Image.open(E('Mimic', 'Mimic_Avatar.png')).convert('RGBA'), 256, 'mimic')
    enemies['slime'] = (192, {'idle': (sl['idle'], 6, True), 'run': (sl['run'], 10, True), 'attack': (sl['attack'], 12, False)}, 0.9)
    enemies['mimic'] = (256, {'idle': (mm['idle'], 5, True), 'run': (mm['run'], 10, True), 'attack': (mm['attack'], 12, False)}, 0.55)
    for k, (size, anims, sc) in enemies.items(): unit(k, size, anims, sc, units)
    # portraits des monstres (bestiaire de l'encyclopédie)
    os.makedirs(os.path.join(DEST, 'avatars'), exist_ok=True)
    for k, folder in {'golem': 'Golem', 'troll': 'Troll', 'bombfish': 'Bomb Fish', 'bee': 'Bumblebee', 'lizard': 'Lizard', 'hexshaman': 'Hex Shaman',
                      'snake': 'Snake', 'bear': 'Bear', 'gnome': 'Slingshot Gnome', 'spider': 'Spider', 'shark': 'Harpoon Shark', 'gnoll': 'Gnoll', 'turtle': 'Turtle',
                      'bat': 'Giant Bat', 'slime': 'Slime', 'skull': 'Skull', 'thief': 'Thief', 'spear': 'Spear Goblin', 'torchgob': 'Torch Goblin', 'imp': 'Imp',
                      'paddleshark': 'Paddle Shark', 'minotaur': 'Minotaur_', 'mimic': 'Mimic'}.items():
        im = Image.open(E(folder.rstrip('_'), folder + '_Avatar.png')).convert('RGBA'); im = im.crop(im.getbbox())
        im.save(os.path.join(DEST, 'avatars', k + '.png')); avatars[k] = {'w': im.width, 'h': im.height}
    enemy_kinds = {'golem': 'golem', 'golem2': 'golem', 'w_golem': 'golem', 'toadking': 'troll', 'w_toad': 'troll',
                   'toad': 'bombfish', 'tadpole': 'bee', 'leech': 'lizard', 'witch': 'hexshaman', 'hydra': 'snake', 'w_turtle': 'turtle',
                   'gnome': 'gnome', 'spider': 'spider', 'shark': 'shark', 'gnoll': 'gnoll', 'bouf': 'bear', 'turtle': 'turtle',
                   'g_bat': 'bat', 'g_slime': 'slime', 'g_slimelet': 'slime', 'g_crane': 'skull', 'g_voleur': 'thief', 'g_lancier': 'spear', 'g_torche': 'torchgob',
                   'g_frondeur': 'gnome', 'g_diablotin': 'imp', 'g_capitaine': 'paddleshark', 'g_minotaure': 'minotaur', 'g_mimique': 'mimic'}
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
for k, idle, run in [('plain', 'Idle', 'Run'), ('hammer', 'Interact Hammer', 'Run Hammer'), ('axe', 'Interact Axe', 'Run Axe'), ('pick', 'Interact Pickaxe', 'Run Pickaxe'),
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
# Autel des Échos : le monastère noir
im = Image.open(os.path.join(SRC, 'Buildings', 'Black Buildings', 'Monastery.png')).convert('RGBA'); im = im.crop(im.getbbox())
im.save(os.path.join(DEST, 'buildings', 'monastery_black.png')); buildings['monastery_black'] = {'w': im.width, 'h': im.height}
# coffre et tableau des exploits : composés à partir du bois et du papier de l'interface du pack
from PIL import ImageDraw
def nine(path, cx, cy, W, H):
    src = Image.open(path).convert('RGBA'); out = Image.new('RGBA', (W, H))
    (x0, x1), (x2, x3), (x4, x5) = cx; (y0, y1), (y2, y3), (y4, y5) = cy
    lw, rw, th, bh = x1 - x0, x5 - x4, y1 - y0, y5 - y4
    cols = [(x0, x1, 0, lw), (x2, x3, lw, W - rw), (x4, x5, W - rw, W)]
    rows = [(y0, y1, 0, th), (y2, y3, th, H - bh), (y4, y5, H - bh, H)]
    for (sx0, sx1, dx0, dx1) in cols:
        for (sy0, sy1, dy0, dy1) in rows:
            piece = src.crop((sx0, sy0, sx1, sy1)); w, h = dx1 - dx0, dy1 - dy0
            if w <= 0 or h <= 0: continue
            # bords et centre : on répète la pièce (pas d'étirement)
            for yy in range(dy0, dy1, piece.height):
                for xx in range(dx0, dx1, piece.width):
                    p = piece.crop((0, 0, min(piece.width, dx1 - xx), min(piece.height, dy1 - yy))); out.alpha_composite(p, (xx, yy))
    return out
half = lambda im: im.resize((im.width // 2, im.height // 2), Image.NEAREST)
WT = SRC + '/UI Elements/UI Elements/Wood Table/WoodTable.png'; PP = SRC + '/UI Elements/UI Elements/Papers/RegularPaper.png'
WCX, WCY = [(44, 128), (192, 256), (320, 404)], [(43, 128), (192, 256), (320, 423)]
PCX, PCY = [(12, 64), (128, 192), (256, 308)], [(20, 64), (128, 192), (256, 301)]
# coffre : caisse cerclée de métal, vue de dessus, avec une pièce d'or posée dessus
box = half(nine(WT, WCX, WCY, 200, 196))
chest = Image.new('RGBA', (box.width + 8, box.height + 10)); d = ImageDraw.Draw(chest)
d.ellipse((2, box.height - 14, box.width + 6, box.height + 8), fill=(0, 0, 0, 70)); chest.alpha_composite(box, (4, 0))
coin = Image.open(SRC + '/UI Elements/UI Elements/Icons/Icon_03.png').convert('RGBA'); coin = coin.crop(coin.getbbox()).resize((30, 30), Image.NEAREST)
chest.alpha_composite(coin, (chest.width // 2 - 15, box.height // 2 - 22))
chest.save(os.path.join(DEST, 'buildings', 'coffre.png'))
# tableau des exploits : panneau de bois sur deux pieux, avec des affiches
panel = half(nine(WT, WCX, WCY, 260, 196))
W, H = panel.width + 8, panel.height + 46
board = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(board)
d.ellipse((10, H - 14, W - 10, H), fill=(0, 0, 0, 70))
for px in (22, W - 30):
    d.rectangle((px - 1, panel.height - 10, px + 9, H - 6), fill=(40, 26, 20, 255))
    d.rectangle((px + 1, panel.height - 10, px + 7, H - 8), fill=(122, 78, 48, 255))
    d.rectangle((px + 1, panel.height - 10, px + 2, H - 8), fill=(160, 108, 66, 255))
board.alpha_composite(panel, (4, 0))
for i, (x, y, w, h, ang) in enumerate(((14, 28, 8, 12, -6), (50, 23, 6, 8, 5), (86, 29, 8, 10, -3))):
    p = half(nine(PP, PCX, PCY, w * 2 + 52, h * 2 + 40)).rotate(ang, resample=Image.NEAREST, expand=True)
    dp = ImageDraw.Draw(p)
    for k in range(3): dp.rectangle((p.width // 2 - 9, 14 + k * 7, p.width // 2 + 9 - (k % 2) * 6, 15 + k * 7), fill=(120, 96, 80, 255))
    board.alpha_composite(p, (x, y))
    d.rectangle((x + p.width // 2 - 1, y + 3, x + p.width // 2 + 1, y + 5), fill=(200, 60, 50, 255))
board.save(os.path.join(DEST, 'buildings', 'exploits.png'))
for k, im in (('coffre', chest), ('exploits', board)): buildings[k] = {'w': im.width, 'h': im.height}
# maisons des villageois, de plusieurs couleurs
for col in ('Red', 'Yellow', 'Purple'):
    for h in ('House1', 'House2', 'House3'):
        k = f'{h.lower()}_{col.lower()}'
        im = Image.open(os.path.join(SRC, 'Buildings', f'{col} Buildings', h + '.png')).convert('RGBA'); im = im.crop(im.getbbox())
        im.save(os.path.join(DEST, 'buildings', k + '.png')); buildings[k] = {'w': im.width, 'h': im.height}
# bâtiment de chaque lieu du hameau (remplace celui de la version libre)
places = {'barracks': 'barracks', 'dummy': 'archery', 'alch': 'monastery', 'smith': 'barracks', 'pigeon': 'tower', 'chest': 'coffre', 'board': 'exploits', 'altar': 'monastery_black',
          'house:a': 'house1_red', 'house:b': 'house3_yellow', 'house:c': 'house2_purple', 'house:d': 'house1_yellow', 'house:e': 'house2_red', 'house:f': 'house3_purple'}
# quel type de combattant prend quelle image (remplace la correspondance par défaut du jeu)
kinds = {'lame': 'lancer_blue', 'tank': 'warrior2_blue', 'prie': 'monk_blue', 'arc': 'archer2_blue', **enemy_kinds}
# flèche de l'Archer (Free Pack) : tirs de l'Archer, pluie de flèches en cloche, flèche enflammée
os.makedirs(os.path.join(DEST, 'proj'), exist_ok=True)
arrow = Image.open(os.path.join(SRC, 'Units/Blue Units/Archer/Arrow.png')).convert('RGBA'); arrow.save(os.path.join(DEST, 'proj', 'arrow.png'))
projectiles['arrow'] = {'w': 64, 'h': 64, 'n': 1, 'fps': 1, 'scale': 0.8}
spell_fx.update({'shoot': {'p': 'arrow', 'rot': 0}, 'volley': {'p': 'arrow', 'rot': 0, 'arc': 1}, 'flame': {'p': 'arrow', 'rot': 0}})
cave = None
if len(sys.argv) > 7 and os.path.isdir(sys.argv[7]):
    from build_cave import build_cave
    cc = sys.argv[7]
    cave = build_cave(os.path.join(cc, 'RPGW_Caves_v2.1'), os.path.join(cc, 'Free-Top-Down-Pixel-Art-Cave-Objects'), os.path.join(cc, 'Free-Cursed-Land-Top-Down-Pixel-Art-Tileset'), DEST)
city = None
if LIMEZU:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from build_city import build as build_city
    city = build_city(LIMEZU, DEST)
# ------------------------------------------------------------------ catalogue complet de l'éditeur (tout le Free Pack, rangé par catégories)
catalog = []
def cat(k, t, c, sub, n, sc=None):
    catalog.append({'k': k, 't': t, 'cat': c, 'sub': sub, 'n': n, **({'s': sc} if sc else {})})
COLORS = {'Blue': ('blue', 'bleus', 'Bleu'), 'Yellow': ('yellow', 'jaunes', 'Jaune'), 'Purple': ('purple', 'violets', 'Violet'), 'Red': ('red', 'rouges', 'Rouge'), 'Black': ('black', 'noirs', 'Noir')}
CLS = [('warrior2', 'Guerrier'), ('lancer', 'Lancier'), ('archer2', 'Archer'), ('monk', 'Moine')]
for color, (c, pl, _) in COLORS.items():
    U = f'Units/{color} Units/'
    if c in ('red', 'black'):   # les autres couleurs existent déjà (héros)
        unit(f'monk_{c}', 192, {'idle': (U + 'Monk/Idle.png', 9, True), 'run': (U + 'Monk/Run.png', 12, True), 'attack': (U + 'Monk/Heal.png', 16, False)}, 1.0, units)
        unit(f'lancer_{c}', 320, {'idle': (U + 'Lancer/Lancer_Idle.png', 10, True), 'run': (U + 'Lancer/Lancer_Run.png', 12, True), 'attack': (U + 'Lancer/Lancer_Right_Attack.png', 12, False)}, 1.0, units)
        unit(f'warrior2_{c}', 192, {'idle': (U + 'Warrior/Warrior_Idle.png', 9, True), 'run': (U + 'Warrior/Warrior_Run.png', 12, True), 'attack': (U + 'Warrior/Warrior_Attack1.png', 14, False)}, 1.0, units)
        unit(f'archer2_{c}', 192, {'idle': (U + 'Archer/Archer_Idle.png', 9, True), 'run': (U + 'Archer/Archer_Run.png', 12, True), 'attack': (U + 'Archer/Archer_Shoot.png', 14, False)}, 1.0, units)
    for k, n in CLS: cat(f'{k}_{c}', 'unit', 'Personnages', f'Soldats {pl}', n)
    PWc = U + 'Pawn/Pawn_'
    for k, idle, run, n in [('plain', 'Idle', 'Run', 'Villageois'), ('hammer', 'Interact Hammer', 'Run Hammer', 'Au marteau'), ('axe', 'Interact Axe', 'Run Axe', 'Bûcheron'),
                            ('pick', 'Interact Pickaxe', 'Run Pickaxe', 'Mineur'), ('knife', 'Interact Knife', 'Run Knife', 'Au couteau'), ('wood', 'Idle Wood', 'Run Wood', 'Porteur de bois'),
                            ('meat', 'Idle Meat', 'Run Meat', 'Porteur de viande'), ('gold', 'Idle Gold', 'Run Gold', "Porteur d'or")]:
        key = f'pawn_{k}' if c == 'blue' else f'pawn_{k}_{c}'
        if key not in units: unit(key, 192, {'idle': (PWc + idle + '.png', 10, True), 'run': (PWc + run + '.png', 12, True)}, 0.9, units)
        cat(key, 'unit', 'Personnages', f'Villageois {pl}', n)
unit('sheep2', 128, {'idle': (T + 'Resources/Meat/Sheep/Sheep_Idle.png', 8, True), 'run': (T + 'Resources/Meat/Sheep/Sheep_Move.png', 10, True)}, 0.9, units)
for k, n in [('sheep', 'Mouton (ancien)'), ('sheep2', 'Mouton'), ('pig', 'Cochon'), ('bear', 'Ours')]: cat(k, 'unit', 'Personnages', 'Animaux', n)
for k, n in [('torch_red', 'Gobelin'), ('torch_purple', 'Gobelin violet'), ('tnt_red', 'Gobelin dynamiteur')]: cat(k, 'unit', 'Personnages', 'Gobelins', n)
def deco_img(k, im, fw=None, fps=0):
    im.save(os.path.join(DEST, 'deco', k + '.png')); fw = fw or im.width
    deco[k] = {'w': fw, 'h': im.height, 'n': im.width // fw, 'fps': fps}
MODELS = [('Castle', 'Château'), ('Barracks', 'Caserne'), ('Archery', 'Archerie'), ('Monastery', 'Monastère'), ('Tower', 'Tour'), ('House1', 'Maison 1'), ('House2', 'Maison 2'), ('House3', 'Maison 3')]
for color, (c, _, adj) in COLORS.items():
    for f, n in MODELS:
        im = Image.open(os.path.join(SRC, 'Buildings', f'{color} Buildings', f + '.png')).convert('RGBA'); im = im.crop(im.getbbox())
        deco_img(f'bld_{c}_{f.lower()}', im); cat(f'bld_{c}_{f.lower()}', 'img', 'Bâtiments', adj, n, 0.7)
for i in range(1, 5):
    deco_strip(f'rock{i}', T + f'Decorations/Rocks/Rock{i}.png', 999); cat(f'rock{i}', 'img', 'Nature', 'Rochers', f'Rocher {i}', 0.8)
    deco_strip(f'wrock{i}', T + f'Decorations/Rocks in the Water/Water Rocks_0{i}.png', 64, 8); cat(f'wrock{i}', 'img', 'Nature', "Rochers dans l'eau", f"Rocher dans l'eau {i}", 1)
    deco_strip(f'tree{i}', T + f'Resources/Wood/Trees/Tree{i}.png', 192, 6); cat(f'tree{i}', 'img', 'Nature', 'Arbres', f'Arbre {i}', 0.75)
    deco_strip(f'stump{i}', T + f'Resources/Wood/Trees/Stump {i}.png', 999); cat(f'stump{i}', 'img', 'Nature', 'Arbres', f'Souche {i}', 0.32)
    deco_strip(f'tool{i}', T + f'Resources/Tools/Tool_0{i}.png', 999); cat(f'tool{i}', 'img', 'Ressources', 'Outils', f'Outil {i}', 0.6)
    cat(f'bush{i}', 'img', 'Nature', 'Buissons', ['Buisson', 'Petit buisson', 'Fougères', 'Herbes hautes'][i - 1], 0.6)
for i in range(1, 7): deco_strip(f'goldst{i}', T + f'Resources/Gold/Gold Stones/Gold Stone {i}.png', 999); cat(f'goldst{i}', 'img', 'Ressources', 'Or', f"Pierre d'or {i}", 0.5)
deco_strip('goldpile', T + 'Resources/Gold/Gold Resource/Gold_Resource.png', 999); cat('goldpile', 'img', 'Ressources', 'Or', "Tas d'or", 0.5)
cat('gold', 'img', 'Ressources', 'Or', "Filon d'or", 0.5)
cat('woodpile', 'img', 'Ressources', 'Bois et viande', 'Bûches', 0.6); cat('meatpile', 'img', 'Ressources', 'Bois et viande', 'Viande', 0.6)
cat('stump', 'img', 'Nature', 'Arbres', 'Souche', 0.32)
for i in range(1, 9): deco_strip(f'cloud{i}', T + f'Decorations/Clouds/Clouds_0{i}.png', 999); cat(f'cloud{i}', 'img', 'Ciel', 'Nuages', f'Nuage {i}', 0.6)
deco_strip('duck', T + 'Decorations/Rubber Duck/Rubber duck.png', 32, 6); cat('duck', 'img', 'Divers', 'Divers', 'Canard en caoutchouc', 1)
FX = 'Particle FX/'
for k, f, fh, fps, n in [('fire1', 'Fire_01', 64, 10, 'Feu 1'), ('fire2', 'Fire_02', 64, 10, 'Feu 2'), ('fire3', 'Fire_03', 64, 10, 'Feu 3'),
                         ('dust1', 'Dust_01', 64, 10, 'Poussière 1'), ('dust2', 'Dust_02', 64, 10, 'Poussière 2'),
                         ('boom1', 'Explosion_01', 192, 12, 'Explosion 1'), ('boom2', 'Explosion_02', 192, 12, 'Explosion 2'), ('splash', 'Water Splash', 192, 12, 'Éclaboussure')]:
    deco_strip(k, FX + f + '.png', fh, fps); cat(k, 'img', 'Effets', 'Feux' if k.startswith('fire') else 'Autres effets', n, 0.8)
if ENEMY:
    cat('fence', 'img', 'Divers', 'Divers', 'Enclos', 0.75); cat('fishhut', 'img', 'Bâtiments', 'Autres', 'Cabane de pêcheur', 0.55); cat('deadtree', 'img', 'Nature', 'Arbres', 'Arbre creux', 0.42)

arena = None
if INTERIORS and GOTHIC:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from build_floor2 import build_arena, build_folk, build_gothic
    gu, gk, ga = build_gothic(GOTHIC, DEST); units.update(gu); kinds.update(gk); avatars.update(ga)
    import build_floor2
    build_floor2.LEGACY = os.path.normpath(os.path.join(GOTHIC, '..', '..'))
    ru, rk, ra = build_floor2.build_robots(build_floor2.LEGACY, DEST); units.update(ru); kinds.update(rk); avatars.update(ra)
    from build_adventurer import build_adventurers
    au, aa = build_adventurers(os.environ.get('ADVENTURER', '/home/claude/adv'), DEST); units.update(au); avatars.update(aa)
    fu, fk, fa = build_folk(os.path.join(INTERIORS, '..', '..', '2_Characters', 'Character_Generator'), DEST); units.update(fu); kinds.update(fk); avatars.update(fa)
    arena = build_arena(INTERIORS, DEST)
json.dump({'units': units, 'kinds': kinds, 'deco': deco, 'catalog': catalog, 'projectiles': projectiles, 'spellFx': spell_fx, 'buildings': buildings, 'places': places, 'avatars': avatars, 'credit': 'Tiny Swords (Pixel Frog) — version actuelle' + (' + Enemy Pack' if ENEMY else '') + (' + Modern Exteriors (LimeZu)' if LIMEZU else '') + (' + Modern Interiors (LimeZu) + Gothicvania (ansimuz)' if arena else ''), **({'city': city} if city else {}), **({'cave': cave} if cave else {}), **({'arena': arena} if arena else {})}, open(os.path.join(DEST, 'manifest.json'), 'w'), indent=1)
print('ok :', len(units), 'personnages ->', DEST)
