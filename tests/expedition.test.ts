// Expéditions complètes jouées par l'IA : portes, salles spéciales, niveaux, forge.
import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { ITEMS, STANCES, FUSION_ON } from '../src/data';

function team(f: C.EntityFactory) {
  return (['lame', 'tank', 'prie'] as const).map((k, i) => {
    const h = C.makeEntity(f, k, 0, 0, 'hero');
    h.stance = ['agressif', 'protecteur', 'soutien'][i]; h.controller = 'ai'; h.ai = STANCES[h.stance].ai;
    return h;
  });
}

/** Joue une expédition entière ; renvoie le journal des phases traversées. */
function autoplay(seed: number, dungeon = 'foret') {
  const rng = new C.Rng(seed), factory = C.newFactory();
  const x = new C.Expedition({ rng, factory, dungeon, party: team(factory), bag: { potion: 1, bomb: 1 } });
  const log: string[] = [];
  x.start();
  for (let guard = 0; guard < 200; guard++) {
    log.push(`${x.wave}:${x.phase}`);
    if (x.phase === 'won' || x.phase === 'lost') break;
    if (x.phase === 'battle') { if (x.battle!.result === 'play') break; x.afterBattleStep(); continue; }   // combat sans fin
    if (x.phase === 'levelup') { const c = x.levelChoice()!; expect(x.pickLevel(C.autoPickIdx(c.hero, c.list))).toBe(true); continue; }
    if (x.phase === 'doors') { expect(x.chooseDoor(rng.int(0, x.doors.length - 1))).toBe(true); continue; }
    if (x.phase === 'fire') { expect(x.fire(rng.int(0, x.fireOptions().length - 1))).toBe(true); expect(x.leaveRoom()).toBe(true); continue; }
    if (x.phase === 'event') { const i = x.event!.c.findIndex((_, k) => x.canChoose(k)); expect(x.choose(i, 0)).toBe(true); expect(x.roomResult).toBeTruthy(); x.leaveRoom(); continue; }
    if (x.phase === 'smith') {
      expect(x.offers).toHaveLength(4); expect(x.costMul).toBe(1.5);
      for (const id of x.offers) x.craft(x.party[0], id);
      x.leaveRoom(); expect(x.costMul).toBe(1); continue;
    }
  }
  return { x, log };
}

describe('expédition', () => {
  it('se joue de bout en bout, salle après salle, avec boss en salles 5 et 10', () => {
    const seen = new Set<string>(); let won = 0, lost = 0, deepest = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { x, log } = autoplay(seed, seed % 2 ? 'foret' : 'marais');
      for (const l of log) seen.add(l.split(':')[1]);
      for (const r of x.history) seen.add(r.type);
      if (x.phase === 'won') { won++; expect(x.wave).toBe(10); }
      if (x.phase === 'lost') lost++;
      deepest = Math.max(deepest, x.wave);
      // la salle 5 est toujours un combat (une seule porte : le boss)
      if (x.wave >= 5) expect(x.history[4].type).toBe('boss');
    }
    for (const ph of ['combat', 'elite', 'boss', 'levelup', 'doors', 'fire', 'event']) expect(seen.has(ph), ph).toBe(true);
    expect(seen.has('smith')).toBe(false);   // plus de forgeron dans les donjons
    expect(won + lost).toBeGreaterThan(30);
    // sans équipement ni joueur, l'IA atteint au mieux les dernières salles
    expect(deepest).toBeGreaterThanOrEqual(8);
  }, 120000);

  it('même graine, même expédition', () => {
    expect(autoplay(7).log).toEqual(autoplay(7).log);
  }, 60000);

  it('forge : fabriquer, améliorer, payer, fusionner', () => {
    const f = C.newFactory(), x = new C.Expedition({ rng: new C.Rng(1), factory: f, dungeon: 'foret', party: team(f), inv: { pierre: 20, plume: 20, laine: 20, herbe: 20, cristal: 20 } });
    const h = x.party[0], it = ITEMS.find(i => i.slot === 'arme' && Object.keys(i.cost).every(k => k in x.inv))!;
    const before = { ...x.inv };
    expect(x.craft(h, it.id)).toBe(true);
    expect(h.equip.arme?.id).toBe(it.id);
    for (const [k, v] of Object.entries(it.cost)) expect(x.inv[k]).toBe(before[k] - v);
    expect(x.craft(h, it.id)).toBe(true); expect(h.equip.arme?.rank).toBe(2);
    const other = ITEMS.find(i => i.slot === 'arme' && i.id !== it.id && Object.keys(i.cost).every(k => k in x.inv))!;
    x.craft(h, other.id);                     // l'ancienne arme part en réserve
    expect(x.armory.chest).toHaveLength(1);
    // fusion en pause (FUSION_ON) : refusée, rien ne bouge
    if (FUSION_ON) { expect(x.fuse(h, h.equip.arme!, x.armory.chest[0])).toBe(true); expect(h.equip.arme?.fused).toBe(true); expect(x.armory.chest).toHaveLength(0); }
    else { expect(x.fuse(h, h.equip.arme!, x.armory.chest[0])).toBe(false); expect(x.armory.chest).toHaveLength(1); }
    // forgeron itinérant : 50 % plus cher
    x.costMul = 1.5; expect(x.scaled({ pierre: 3 })).toEqual({ pierre: 5 });
  });
});

describe('expéditions jouées entièrement par l\'IA', () => {
  it('ne restent jamais bloquées en combat (Hydre sans feu, épuisement)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new C.Rng(seed), f = C.newFactory();
      const party = ['tank', 'prie', 'lame'].map(k => { const h = C.makeEntity(f, k, 0, 0, 'hero'); h.controller = 'ai'; h.ai = k === 'prie' ? 'support' : 'melee'; return h; });
      const x = new C.Expedition({ rng, factory: f, dungeon: 'marais', party });
      x.start();
      for (let i = 0; i < 300 && x.phase !== 'won' && x.phase !== 'lost'; i++) {
        if (x.phase === 'battle') { expect(x.battle!.result === 'play' && !x.battle!.waitingHuman()).toBe(false); x.afterBattleStep(); }
        else if (x.phase === 'levelup') { const c = x.levelChoice()!; x.pickLevel(C.autoPickIdx(c.hero, c.list)); }
        else if (x.phase === 'doors') x.chooseDoor(0);
        else if (x.phase === 'fire') { x.fire(0); x.leaveRoom(); }
        else if (x.phase === 'event') { x.choose(Math.max(0, x.event!.c.findIndex((_, k) => x.canChoose(k))), 0); x.leaveRoom(); }
        else x.leaveRoom();
      }
      expect(['won', 'lost']).toContain(x.phase);
    }
  });
});
