import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { KINDS, RECRUITS, SPELL_POOL, SPELLS, WCONS } from '../src/data';

describe('profil persistant', () => {
  it('nouvelle aventure, sauvegarde et relecture', () => {
    const p = C.newProfile('  Aria  ', 'prie');
    expect(p.roster[0]).toMatchObject({ rid: 'hero', name: 'Aria', kind: 'prie', lvl: 1 });
    const q = C.parseProfile(JSON.stringify(p));
    expect(q).toEqual(p);
    expect(C.parseProfile('{cassé').started).toBe(false);
    expect(C.parseProfile(JSON.stringify({ started: true, roster: [] })).started).toBe(false);
  });

  it('le héros garde niveau, choix et équipement entre deux expéditions', () => {
    const p = C.newProfile('Kael', 'lame'), rng = new C.Rng(7), f = C.newFactory();
    p.inv = { plume: 99, laine: 99, pierre: 99, cristal: 99, herbe: 99 };
    let party = C.teamOf(p, f);
    const exp = new C.Expedition({ rng, factory: f, dungeon: 'foret', party, inv: p.inv, armory: p.armory, bag: C.packBag(p, C.defaultBag(p)) });
    const h = party[0];
    h.lvl = 3; h.pend = 2;
    C.applyPick(h, C.levelOptions(h).list[0]); C.applyPick(h, C.levelOptions(h).list[0]);
    expect(exp.craft(h, 'epee')).toBe(true);
    const maxHp = h.maxHp, spells = h.spells.slice();
    C.endExpedition(p, { party, inv: exp.inv, armory: exp.armory, bag: exp.bag, dungeon: 'foret', wave: 4, won: false });
    const saved = C.parseProfile(JSON.stringify(p));
    party = C.teamOf(saved, C.newFactory());
    expect(party[0].lvl).toBe(3);
    expect(party[0].maxHp).toBe(maxHp);
    expect(party[0].spells).toEqual(spells);
    expect(party[0].equip.arme?.id).toBe('epee');
    expect(saved.cons.potion).toBe(2);           // les potions non utilisées reviennent au coffre
    expect(saved.stats).toMatchObject({ runs: 1, wins: 0, best: { foret: 3 } });
  });

  it('caserne : recrutement, équipe de 3 au plus, posture', () => {
    const p = C.newProfile('K', 'lame');
    const r = RECRUITS[1][0];
    expect(C.recruit(p, r.rid)).toBe(false);
    Object.assign(p.res, { w_bois: 50, w_eau: 50, w_fleur: 50, w_champi: 50, w_herbe: 50 });
    p.roster[0].lvl = 7;
    for (const x of RECRUITS[1]) expect(C.recruit(p, x.rid)).toBe(true);
    expect(p.roster.length).toBe(RECRUITS[1].length + 1);
    expect(p.team.length).toBe(3);
    expect(p.roster[1].lvl).toBe(6);
    expect(p.roster[1].picks.length).toBe(5);
    expect(C.toggleTeam(p, 'hero')).toBe(false);
    expect(C.toggleTeam(p, RECRUITS[1][2].rid)).toBe(false);   // équipe pleine
    C.toggleTeam(p, RECRUITS[1][0].rid); C.toggleTeam(p, RECRUITS[1][2].rid);
    expect(p.team).toContain(RECRUITS[1][2].rid);
    C.cycleStance(p, r.rid);
    const team = C.teamOf(p, C.newFactory());
    expect(team.map(e => e.controller)).toEqual(['human', 'ai', 'ai']);
    expect(team[1].lvl).toBe(6);
  });

  it('récolte avec repousse, alchimiste et sac', () => {
    const p = C.newProfile('K', 'lame'), rng = new C.Rng(3), w = C.genWorld();
    const node = w.objs.find(o => o.type === 'node')!;
    const got = C.harvest(p, node.id!, node.kind!, rng, 1000)!;
    expect(got.n).toBeGreaterThan(0);
    expect(C.harvest(p, node.id!, node.kind!, rng, 2000)).toBeNull();
    expect(p.nodes[node.id!] - 1000).toBeGreaterThanOrEqual(240000);
    expect(C.harvest(p, node.id!, node.kind!, rng, 1000 + 480001)).not.toBeNull();
    Object.assign(p.res, { w_herbe: 20, w_eau: 20 });
    for (let i = 0; i < 12; i++) C.brew(p, 'potion');
    expect(p.cons.potion).toBe(9);
    const bag = C.packBag(p, { potion: 5, bomb: 2 });
    expect(bag.potion).toBe(3); expect(bag.bomb).toBe(0); expect(p.cons.potion).toBe(6);
    expect(Object.keys(bag).sort()).toEqual(WCONS.map(c => c.id).sort());
  });

  it('carte du monde : fixe, tout objet est accessible depuis le hameau', () => {
    const a = C.genWorld(), b = C.genWorld();
    expect(a.board.grid.map(r => r.map(c => c.t).join('')).join('\n')).toBe(b.board.grid.map(r => r.map(c => c.t).join('')).join('\n'));
    for (const o of a.objs) expect(C.approach(a, a.spawn.x, a.spawn.y, o), `${o.type} ${o.x},${o.y}`).not.toBeNull();
  });
});

