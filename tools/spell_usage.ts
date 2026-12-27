// Usage des sorts : des expéditions jouées par l'IA avec toutes les classes de héros,
// pour repérer les sorts jamais lancés ou peu efficaces.
// Lancer : npx vite-node tools/spell_usage.ts [expéditions par donjon]
import * as C from '../src/core';
import { DEFAULT_STANCE, KINDS, SPELLS, SPELL_POOL, STANCES } from '../src/data';

const N = +(process.argv[2] || 30);
const CLASSES = Object.keys(SPELL_POOL);
type St = { turns: number; casts: Record<string, number>; dmg: Record<string, number>; heal: Record<string, number>; known: Record<string, number> };
const st: Record<string, St> = Object.fromEntries(CLASSES.map(k => [k, { turns: 0, casts: {}, dmg: {}, heal: {}, known: {} }]));
const add = (o: Record<string, number>, k: string, v: number) => { o[k] = (o[k] || 0) + v; };

function hero(f: C.EntityFactory, kind: string, lvl: number) {
  const b = { rid: kind, kind, name: KINDS[kind].name, lvl, xp: 0, pend: 0, picks: C.autoPicks(kind, lvl), equip: [], stance: DEFAULT_STANCE[kind] } as unknown as C.Build;
  const h = C.heroFromBuild(f, b); h.controller = 'ai'; h.stance = DEFAULT_STANCE[kind] || 'agressif'; h.ai = STANCES[h.stance].ai; return h;
}

let runs = 0;
for (const [dg, lvl] of [['foret', 1], ['marais', 8], ['musee', 18], ['ombretech', 22]] as const) {
  for (let i = 0; i < N; i++) {
    const rng = new C.Rng(7000 + i * 13 + lvl), f = C.newFactory();
    const pick = CLASSES.slice().sort(() => rng.next() - 0.5).slice(0, 3);
    const party = pick.map(k => hero(f, k, lvl));
    const x = new C.Expedition({ rng, factory: f, dungeon: dg, party, bag: { potion: 2 }, scaleToParty: true });
    let cur: { e: C.Entity; sid: string } | null = null;
    x.onRoom = b => {
      const B = b as unknown as { out?: (ev: C.BattleEvent) => void }, prev = B.out;
      B.out = (ev: C.BattleEvent) => {
        if (ev.type === 'turn') { cur = null; if (ev.e.team === 'hero' && st[ev.e.kind]) { st[ev.e.kind].turns++; for (const s of ev.e.spells) add(st[ev.e.kind].known, s, 1); } }
        if (ev.type === 'cast') { cur = { e: ev.c, sid: ev.sid }; if (ev.c.team === 'hero' && st[ev.c.kind]) add(st[ev.c.kind].casts, ev.sid, 1); }
        if (ev.type === 'hit' && ev.src.team === 'hero' && st[ev.src.kind]) add(st[ev.src.kind].dmg, cur && cur.e === ev.src ? cur.sid : '(effets)', ev.dmg);
        if (ev.type === 'heal' && cur && cur.e.team === 'hero' && st[cur.e.kind]) add(st[cur.e.kind].heal, cur.sid, ev.amount);
        prev?.(ev);
      };
    };
    x.start(); runs++;
    let g = 0;
    while (x.phase !== 'won' && x.phase !== 'lost' && g++ < 3000) {
      if (x.phase === 'battle') {
        const b = x.battle!;
        if (b.result === 'play') b.advance();
        x.afterBattleStep();
      } else if (x.phase === 'levelup') { const c = x.levelChoice()!; x.pickLevel(C.autoPickIdx(c.hero, c.list)); }
      else if (x.phase === 'doors') x.chooseDoor(rng.int(0, x.doors.length - 1));
      else if (x.phase === 'fire') { x.fire(0); x.leaveRoom(); }
      else if (x.phase === 'event') { const k = x.event!.c.length - 1; x.choose(x.canChoose(k) ? k : 0, 0); x.leaveRoom(); }
      else x.leaveRoom();
    }
  }
}
console.log(`${runs} expéditions simulées (Forêt niv. 1, Marais niv. 8, Musée niv. 18, Tour niv. 22), équipes de 3 classes au hasard, sans équipement\n`);
for (const k of CLASSES) {
  const s = st[k]; if (!s.turns) continue;
  console.log(`== ${KINDS[k].name} (${k}) · ${s.turns} tours joués`);
  const ids = [...new Set([...Object.keys(s.known), ...Object.keys(s.casts)])].sort((a, b) => (s.casts[b] || 0) / (s.known[b] || 1) - (s.casts[a] || 0) / (s.known[a] || 1));
  for (const id of ids) {
    const kn = s.known[id] || 0, c = s.casts[id] || 0, sp = SPELLS[id];
    console.log(`  ${(sp?.name ?? id).padEnd(24)} lancé ${String(c).padStart(5)} fois · ${(100 * c / Math.max(1, kn)).toFixed(0).padStart(3)} % des tours où il était connu (connu ${kn} tours)` +
      `${s.dmg[id] ? ` · ${(s.dmg[id] / Math.max(1, c)).toFixed(1)} dégâts/lancer` : ''}${s.heal[id] ? ` · ${(s.heal[id] / Math.max(1, c)).toFixed(1)} soin/lancer` : ''}${sp ? ` · ${sp.cost}⚡` : ''}`);
  }
  if (s.dmg['(effets)']) console.log(`  (poisons, saignements, épines : ${s.dmg['(effets)']} dégâts)`);
}
