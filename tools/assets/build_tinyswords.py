#!/usr/bin/env python3
"""Images « vue de dessus » à partir de Tiny Swords (Pixel Frog).

Ce script n'utilise que l'ancienne version du pack (« Update 010 », CC0), qui peut aller dans le dépôt public.
Source : TS_DIR (dossier « Tiny Swords (Update 010) » décompressé).
Usage : python3 tools/assets/build_tinyswords.py
"""
import json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'ts')
SRC = os.environ.get('TS_DIR', '/home/claude/ts/a9ce361c-Tiny_Swords/Tiny Swords (Update 010)')
L = lambda p: Image.open(os.path.join(SRC, p)).convert('RGBA')

def frames(img, size, row, n):
    return [img.crop((c * size, row * size, c * size + size, row * size + size)) for c in range(n)]

def unit(name, path, size, anims, scale=1.0, manifest=None):
    """anims : {nom: (ligne, nombre d'images, images par seconde, en boucle)}."""
    img = L(path); allf = []; spec = {}
    for a, (row, n, fps, loop) in anims.items():
        spec[a] = [len(allf), len(allf) + n - 1, fps, loop]; allf += frames(img, size, row, n)
    box = None
    for f in allf:
        b = f.getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    # cadrage commun symétrique autour du centre (pour que le retournement gauche/droite ne décale pas)
    cx = size // 2; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
    allf = [f.crop(box) for f in allf]; W, H = allf[0].size
    sheet = Image.new('RGBA', (W * len(allf), H))
    for i, f in enumerate(allf): sheet.alpha_composite(f, (i * W, 0))
    os.makedirs(f'{OUT}/units', exist_ok=True); sheet.save(f'{OUT}/units/{name}.png', optimize=False)
    b0 = allf[0].getbbox()
    manifest[name] = {'w': W, 'h': H, 'n': len(allf), 'foot': b0[3], 'top': b0[1], 'scale': scale, 'anims': spec}

def main():
    os.makedirs(OUT, exist_ok=True); units = {}
    K = 'Factions/Knights/Troops/'; G = 'Factions/Goblins/Troops/'
    std = lambda: {'idle': (0, 6, 9, True), 'run': (1, 6, 12, True), 'attack': (2, 6, 14, False)}
    unit('warrior_blue', K + 'Warrior/Blue/Warrior_Blue.png', 192, std(), 1.0, units)
    unit('warrior_yellow', K + 'Warrior/Yellow/Warrior_Yellow.png', 192, std(), 1.0, units)
    unit('warrior_purple', K + 'Warrior/Purple/Warrior_Purple.png', 192, std(), 1.0, units)
    unit('pawn_blue', K + 'Pawn/Blue/Pawn_Blue.png', 192, std(), 1.0, units)
    unit('archer_blue', K + 'Archer/Blue/Archer_Blue.png', 192, {'idle': (0, 6, 9, True), 'run': (1, 6, 12, True), 'attack': (2, 8, 14, False)}, 1.0, units)
    unit('torch_red', G + 'Torch/Red/Torch_Red.png', 192, {'idle': (0, 7, 9, True), 'run': (1, 6, 12, True), 'attack': (2, 6, 14, False)}, 1.0, units)
    unit('torch_purple', G + 'Torch/Purple/Torch_Purple.png', 192, {'idle': (0, 7, 9, True), 'run': (1, 6, 12, True), 'attack': (2, 6, 14, False)}, 1.0, units)
    unit('tnt_red', G + 'TNT/Red/TNT_Red.png', 192, {'idle': (0, 6, 9, True), 'run': (1, 6, 12, True), 'attack': (2, 7, 14, False)}, 1.0, units)
    unit('sheep', 'Resources/Sheep/HappySheep_All.png', 128, {'idle': (0, 8, 9, True), 'run': (1, 6, 12, True), 'attack': (1, 6, 14, False)}, 1.5, units)
    # décor : tuiles du sol (grille de 64), eau, arbre animé, petits décors
    os.makedirs(f'{OUT}', exist_ok=True)
    L('Terrain/Ground/Tilemap_Flat.png').save(f'{OUT}/flat.png')
    L('Terrain/Ground/Tilemap_Elevation.png').save(f'{OUT}/elevation.png')   # relief : plateaux, falaises, escaliers
    L('Terrain/Water/Water.png').save(f'{OUT}/water.png')
    L('Terrain/Water/Foam/Foam.png').save(f'{OUT}/foam.png')
    L('Resources/Trees/Tree.png').crop((0, 0, 768, 192)).save(f'{OUT}/tree.png')
    deco = Image.new('RGBA', (64 * 18, 64))
    for i in range(18): deco.alpha_composite(L(f'Deco/{i + 1:02d}.png'), (i * 64, 0))
    deco.save(f'{OUT}/deco.png')
    # bâtiments (une image chacun, coupée au plus juste)
    B = 'Factions/Knights/Buildings/'; GB = 'Factions/Goblins/Buildings/'
    blds = {'castle': B + 'Castle/Castle_Blue.png', 'house_purple': B + 'House/House_Purple.png', 'house_yellow': B + 'House/House_Yellow.png',
            'house_red': B + 'House/House_Red.png', 'tower_blue': B + 'Tower/Tower_Blue.png', 'goblin_house': GB + 'Wood_House/Goblin_House.png',
            'goblin_ruin': GB + 'Wood_Tower/Wood_Tower_Destroyed.png', 'gold': 'Resources/Resources/G_Idle.png', 'mine': 'Resources/Gold Mine/GoldMine_Active.png'}
    buildings = {}
    os.makedirs(f'{OUT}/buildings', exist_ok=True)
    for k, path in blds.items():
        im = L(path); im = im.crop(im.getbbox()); im.save(f'{OUT}/buildings/{k}.png'); buildings[k] = {'w': im.width, 'h': im.height}
    json.dump({'units': units, 'buildings': buildings}, open(os.path.join(HERE, '..', '..', 'src', 'game', 'ts.generated.json'), 'w'), indent=1)
    print('ok :', len(units), 'personnages')

if __name__ == '__main__': main()