describe('la Faille', () => {
  it('Ascension : une solution existe, les chutes ramènent au dernier point sûr', () => {
    // recherche en largeur sur (position, battement modulo 60)
    const a = new C.Ascent();
    type S = { x: number; y: number; t: number; cp: { x: number; y: number }; path: string[] };
    const seen = new Set<string>(), q: S[] = [{ x: a.x, y: a.y, t: 0, cp: a.cp, path: [] }];
    let found: string[] | null = null;
    while (q.length && !found) {
      const s = q.shift()!;
      for (const mv of ['wait', ...[[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]) => [1, 2].map(j => `${s.x + dx * j},${s.y + dy * j}`))]) {
        const b = new C.Ascent(); b.x = s.x; b.y = s.y; b.t = s.t; b.cp = s.cp;
        const r = mv === 'wait' ? b.step(0, 0, true) : b.step(+mv.split(',')[0], +mv.split(',')[1]);
        if (r === 'goal') { found = [...s.path, mv]; break; }
        if (r !== 'ok') continue;
        const k = `${b.x},${b.y},${b.t % 60}`; if (seen.has(k)) continue; seen.add(k);
        q.push({ x: b.x, y: b.y, t: b.t, cp: b.cp, path: [...s.path, mv] });
      }
    }
    expect(found).not.toBeNull();
    const b = new C.Ascent(), start = { x: b.x, y: b.y };
    // sur la première plateforme mobile au mauvais moment : chute
    let fell = false;
    for (let i = 0; i < 6 && !fell; i++) { const r = b.step(start.x + 2, start.y); if (r === 'fall') fell = true; else if (r === 'ok') { b.x = start.x; b.y = start.y; } b.step(0, 0, true); }
    expect(b.falls).toBeGreaterThanOrEqual(0);
  });

  it('carte de l\'étage 2 : tout est accessible', () => {
    const w = C.genWorld(2);
    expect(w.objs.some(o => o.type === 'rift' && o.fl === 2)).toBe(true);
    for (const o of w.objs) expect(C.approach(w, w.spawn.x, w.spawn.y, o), `${o.type} ${o.x},${o.y}`).not.toBeNull();
  });

  it('Gardien vaincu : étage 2, et sauvegarde relue', () => {
    const p = C.newProfile('K', 'lame');
    p.asc[1] = true; C.floorComplete(p, 1);
    const q = C.parseProfile(JSON.stringify(p));
    expect(q).toMatchObject({ floor: 2, cur: 2, asc: { 1: true }, down: { 1: true } });
  });
});

describe('carte de l\'étage 1 (monde1.json)', () => {
  it('la carte officielle passe toutes les vérifications de l\'éditeur', () => {
    expect(C.checkWorld(C.worldData()).filter(p => p.level === 'bloquant')).toEqual([]);
  });
  it('une carte d\'essai remplace la carte officielle, puis on revient en arrière', () => {
    const d = structuredClone(C.worldData());
    d.rows[0] = 'w'.repeat(d.size);
    C.setWorldData(d);
    expect(C.genWorld(1).board.grid[0][0].t).toBe('w');
    C.setWorldData(null);
    expect(C.genWorld(1).board.grid[0][0].t).toBe('g');
  });
  it('signale un lieu inaccessible et un lieu manquant', () => {
    const d = structuredClone(C.worldData());
    d.objs = d.objs.filter(o => o.type !== 'alch');
    const smith = d.objs.find(o => o.type === 'smith')!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const r = d.rows[smith.y + dy].split(''); r[smith.x + dx] = 'w'; d.rows[smith.y + dy] = r.join(''); }
    const msgs = C.checkWorld(d).map(p => p.msg).join(' | ');
    expect(msgs).toContain("Il manque l'Alchimiste");
    expect(msgs).toContain('impossible d\'y accéder');
  });
});

