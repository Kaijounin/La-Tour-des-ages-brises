import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { RECRUITS, WCONS } from '../src/data';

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
    expect(p.roster.length).toBe(4);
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
