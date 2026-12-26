"""Images de la ville d'Hautefaille (étage 2), tirées du pack payant Modern Exteriors de LimeZu.

    python3 tools/assets/build_city.py "<dossier Modern_Exteriors_32x32>" <dépôt privé>

Écrit OUT/public/assets/private/city/ (bâtiments, décors, sol) et ajoute la clé « city »
au manifeste privé. Licence LimeZu : pas de redistribution, crédit obligatoire
(https://limezu.itch.io/modernexteriors). Ces images ne vont JAMAIS dans le dépôt public.

Échelle : la version 32x32 sans agrandissement. Une case du jeu (64 px) = 2 x 2 tuiles LimeZu,
ce qui donne aux bâtiments une taille réaliste à côté des héros Tiny Swords.
Chaque bâtiment est complété (transparent) jusqu'à un multiple de 64 px : son emprise en cases
est exacte (largeur centrée, hauteur complétée par le haut).
"""
import glob, json, os, sys
from PIL import Image, ImageDraw

def build(lime, dest):
    R = os.path.join(lime, 'ME_Theme_Sorter_32x32')
    def S(theme, name):
        found = sorted(glob.glob(os.path.join(R, theme + '*', '*' + name + '.png')))
        if not found: raise SystemExit(f'Introuvable : {theme} {name}')
        return Image.open(found[0]).convert('RGBA')
    MOD = '5_Floor_Modular'
    def modular(ground, floors=1, roof='Roof_1'):
        parts = [S(MOD, 'Floor_Modular_Building_32x32_' + roof)] + [S(MOD, 'Floor_Modular_Building_32x32_Middle_Floor_1')] * floors + [S(MOD, 'Floor_Modular_Building_32x32_' + ground)]
        im = Image.new('RGBA', (max(p.width for p in parts), sum(p.height for p in parts))); y = 0
        for p in parts: im.alpha_composite(p, (0, y)); y += p.height
        return im
    def pad(im):
        W, H = -(-im.width // 64) * 64, -(-im.height // 64) * 64
        out = Image.new('RGBA', (W, H)); out.alpha_composite(im, ((W - im.width) // 2, H - im.height)); return out

    ph = modular('Ground_Floor_Shop_1')
    d = ImageDraw.Draw(ph); cx, cy = ph.width // 2, ph.height - 118
    d.rectangle([cx - 22, cy - 7, cx + 22, cy + 7], fill=(40, 180, 90, 255)); d.rectangle([cx - 7, cy - 22, cx + 7, cy + 22], fill=(40, 180, 90, 255))
    d.rectangle([cx - 22, cy - 7, cx + 22, cy + 7], outline=(20, 90, 50, 255)); d.rectangle([cx - 7, cy - 22, cx + 7, cy + 22], outline=(20, 90, 50, 255))
    bank = modular('Ground_Floor_Shop_10', 2, 'Roof_2')
    blds = {
        'caserne': S('18_', 'Fire_Station_32x32_Building'),
        'poste': S('22_', '22_Post_Office_32x32_Building_1'),
        'musee': S('17_', 'Garden_32x32_Palace_Example_1'),
        'ombretech': S('16_', 'Office_32x32_Example_2'),
        'bureaux': S('16_', 'Office_32x32_Example_1'),
        'station': S('10_', 'Vehicles_32x32_Gas_Station_1'),
        'immeuble': modular('Ground_Floor_Shop_5'),
        'immeuble2': modular('Ground_Floor_Shop_15', 1, 'Roof_2'),
        'armurerie': modular('Ground_Floor_Gun_Store_1', 2, 'Roof_2'),
        'pharmacie': ph,
        'banque': bank,
        'mairie': S('13_', 'School_32x32_Clock_Tower_1'),
        'gymnase': modular('Ground_Floor_Gym_1'),
        'chapelle': S('19_', 'Graveyard_32x32_Grace_Chapel_With_Gate'),
    }
    P = 'City_Props_32x32_'
    props = {
        'lamp': S('3_', P + 'Street_Lamp_1'), 'bench': S('3_', P + 'Bench_1'), 'bench2': S('3_', P + 'Bench_2'),
        'hydrant': S('3_', P + 'Hydrant_1'), 'trash': S('3_', P + 'Blue_Closed_Trash_Can'), 'atm': S(MOD, 'Floor_Modular_Building_32x32_ATM_1'),
        'fountain': S('17_', 'Garden_32x32_Fountain_3_1'), 'wreck1': S('3_', P + 'Car_Wreck_1'), 'wreck2': S('3_', P + 'Car_Wreck_4'),
        'flowers': S('3_', P + 'Flower_Bush_1'), 'flowers2': S('3_', P + 'Flower_Bush_3'),
        **{f'tree{i}': S('3_', P + f'Tree_{i}') for i in range(1, 6)},
        'car_l1': S('10_', 'Vehicles_32x32_Car_Left_1'), 'car_l5': S('10_', 'Vehicles_32x32_Car_Left_5'), 'car_l8': S('10_', 'Vehicles_32x32_Car_Left_8'),
        'car_d3': S('10_', 'Vehicles_32x32_Car_Down_3'),
    }
    # sol : une case = 2 x 2 tuiles LimeZu
    sheet = Image.open(os.path.join(R, '2_City_Terrains_32x32.png')).convert('RGBA')
    T = lambda rel: Image.open(os.path.join(R, rel)).convert('RGBA')
    asph = [T(f'2_City_Terrains_Singles_32x32/ME_Singles_City_Terrains_32x32_Asphalt_1_Variation_{i}.png') for i in (24, 26, 21)]
    tiles = {'pave': [sheet.crop((320, 32, 352, 64))] * 4, 'road': [asph[0], asph[1], asph[0], asph[2]],
             'grass': [T('1_Terrains_and_Fences_Singles_32x32/ME_Singles_Terrains_and_Fences_32x32_Grass_1_10.png')] * 4}
    # mare du parc : 4 x 3 cases d'eau (8 x 6 tuiles), plus une berge d'une tuile tout autour qui déborde sur le gazon
    GW = lambda i: T(f'1_Terrains_and_Fences_Singles_32x32/ME_Singles_Terrains_and_Fences_32x32_Grass_Water_1_{i}.png')
    pond = Image.new('RGBA', (10 * 32, 8 * 32))
    for ty in range(8):
        for tx in range(10):
            top, bot, lef, rig = ty == 0, ty == 7, tx == 0, tx == 9
            i = (10 if top and lef else 11 if top and rig else 13 if bot and lef else 12 if bot and rig
                 else 6 if top else 2 if bot else 4 if lef else 8 if rig else 22)
            pond.alpha_composite(GW(i), (tx * 32, ty * 32))
    props['pond'] = pond
    ground = Image.new('RGBA', (64 * len(tiles), 64))
    for i, parts in enumerate(tiles.values()):
        for j, t in enumerate(parts): ground.alpha_composite(t, (i * 64 + (j % 2) * 32, (j // 2) * 32))

    out = os.path.join(dest, 'city'); os.makedirs(out, exist_ok=True)
    man = {'ground': list(tiles), 'buildings': {}, 'props': {}}
    ground.save(os.path.join(out, 'ground.png'))
    for k, im in blds.items():
        im = pad(im); im.save(os.path.join(out, f'b_{k}.png')); man['buildings'][k] = {'w': im.width, 'h': im.height}
    for k, im in props.items():
        im.save(os.path.join(out, f'p_{k}.png')); man['props'][k] = {'w': im.width, 'h': im.height}
    return man

if __name__ == '__main__':
    lime, repo = sys.argv[1], sys.argv[2]
    dest = os.path.join(repo, 'public/assets/private')
    city = build(lime, dest)
    mp = os.path.join(dest, 'manifest.json'); m = json.load(open(mp))
    m['city'] = city
    if 'LimeZu' not in m.get('credit', ''): m['credit'] = m.get('credit', '') + ' + Modern Exteriors (LimeZu)'
    json.dump(m, open(mp, 'w'), indent=1)
    print({k: (v['w'] // 64, v['h'] // 64) for k, v in city['buildings'].items()})