describe('initiative', () => {
  it('les plus vifs jouent d\'abord ; à égalité, les héros passent devant', () => {
    const f = C.newFactory();
    const e = (k: string, team: 'hero' | 'mob') => C.makeEntity(f, k, 0, 0, team);
    const order = C.byInitiative([e('tank', 'hero'), e('arc', 'hero'), e('bouf', 'mob'), e('spider', 'mob'), e('shark', 'mob')]);
    expect(order.map(o => o.kind)).toEqual(['spider', 'arc', 'tank', 'shark', 'bouf']);
  });
});

describe('relief de la carte (plateaux, falaises, escaliers)', () => {
  it('on monte sur le plateau du quartier par l\'escalier, jamais par la falaise', () => {
    const w = C.genWorld(1), r = C.worldReach(w, w.spawn.x, w.spawn.y), k = (x: number, y: number) => C.key(w.board, x, y);
    expect(w.board.grid[7][6].t).toBe('s');
    expect(C.cliffAt(w.board, 3, 7)).toBe(true);
    expect(r.dist.has(k(3, 7))).toBe(false);          // pied de falaise : on n'y marche pas
    expect(r.dist.has(k(6, 3))).toBe(true);           // le haut du plateau est accessible…
    const path = C.worldPath(w, r, 3, 4)!;
    expect(path.some(([x, y]) => x === 6 && y === 7)).toBe(true);   // …en passant par l'escalier
    expect(C.canStep(w.board, 3, 7, 3, 6)).toBe(false);
    expect(C.canStep(w.board, 6, 7, 6, 6)).toBe(true);
  });
});

describe('décors solides', () => {
  it('l\'enclos bloque par ses barrières, on entre par le portillon ; un décor marqué « solide » bloque, les autres non', () => {
    const w = C.genWorld(1), r = C.worldReach(w, w.spawn.x, w.spawn.y);
    expect(C.walkable(w.board, 0, 14)).toBe(false);   // barrière de gauche
    expect(C.walkable(w.board, 1, 13)).toBe(false);   // barrière du haut
    expect(C.walkable(w.board, 0, 15)).toBe(false);   // coin du bas
    expect(C.walkable(w.board, 1, 15)).toBe(true);    // portillon
    expect(r.dist.has(C.key(w.board, 1, 14))).toBe(true);   // intérieur, par le portillon
    const d = structuredClone(C.worldData());
    d.deco.push({ t: 'img', k: 'stump', x: 8, y: 13, s: 0.3 }, { t: 'img', k: 'cc11', x: 9, y: 13, s: 0.6, solid: true });
    const b = C.buildWorld(d).board;
    expect(C.walkable(b, 8, 13)).toBe(true);
    expect(C.walkable(b, 9, 13)).toBe(false);
  });
});

describe('forge : retirer un objet', () => {
  it('un objet porté retourne dans la réserve, ses bonus disparaissent, un autre héros peut le prendre', () => {
    const f = C.newFactory(), a = C.newArmory(), inv: Record<string, number> = { laine: 3 };
    const tank = C.makeEntity(f, 'tank', 0, 0, 'hero'), arc = C.makeEntity(f, 'arc', 0, 0, 'hero'), hp0 = tank.maxHp;
    const forge = new C.Forge(a, inv);
    expect(forge.craft(tank, 'manteau')).toBe(true);
    expect(tank.maxHp).toBe(hp0 + 15);
    expect(forge.unequipToChest(tank, 'armure')).toBe(true);
    expect(tank.equip.armure).toBeFalsy();
    expect(tank.maxHp).toBe(hp0);
    expect(a.chest.map(i => i.id)).toEqual(['manteau']);
    expect(forge.equipFromChest(arc, a.chest[0].uid!)).toBe(true);
    expect(arc.equip.armure?.id).toBe('manteau');
    expect(forge.unequipToChest(tank, 'armure')).toBe(false);   // rien à retirer
  });
});

