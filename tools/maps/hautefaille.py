"""Premier jet de la carte d'Hautefaille (étage 2) -> src/data/monde2.json.

    python3 tools/maps/hautefaille.py

Une case = 64 px = 2 x 2 tuiles LimeZu. Les tailles des bâtiments (en cases) suivent
tools/assets/build_city.py. Légende du sol : « . » trottoir, « = » route, « v » gazon.
"""
import json, os

N = 42
ROADS = {'h': [[18, 19], [31, 32]], 'v': [[12, 13], [28, 29]]}
rows = [['.'] * N for _ in range(N)]
for a, b in ROADS['h']:
    for y in range(a, b + 1): rows[y] = ['='] * N
for a, b in ROADS['v']:
    for y in range(N):
        for x in range(a, b + 1): rows[y][x] = '='
for y in range(34, 41):            # parc
    for x in range(15, 27): rows[y][x] = 'v'

blds, objs, props = [], [], []
def bld(k, x, y, w, h, **kw): blds.append({'k': k, 'x': x, 'y': y, 'w': w, 'h': h, **kw})
def obj(t, x, y, **kw): objs.append({'type': t, 'x': x, 'y': y, **kw})
def prop(k, x, y, cells=None): props.append({'k': k, 'x': x, 'y': y, **({'cells': cells} if cells else {})})

# --- nord : avenue des Âges
bld('immeuble2', 2, 1, 4, 7); bld('immeuble', 7, 1, 4, 7)
bld('caserne', 0, 9, 8, 8); obj('barracks', 4, 16)
bld('poste', 8, 10, 4, 7); obj('pigeon', 10, 16)
bld('musee', 14, 0, 13, 17); obj('portal', 20, 16, dg='musee')
bld('immeuble', 33, 0, 4, 7)
bld('ombretech', 31, 8, 10, 9); obj('locked', 36, 16, icon='🏢', n='Tour Ombretech', dg='ombretech')
# --- milieu : rue du Musée
bld('armurerie', 1, 21, 4, 9); obj('smith', 3, 29)
bld('pharmacie', 6, 23, 4, 7); obj('alch', 8, 29)
bld('fountain', 20, 23, 2, 3, p=True); obj('rift', 20, 25, fl=2)
bld('banque', 31, 21, 4, 9); obj('chest', 33, 29)
bld('mairie', 37, 22, 4, 8); obj('board', 39, 29)
prop('atm', 35.5, 29, [[35, 29]])
# --- sud
bld('gymnase', 2, 33, 4, 8)
bld('immeuble', 7, 34, 4, 7)
bld('chapelle', 36, 36, 3, 5); obj('altar', 37, 40)
# place de la Faille : arbres, bancs, réverbères
for x, y, t in [(15, 21, 1), (26, 21, 1), (15, 29, 2), (26, 29, 2)]: prop(f'tree{t}', x, y, [[x, y]])
for x in (17, 24): prop('bench', x, 29, [[x, 29]])
for x in (18, 23): prop('flowers', x, 22)
# parc : arbres, bancs, récoltes
for i, (x, y) in enumerate([(15, 34), (17, 34), (18, 35), (24, 35), (26, 34), (16, 39), (26, 38), (21, 40)]): prop(f'tree{1 + i % 5}', x, y, [[x, y]])
# mare au sud du parc, avec deux sources d'eau sur ses berges
prop('pond', 20.5, 39, [[x, y] for x in range(19, 23) for y in range(37, 40) if (x, y) not in ((19, 38), (22, 38))])   # les deux sources sont dans l'eau
prop('bench2', 20.5, 36, [[20, 36], [21, 36]])
for i, (k, x, y) in enumerate([('herbe', 16, 36), ('champi', 25, 36), ('fleur', 20, 34), ('bois', 23, 34), ('eau', 19, 38), ('eau', 22, 38)]):
    obj('node', x, y, kind=k, id=f'h2n{i}')
# rues : réverbères (jamais devant une porte), voitures et épaves (elles bloquent)
for x in (1, 7, 15, 25, 31, 39): prop('lamp', x, 17, [[x, 17]])
for x in (11, 15, 25, 30, 41): prop('lamp', x, 30, [[x, 30]])
for x in (0, 10): prop('lamp', x, 41, [[x, 41]])
prop('hydrant', 6, 17, [[6, 17]]); prop('trash', 41, 20, [[41, 20]])
prop('car_l1', 4.5, 18, [[4, 18], [5, 18]])
prop('car_l5', 23.5, 19, [[23, 19], [24, 19]])
prop('car_d3', 12, 26, [[12, 25], [12, 26]])
prop('car_l8', 37, 32, [[36, 32], [37, 32], [38, 32]])
prop('wreck1', 17.5, 32, [[17, 32], [18, 32]])
prop('wreck2', 29.5, 24, [[29, 24], [29, 23]])

data = {'version': 1, 'name': 'Hautefaille', 'size': N, 'spawn': [21, 27], 'rows': [''.join(r) for r in rows],
        'roads': ROADS, 'blds': blds, 'objs': objs, 'props': props}
out = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'data', 'monde2.json')
json.dump(data, open(out, 'w'), ensure_ascii=False, indent=1)
print('ok', len(blds), 'bâtiments', len(objs), 'lieux', len(props), 'décors')
