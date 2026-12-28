"""Images de l'étage 2 hors ville : arènes du Musée (Modern Interiors de LimeZu, payant) et Échappés (Gothicvania, CC0).

Appelé par build_private.py (5e et 6e dossiers), ou seul :
    python3 tools/assets/build_floor2.py "<dossier 1_Interiors/32x32>" "<dossier Gothicvania/Characters>" <dépôt privé>

- Arènes : sols (une case de 64 px = 2 x 2 tuiles), murs (tuile de 32 x 64), objets et décors muraux, dans arena/.
  Licence LimeZu : pas de redistribution, crédit obligatoire. Jamais dans le dépôt public.
- Échappés : planches au format des personnages (units/), agrandies 2 fois au plus proche voisin
  (les sprites Gothicvania sont deux fois plus petits que Tiny Swords), tournés vers la droite.
"""
import glob, json, os, re, sys
from PIL import Image, ImageDraw

def natural(p): return [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', os.path.basename(p))]

# ------------------------------------------------------------------ Échappés
GOTHIC = {   # nom -> anims {anim: (dossier, fps, boucle)}, retourner (regarde à gauche à l'origine)
    'chevalier': ({'idle': ('Terrible Knight/Sprites/Idle', 6, True), 'run': ('Terrible Knight/Sprites/Run', 14, True), 'attack': ('Terrible Knight/Sprites/SwordSlash', 14, False)}, False),
    'corbeau': ({'idle': ('crow/Sprites/idle', 6, True), 'run': ('crow/Sprites/fly', 8, True), 'attack': ('crow/Sprites/front', 10, False)}, True),
    'spectre': ({'idle': ('Ghost-Files/Sprites/Idle', 8, True), 'run': ('Ghost-Files/Sprites/Chase', 8, True), 'attack': ('Ghost-Files/Sprites/Shriek', 10, False)}, False),
    'faucheur': ({'idle': ('death/Sprites/walk', 6, True), 'run': ('death/Sprites/walk', 10, True), 'attack': ('death/Sprites/No-lamp-walk', 14, False)}, False),
    'oeil': ({'idle': ('flying-eye-demon/Sprites', 10, True), 'run': ('flying-eye-demon/Sprites', 12, True), 'attack': ('flying-eye-demon/Sprites', 16, False)}, False),
    'molosse': ({'idle': ('Hell-Hound-Files/Sprites/Idle', 8, True), 'run': ('Hell-Hound-Files/Sprites/Run', 12, True), 'attack': ('Hell-Hound-Files/Sprites/Jump', 12, False)}, True),
    'garou': ({'idle': ('WereWolf/Sprites/Idle', 7, True), 'run': ('WereWolf/Sprites/run', 12, True), 'attack': ('WereWolf/Sprites/jump', 6, False)}, False),
    'dragon': ({'idle': ('Grotto-escape-2-boss-dragon/sprites/idle', 8, True), 'run': ('Grotto-escape-2-boss-dragon/sprites/idle', 10, True), 'attack': ('Grotto-escape-2-boss-dragon/sprites/breath', 12, False)}, True),
}
KIND_OF = {'m_chevalier': 'chevalier', 'm_corbeau': 'corbeau', 'm_spectre': 'spectre', 'm_faucheur': 'faucheur', 'm_oeil': 'oeil',
           'm_molosse': 'molosse', 'm_garou': 'garou', 'm_dragon': 'dragon'}

def build_gothic(chars, dest):
    units, avatars = {}, {}
    os.makedirs(os.path.join(dest, 'units'), exist_ok=True); os.makedirs(os.path.join(dest, 'avatars'), exist_ok=True)
    for name, (anims, flip) in GOTHIC.items():
        raw = {a: [Image.open(p).convert('RGBA') for p in sorted(glob.glob(os.path.join(chars, d, '*.png')), key=natural)] for a, (d, _, _) in anims.items()}
        W0 = max(f.width for fs in raw.values() for f in fs); H0 = max(f.height for fs in raw.values() for f in fs)
        frames, spec = [], {}
        for a, fs in raw.items():
            spec[a] = [len(frames), len(frames) + len(fs) - 1, anims[a][1], anims[a][2]]
            for f in fs:                       # même toile pour toutes les images : centrées, pieds en bas
                c = Image.new('RGBA', (W0, H0)); c.alpha_composite(f, ((W0 - f.width) // 2, H0 - f.height))
                if flip: c = c.transpose(Image.FLIP_LEFT_RIGHT)
                frames.append(c.resize((W0 * 2, H0 * 2), Image.NEAREST))
        box = None
        for f in frames:
            b = f.getbbox()
            if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
        cx = frames[0].width // 2; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
        frames = [f.crop(box) for f in frames]; W, H = frames[0].size
        cols = max(1, min(len(frames), 4096 // W)); rows = -(-len(frames) // cols)
        sheet = Image.new('RGBA', (W * cols, H * rows))
        for i, f in enumerate(frames): sheet.alpha_composite(f, ((i % cols) * W, (i // cols) * H))
        sheet.save(os.path.join(dest, 'units', f'{name}.png'))
        b0 = frames[0].getbbox()
        units[name] = {'w': W, 'h': H, 'n': len(frames), 'foot': b0[3], 'top': b0[1], 'scale': 1.0, 'anims': spec}
        av = frames[0].crop(b0); av = av.resize((av.width * 2, av.height * 2), Image.NEAREST) if av.width < 64 else av
        av.save(os.path.join(dest, 'avatars', name + '.png')); avatars[name] = {'w': av.width, 'h': av.height}
    return units, dict(KIND_OF), avatars

# ------------------------------------------------------------------ robots de la Tour Ombretech (ansimuz, CC0)
# anim -> (fichier, largeur d'une image ou None pour une image seule, fps, boucle[, nombre d'images gardées]) ;
# ces planches n'ont qu'une marche : à l'arrêt, on garde sa première image (sinon le robot « marche sur place ») ; k : agrandissement ; flip : regarde à gauche à l'origine
ROBOTS = {
    'entretien': ({'idle': ('TinyRPG/Characters/top-down-dungeon-enemy-robot/Spritesheets/robot-walk-side.png', 20, 1, True, 1),
                   'run': ('TinyRPG/Characters/top-down-dungeon-enemy-robot/Spritesheets/robot-walk-side.png', 20, 12, True),
                   'attack': ('TinyRPG/Characters/top-down-dungeon-enemy-robot/Spritesheets/robot-walk-front.png', 20, 12, False)}, 4, False),
    'agent': ({'idle': ('Warped/Characters/bipedal-Unit/spritesheet.png', 80, 1, True, 1), 'run': ('Warped/Characters/bipedal-Unit/spritesheet.png', 80, 12, True),
               'attack': ('Warped/Characters/bipedal-Unit/spritesheet.png', 80, 16, False)}, 2, False),
    'drone': ({'idle': ('TinyRPG/Characters/Battle Sprites/Mechanic/Drone.png', None, 1, True)}, 1, False),
    'oeil': ({'idle': ('TinyRPG/Characters/Battle Sprites/Mechanic/observer.png', None, 1, True)}, 1, False),
    'sentinelle': ({'idle': ('TinyRPG/Characters/Battle Sprites/Mechanic/Sentinel.png', None, 1, True)}, 1, False),
    'char': ({'idle': ('Warped/Characters/tank-unit/Spritesheet.png', 128, 1, True, 1), 'run': ('Warped/Characters/tank-unit/Spritesheet.png', 128, 12, True),
              'attack': ('Warped/Characters/tank-unit/Spritesheet.png', 128, 16, False)}, 2, False),
    'proto': ({'idle': ('TinyRPG/Characters/Battle Sprites/Mechanic/Metal-Slug.png', None, 1, True)}, 1, False),
    'meca': ({'idle': ('Warped/Characters/mech-unit/spritesheet/mech-unit.png', 96, 1, True, 1), 'run': ('Warped/Characters/mech-unit/spritesheet/mech-unit.png', 96, 12, True),
              'attack': ('Warped/Characters/mech-unit/spritesheet/mech-unit.png', 96, 16, False)}, 2, False),
    'aigle': ({'idle': ('TinyRPG/Characters/Battle Sprites/Mechanic/steel-eagle.png', None, 1, True)}, 1, False),
    'pdg': ({'idle': ('Warped/Characters/top-down-boss/PNG/spritesheets/boss.png', 192, 8, True), 'run': ('Warped/Characters/top-down-boss/PNG/spritesheets/boss.png', 192, 8, True),
             'attack': ('Warped/Characters/top-down-boss/PNG/spritesheets/boss.png', 192, 14, False)}, 1, False),
}
ROBOT_KIND = {f'o_{k}': k for k in ROBOTS}
# taille à l'écran (les dessins Warped sont plus grands que les autres personnages)
ROBOT_SCALE = {'agent': 0.8, 'char': 0.7, 'meca': 0.85, 'pdg': 0.8, 'drone': 0.8, 'sentinelle': 0.8, 'aigle': 0.9}

def build_robots(legacy, dest):
    units, avatars = {}, {}
    for name, (anims, k, flip) in ROBOTS.items():
        raw = {}
        for a, (f, w, fps, loop, *keep) in anims.items():
            im = Image.open(os.path.join(legacy, f)).convert('RGBA')
            raw[a] = [im] if w is None else [im.crop((i * w, 0, i * w + w, im.height)) for i in range(im.width // w)]
            if keep: raw[a] = raw[a][:keep[0]]
        for a in ('run', 'attack'):            # images seules : le même dessin pour tout
            if a not in raw: raw[a] = raw['idle']; anims = {**anims, a: (None, None, 1, a != 'attack')}
        W0 = max(f.width for fs in raw.values() for f in fs); H0 = max(f.height for fs in raw.values() for f in fs)
        frames, spec = [], {}
        for a, fs in raw.items():
            spec[a] = [len(frames), len(frames) + len(fs) - 1, anims[a][2], anims[a][3]]
            for f in fs:
                c = Image.new('RGBA', (W0, H0)); c.alpha_composite(f, ((W0 - f.width) // 2, H0 - f.height))
                if flip: c = c.transpose(Image.FLIP_LEFT_RIGHT)
                frames.append(c.resize((W0 * k, H0 * k), Image.NEAREST))
        box = None
        for f in frames:
            b = f.getbbox()
            if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
        cx = frames[0].width // 2; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
        frames = [f.crop(box) for f in frames]; W, H = frames[0].size
        cols = max(1, min(len(frames), 4096 // W)); rows = -(-len(frames) // cols)
        sheet = Image.new('RGBA', (W * cols, H * rows))
        for i, f in enumerate(frames): sheet.alpha_composite(f, ((i % cols) * W, (i // cols) * H))
        sheet.save(os.path.join(dest, 'units', f'r_{name}.png'))
        b0 = frames[0].getbbox()
        units['r_' + name] = {'w': W, 'h': H, 'n': len(frames), 'foot': b0[3], 'top': b0[1], 'scale': ROBOT_SCALE.get(name, 1.0), 'anims': spec}
        av = frames[0].crop(b0); av = av.resize((av.width * 2, av.height * 2), Image.NEAREST) if av.width < 64 else av
        av.save(os.path.join(dest, 'avatars', 'r_' + name + '.png')); avatars['r_' + name] = {'w': av.width, 'h': av.height}
    return units, {kk: 'r_' + v for kk, v in ROBOT_KIND.items()}, avatars

# ------------------------------------------------------------------ compagnons d'Hautefaille
# Composés avec le générateur de personnages de Modern Interiors (LimeZu, payant : dépôt privé seulement).
# Planche du générateur : cases de 32 x 64 ; chaque ligne d'animation donne la droite, le dos, la gauche, puis la face.
FOLK = {
    'mara': (['Bodies/32x32/Body_32x32_03.png', 'Eyes/32x32/Eyes_32x32_02.png', 'Outfits/32x32/Outfit_16_32x32_01.png',
              'Hairstyles/32x32/Hairstyle_11_32x32_04.png', 'Accessories/32x32/Accessory_14_Gloves_32x32_01.png'],
             {'idle': (1, 0, 6, 6, True), 'run': (2, 0, 6, 12, True), 'attack': (14, 0, 6, 14, False)}),
    'kowal': (['Bodies/32x32/Body_32x32_01.png', 'Eyes/32x32/Eyes_32x32_01.png', 'Outfits/32x32/Outfit_14_32x32_01.png',
               'Hairstyles/32x32/Hairstyle_01_32x32_05.png', 'Accessories/32x32/Accessory_06_Policeman_Hat_32x32_01.png',
               'Accessories/32x32/Accessory_12_Mustache_32x32_01.png'],
              {'idle': (17, 0, 6, 6, True), 'run': (2, 0, 6, 12, True), 'attack': (18, 0, 3, 8, False)}),
    'ines': (['Bodies/32x32/Body_32x32_05.png', 'Eyes/32x32/Eyes_32x32_03.png', 'Outfits/32x32/Outfit_08_32x32_01.png',
              'Hairstyles/32x32/Hairstyle_09_32x32_02.png', 'Accessories/32x32/Accessory_15_Glasses_32x32_01.png'],
             {'idle': (1, 0, 6, 6, True), 'run': (2, 0, 6, 12, True), 'attack': (15, 0, 12, 18, False)}),
}
FOLK_KIND = {'inge': 'mara', 'tireur': 'kowal', 'medecin': 'ines'}

def build_folk(generator, dest):
    """Les trois recrues d'Hautefaille, au format des personnages (units/), agrandies 2 fois au plus proche voisin."""
    units, avatars = {}, {}
    os.makedirs(os.path.join(dest, 'units'), exist_ok=True); os.makedirs(os.path.join(dest, 'avatars'), exist_ok=True)
    for name, (layers, anims) in FOLK.items():
        ls = [Image.open(os.path.join(generator, l)).convert('RGBA') for l in layers]
        src = Image.new('RGBA', (max(l.width for l in ls), max(l.height for l in ls)))
        for l in ls: src.alpha_composite(l)
        frames, spec = [], {}
        for a, (row, c0, n, fps, loop) in anims.items():
            spec[a] = [len(frames), len(frames) + n - 1, fps, loop]
            for c in range(c0, c0 + n):
                frames.append(src.crop((c * 32, row * 64, c * 32 + 32, row * 64 + 64)).resize((64, 128), Image.NEAREST))
        box = None
        for f in frames:
            b = f.getbbox()
            if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
        cx = 32; half = max(cx - box[0], box[2] - cx); box = (cx - half, box[1], cx + half, box[3])
        frames = [f.crop(box) for f in frames]; W, H = frames[0].size
        sheet = Image.new('RGBA', (W * len(frames), H))
        for i, f in enumerate(frames): sheet.alpha_composite(f, (i * W, 0))
        sheet.save(os.path.join(dest, 'units', f'{name}.png'))
        b0 = frames[0].getbbox()
        units[name] = {'w': W, 'h': H, 'n': len(frames), 'foot': b0[3], 'top': b0[1], 'scale': 1.0, 'anims': spec}
        # portrait : la face (4e direction) de l'image de repos
        face = src.crop((18 * 32, 64, 19 * 32, 128)); fb = face.getbbox(); av = face.crop(fb).resize(((fb[2] - fb[0]) * 2, (fb[3] - fb[1]) * 2), Image.NEAREST)
        av.save(os.path.join(dest, 'avatars', name + '.png')); avatars[name] = {'w': av.width, 'h': av.height}
    return units, dict(FOLK_KIND), avatars

# ------------------------------------------------------------------ arènes du Musée
FLOORS = {'hall': (1, 0), 'galerie': (1, 5), 'antiques': (1, 14), 'jardin': (0, 2), 'fossiles': (2, 13), 'reserves': (1, 9), 'rotonde': (2, 13), 'tapis': (2, 6)}
WALLS = {'hall': (0, 3), 'galerie': (2, 1), 'antiques': (0, 8), 'jardin': (2, 12), 'fossiles': (2, 5), 'reserves': (1, 10), 'rotonde': (1, 4)}
MU = {'guichet': 1, 'guichet2': 2, 'tourniquet': 19, 'plante': 197, 'plante2': 196, 'banc': 36, 'poteau': 74,
      'vase1': 56, 'vase2': 59, 'vase3': 61, 'vase4': 63, 'statue1': 256, 'statue2': 258, 'statue3': 260, 'statue4': 261,
      'statuette1': 263, 'statuette2': 265, 'colonne': 146, 'colonne_h': 143, 'pilier': 143, 'urne1': 67, 'urne2': 68,
      'massif1': 203, 'massif2': 204, 'massif3': 205, 'massif4': 206, 'vitrine_ins1': 183, 'vitrine_ins2': 184,
      'squelette1': 368, 'squelette2': 367, 'tricera': 360, 'fossiles1': 342, 'fossiles2': 345, 'petit_sq': 354,
      'vitrine_vide1': 309, 'vitrine_vide2': 311,
      'affiche1': 32, 'affiche2': 33, 'affiche3': 34, 'affiche4': 35,
      'tableau1': 110, 'tableau2': 94, 'tableau3': 118, 'tableau4': 96, 'tableau5': 109, 'tableau6': 93, 'tableau7': 119, 'tableau8': 121,
      'papillons1': 164, 'papillons2': 165, 'papillons3': 178, 'papillons4': 166, 'papillons5': 167, 'insectes': 188,
      'panorama1': 362, 'panorama2': 363}
CO = {'o_table': 1, 'o_table2': 6, 'o_bureau': 25, 'o_bureau2': 26, 'o_bureau3': 27, 'o_pupitre': 29, 'o_pupitre2': 31, 'o_chaise': 37, 'o_chaise2': 38,
      'o_borne': 41, 'o_frigo': 43, 'o_lutrin': 45, 'o_extincteur': 59, 'o_drapeau': 61, 'o_drapeau2': 63, 'o_portrait': 55, 'o_ecran': 66, 'o_ecran2': 67}
TV = {'o_camera': 1, 'o_camera2': 2, 'o_projo': 8, 'o_projo2': 9, 'o_fauteuil': 29, 'o_fauteuil2': 30, 'o_moniteur': 42, 'o_moniteur2': 43, 'o_fond_vert': 24}
O_FLOORS = {'o_accueil': (0, 0), 'o_openspace': (2, 7), 'o_conseil': (1, 5), 'o_serveurs': (2, 13), 'o_labo': (2, 15), 'o_ascenseur': (1, 16), 'o_studio': (0, 17), 'o_moquette': (2, 4), 'o_tapis_bleu': (2, 14)}
O_WALLS = {'o_accueil': (1, 15), 'o_openspace': (0, 4), 'o_conseil': (1, 9), 'o_serveurs': (0, 17), 'o_labo': (0, 2), 'o_ascenseur': (1, 15), 'o_studio': (0, 17)}

def rack(lit=(90, 255, 140)):
    im = Image.new('RGBA', (32, 64)); d = ImageDraw.Draw(im)
    d.rectangle([2, 4, 29, 63], fill=(30, 34, 44, 255), outline=(12, 14, 20, 255), width=2)
    for i, y in enumerate(range(10, 60, 7)):
        d.rectangle([6, y, 25, y + 4], fill=(48, 54, 70, 255)); d.point([(9, y + 2), (12, y + 2)], fill=lit + (255,))
        d.point([(22, y + 2)], fill=(255, 90, 90, 255) if i % 3 else (90, 200, 255, 255))
    return im

def lift():
    im = Image.new('RGBA', (64, 96)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 63, 95], fill=(120, 126, 140, 255), outline=(60, 64, 76, 255), width=3)
    d.rectangle([6, 14, 57, 95], fill=(170, 176, 190, 255)); d.line([32, 14, 32, 95], fill=(90, 94, 106, 255), width=2)
    d.rectangle([22, 3, 42, 10], fill=(20, 20, 26, 255)); d.text((26, 1), '5', fill=(255, 120, 60, 255)); return im

BA = {'caisse': 64, 'caisse2': 65, 'caisse3': 66, 'carton1': 42, 'carton2': 40, 'drap1': 48, 'drap2': 46}

def window():
    im = Image.new('RGBA', (64, 80)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 63, 79], fill=(26, 34, 64, 255), outline=(30, 26, 30, 255), width=4)
    d.line([32, 0, 32, 79], fill=(30, 26, 30, 255), width=4); d.line([0, 38, 63, 38], fill=(30, 26, 30, 255), width=4)
    d.ellipse([38, 8, 54, 24], fill=(225, 232, 255, 255)); return im

LEGACY = None   # dossier « Legacy Collection/Assets » (cuves du labo), donné par build_private

def build_arena(interiors, dest):
    RB = os.path.join(interiors, 'Room_Bulder_subfiles_32x32')
    FL = Image.open(os.path.join(RB, 'Room_Builder_Floors_32x32.png')).convert('RGBA')
    WA = Image.open(os.path.join(RB, 'Room_Builder_Walls_32x32.png')).convert('RGBA')
    S = os.path.join(interiors, 'Theme_Sorter_Singles_32x32')
    out = os.path.join(dest, 'arena'); os.makedirs(out, exist_ok=True)
    man = {'floors': {}, 'walls': {}, 'props': {}}
    for k, (c, r) in FLOORS.items():
        FL.crop((c * 128 + 32, 64 + r * 64, c * 128 + 96, 128 + r * 64)).save(os.path.join(out, f'f_{k}.png')); man['floors'][k] = 1
    for k, (g, r) in WALLS.items():
        WA.crop((g * 352 + 32, r * 64, g * 352 + 64, r * 64 + 64)).save(os.path.join(out, f'w_{k}.png')); man['walls'][k] = 1
    items = {k: Image.open(os.path.join(S, '22_Museum_Singles_32x32', f'Museum_Singles_32x32_{n}.png')).convert('RGBA') for k, n in MU.items()}
    items.update({k: Image.open(os.path.join(S, '14_Basement_Singles_32x32', f'Basement_Singles_32x32_{n}.png')).convert('RGBA') for k, n in BA.items()})
    items['fenetre'] = window()
    for k, (c, r) in O_FLOORS.items():
        FL.crop((c * 128 + 32, 64 + r * 64, c * 128 + 96, 128 + r * 64)).save(os.path.join(out, f'f_{k}.png')); man['floors'][k] = 1
    for k, (g, r) in O_WALLS.items():
        WA.crop((g * 352 + 32, r * 64, g * 352 + 64, r * 64 + 64)).save(os.path.join(out, f'w_{k}.png')); man['walls'][k] = 1
    items.update({k: Image.open(os.path.join(S, '13_Conference_Hall_Singles_32x32', f'Conference_Hall_Singles_32x32_{n}.png')).convert('RGBA') for k, n in CO.items()})
    items.update({k: Image.open(os.path.join(S, '23_Television_and_Film_Studio_SIngles_32x32', f'Television_and_FIlm_Studio_Singles_32x32_{n}.png')).convert('RGBA') for k, n in TV.items()})
    items['o_baie'] = rack(); items['o_baie2'] = rack((90, 200, 255)); items['o_ascenseur'] = lift()
    if LEGACY:
        for i in (1, 2, 3):
            t = Image.open(os.path.join(LEGACY, f'Warped/Environments/Scifi lab Files/layers/Props/tank-{i}.png')).convert('RGBA')
            items[f'o_cuve{i}'] = t.resize((32, round(t.height * 32 / t.width)), Image.NEAREST)
    for k, im in items.items():
        im.save(os.path.join(out, f'p_{k}.png')); man['props'][k] = {'w': im.width, 'h': im.height}
    return man

if __name__ == '__main__':
    interiors, chars, repo = sys.argv[1], sys.argv[2], sys.argv[3]
    dest = os.path.join(repo, 'public/assets/private')
    mp = os.path.join(dest, 'manifest.json'); m = json.load(open(mp))
    u, k, a = build_gothic(chars, dest)
    m['units'].update(u); m['kinds'].update(k); m['avatars'].update(a)
    u, k, a = build_folk(os.path.join(interiors, '..', '..', '2_Characters', 'Character_Generator'), dest)
    m['units'].update(u); m['kinds'].update(k); m['avatars'].update(a)
    m['arena'] = build_arena(interiors, dest)
    if 'Interiors' not in m.get('credit', ''): m['credit'] += ' + Modern Interiors (LimeZu) + Gothicvania (ansimuz)'
    json.dump(m, open(mp, 'w'), indent=1)
    print('ok :', len(u), 'Échappés,', len(m['arena']['props']), "objets d'arène")