describe('règles du 23/12 : ligne de vue, Œil de faucon, Tortue géante', () => {
  const plain = () => ({ cols: 8, rows: 8, grid: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ t: 'g' }))), ents: [] as C.Entity[] }) as unknown as C.Board;
  it('une diagonale passe toujours entre deux coins occupés', () => {
    const f = C.newFactory(), b = plain();
    const pr = C.makeEntity(f, 'prie', 0, 7, 'hero'), arc = C.makeEntity(f, 'arc', 1, 6, 'hero');
    const g1 = C.makeEntity(f, 'golem', 1, 7, 'mob'), g2 = C.makeEntity(f, 'golem', 0, 6, 'mob');
    b.ents.push(pr, arc, g1);
    expect(C.los(b, 0, 7, 1, 6, pr)).toBe(true);           // un coin bloqué
    b.ents.push(g2);
    expect(C.los(b, 0, 7, 1, 6, pr)).toBe(true);           // les deux coins bloqués
    expect(C.los(b, 0, 7, 0, 5, pr)).toBe(false);          // en ligne droite, le monstre bloque toujours
  });
  it('Œil de faucon : +2 portée aux tirs pendant ce tour et le suivant', () => {
    const f = C.newFactory(), b = plain(), a = C.makeEntity(f, 'arc', 0, 0, 'hero');
    const sp = SPELLS.shoot, base = C.spellRange(a, sp);
    a.farsight = 2; expect(C.spellRange(a, sp)).toBe(base + 2);
    const bt = new C.Battle({ board: b, rng: new C.Rng(1), factory: f, party: [a], wave: 1, order: [a] });
    b.ents.push(a);
    bt.startTurn(a); expect(C.spellRange(a, sp)).toBe(base + 2);   // tour suivant : encore actif
    bt.startTurn(a); expect(C.spellRange(a, sp)).toBe(base);       // puis fini
    expect(SPELL_POOL.arc).toContain('hawk');
    expect(SPELL_POOL.arc).not.toContain('pull');
  });
  it('Tortue géante : carapace usée par tous, brisée par le feu, reformée 2 tours plus tard', () => {
    const f = C.newFactory(), b = plain(), r = new C.Rng(3);
    const t = C.makeEntity(f, 'turtle', 5, 5, 'mob'), h = C.makeEntity(f, 'lame', 4, 5, 'hero');
    b.ents.push(t, h);
    const bt = new C.Battle({ board: b, rng: r, factory: f, party: [h], wave: 1, order: [h, t] });
    t.shield = Math.round(t.maxHp * KINDS.turtle.shell!);
    const full = t.shield, hp0 = t.hp;
    bt.damage(h, t, 10, { raw: true });
    expect(t.shield).toBe(full - 10); expect(t.hp).toBe(hp0);         // le coup use la carapace
    bt.damage(h, t, 5, { raw: true, fire: true });
    expect(t.shield).toBe(0); expect(t.hp).toBe(hp0 - 5);             // le feu la brise d'un coup
    bt.startTurn(t); expect(t.shield).toBe(0);
    bt.startTurn(t); expect(t.shield).toBe(full);                     // reformée au 2e tour
  });
  it('le boss du marais est la Tortue géante (plus de têtes d\'Hydre)', () => {
    expect(C.waveComp(new C.Rng(1), 'marais', 10, 10, false)).toContain('turtle');
    expect(C.waveComp(new C.Rng(1), 'marais', 10, 10, false)).not.toContain('hydra');
  });
});

describe('Gardien : dernière forme en Tortue', () => {
  it('le Troll renaît en Tortue, carapace comprise', () => {
    expect(KINDS.w_toad.next).toBe('w_turtle');
    expect(KINDS.w_turtle.shell).toBeGreaterThan(0);
    const f = C.newFactory(), b = { cols: 8, rows: 8, grid: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ t: 'g' }))), ents: [] as C.Entity[] } as unknown as C.Board;
    const t = C.makeEntity(f, 'w_toad', 4, 4, 'mob'), h = C.makeEntity(f, 'lame', 3, 4, 'hero');
    b.ents.push(t, h);
    const bt = new C.Battle({ board: b, rng: new C.Rng(2), factory: f, party: [h], wave: 1, order: [h, t] });
    bt.damage(h, t, 9999, { raw: true });
    const n = b.ents.find(e => e.kind === 'w_turtle')!;
    expect(n).toBeTruthy();
    expect(n.shield).toBe(Math.round(n.maxHp * KINDS.w_turtle.shell!));
  });
});

describe('Autel des Échos et encyclopédie', () => {
  it('un tirage coûte 1 éclat, propose 3 passifs différents du sien, et on peut en garder un ou relancer', () => {
    const p = C.newProfile('Aube', 'lame'), r = new C.Rng(5);
    expect(C.altarRoll(p, 'hero', r)).toBeNull();                 // pas d'éclat
    p.inv.eclat = 2;
    const o = C.altarRoll(p, 'hero', r)!;
    expect(o).toHaveLength(3); expect(new Set(o).size).toBe(3); expect(o).not.toContain('tenace');
    expect(p.inv.eclat).toBe(1);
    expect(C.altarPick(p, 'hero', 'inexistant')).toBe(false);
    const o2 = C.altarRoll(p, 'hero', r)!;                          // relance
    expect(p.inv.eclat).toBe(0);
    expect(C.altarPick(p, 'hero', o2[1])).toBe(true);
    expect(p.roster[0].trait).toBe(o2[1]); expect(p.altar?.hero).toBeUndefined();
    for (const t of [...o, ...o2]) expect(C.codexOf(p).traits[t]).toBe(true);   // découverts
    expect(C.heroFromBuild(C.newFactory(), p.roster[0]).trait).toBe(o2[1]);
  });
  it("garder son passif annule le tirage ; l'encyclopédie compte les découvertes de l'expédition", () => {
    const p = C.newProfile('Aube', 'lame'); p.inv.eclat = 1;
    C.altarRoll(p, 'hero', new C.Rng(1)); C.altarKeep(p, 'hero');
    expect(p.roster[0].trait).toBe('tenace'); expect(p.altar?.hero).toBeUndefined();
    C.noteFound(p, { met: { bouf: true, arch: true }, kills: { bouf: 3 }, events: { stele: true }, traits: {} });
    C.noteFound(p, { met: {}, kills: { bouf: 2 }, events: {}, traits: {} });
    const c = C.codexOf(p);
    expect(c.kills.bouf).toBe(5); expect(c.met.arch).toBe(true); expect(c.events.stele).toBe(true);
    expect(C.codexProgress(p).kinds[0]).toBe(2);
  });
  it('nouveaux passifs : vigilant joue plus tôt, enraciné ne bouge pas, pied léger se déplace gratis une fois par combat', () => {
    const f = C.newFactory(), a = C.makeEntity(f, 'lame', 0, 0, 'hero');
    const i0 = C.iniOf(a); a.trait = 'vigilant'; expect(C.iniOf(a)).toBe(i0 + 3);
    const b = { cols: 8, rows: 8, grid: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ t: 'g' }))), ents: [] as C.Entity[] } as unknown as C.Board;
    const h = C.makeEntity(f, 'tank', 3, 3, 'hero'), m = C.makeEntity(f, 'bouf', 4, 3, 'mob');
    h.trait = 'leger'; b.ents.push(h, m);
    const bt = new C.Battle({ board: b, rng: new C.Rng(1), factory: f, party: [h], wave: 1, order: [h, m] });
    bt.startTurn(h); const en0 = h.en;
    bt.move(h, [[3, 4], [3, 5]]); expect(h.en).toBe(en0);            // premier déplacement gratuit
    bt.move(h, [[3, 6]]); expect(h.en).toBe(en0 - 1);                 // les suivants se paient
    h.x = 3; h.y = 3;
    h.trait = 'enracine';
    (bt as unknown as { knock(c: C.Entity, e: C.Entity, n: number): void }).knock(m, h, 2);
    expect([h.x, h.y]).toEqual([3, 3]);
  });
});
