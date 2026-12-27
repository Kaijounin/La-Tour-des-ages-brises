// Rejoue une expédition à partir d'un rapport de bug (fichier .json téléchargé, ou bloc « Données techniques »).
// Lancer : npx vite-node tools/replay.ts rapport.json
// Affiche chaque action, signale celles que le moteur refuse, et compare l'état final avec le rapport.
import { readFileSync } from 'node:fs';
import * as C from '../src/core';
import type { ItemInstance } from '../src/data/types';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const raw = readFileSync(process.argv[2], 'utf8');
const m = raw.match(/```json\n([\s\S]*?)\n```/);
const rep: Any = JSON.parse(m ? m[1] : raw);
const g: Any = rep.game;
if (!g || g.scene !== 'expedition') { console.log('Pas de partie de donjon jointe à ce rapport (scène :', g?.scene, ').'); process.exit(0); }
console.log(`Rapport ${rep.date} · version ${rep.build} · ${rep.category} : ${rep.text}`);
console.log(`Donjon ${g.start.dungeon}, mode ${g.start.mode}, graine ${g.seed}, ${g.actions.length} actions`);

const f = C.newFactory(), rng = new C.Rng(g.seed);
const party = (g.start.party as Any[]).map(p => {
  const h = C.makeEntity(f, p.kind, 0, 0, 'hero');
  h.name = p.name; h.trait = p.trait ?? null; h.owner = p.owner ?? 0;
  C.replayPicks(h, p.picks || []);
  h.lvl = p.lvl; h.xp = p.xp ?? 0; h.pend = p.pend ?? 0;
  const scratch = C.newArmory();
  for (const it of (p.equip || []) as ItemInstance[]) C.equip(scratch, h, structuredClone(it));
  h.hp = h.maxHp; h.controller = p.controller; h.stance = p.stance; if (p.ai) h.ai = p.ai;
  if (g.start.dungeon === 'gardien' && !String(g.start.mode).startsWith('aventure')) C.soulEcho(h);
  return h;
});
const x = new C.Expedition({ rng, factory: f, dungeon: g.start.dungeon, party, bag: structuredClone(g.start.bag), inv: structuredClone(g.start.inv ?? {}), armory: structuredClone(g.start.armory ?? C.newArmory()), scaleToParty: !!g.start.scale });
x.start();

for (const a of g.actions as Any[]) {
  let ok: boolean | undefined = true;
  const b = x.battle;
  switch (a.t) {
    case 'move': ok = b?.humanMove(a.x, a.y); x.afterBattleStep(); break;
    case 'cast': ok = b?.humanCast(a.sid, a.x, a.y); x.afterBattleStep(); break;
    case 'end': b?.humanEndTurn(); x.afterBattleStep(); break;
    case 'ia-heros': party[0].controller = a.on ? 'ai' : 'human'; if (a.on) { party[0].stance = 'agressif'; party[0].ai = 'melee'; } if (b && b.result === 'play' && !b.waitingHuman()) { b.advance(); x.afterBattleStep(); } break;
    case 'lv': ok = x.pickLevel(a.i); break;
    case 'door': x.chooseDoor(a.i); break;
    case 'fire': x.fire(a.i); break;
    case 'evt': x.choose(a.i, a.k ?? -1); break;
    case 'leave': x.leaveRoom(); break;
    case 'endless': x.continueEndless(); break;
    case 'abandon': x.phase = 'lost'; break;
    case 'eq': ok = x.equipFromChest(party[a.h], a.uid); break;
    case 'craft': ok = x.craft(party[a.h], a.id); break;
    case 'finish': break;
  }
  console.log(`${ok === false ? '⚠️ REFUSÉE' : '  '} salle ${x.wave} ${x.phase.padEnd(7)} ${JSON.stringify(a)}`);
}
const now = g.now, eb = x.battle;
console.log(`\nFin du rejeu : salle ${x.wave}, phase ${x.phase} · rapport : salle ${now.wave}, phase ${now.phase}`);
if (eb && g.battle) {
  const diff = (g.battle.ents as Any[]).filter(e => { const o = eb.ents.find(z => z.id === e.id); return !o || o.x !== e.x || o.y !== e.y || o.hp !== e.hp || o.alive !== e.alive; });
  console.log(diff.length ? `⚠️ ${diff.length} combattant(s) diffèrent du rapport : ${diff.map(d => d.n).join(', ')}` : '✅ Combattants identiques au rapport : bug reproduit à l\'identique.');
}
// état du héros qui doit jouer : énergie, points de mouvement, cases accessibles, carte autour de lui
if (eb && eb.result === 'play' && eb.cur) {
  const h = eb.cur, r = C.reachOf(eb.board, h);
  console.log(`\nAu tour de ${h.name} (${h.controller}) en ${h.x},${h.y} · ⚡ ${C.apOf(h)} · mouvement ${C.mpOf(h)} · ${r.dist.size - 1} case(s) accessible(s) · états ${JSON.stringify((h as Any).status ?? {})}`);
  for (let y = Math.max(0, h.y - 4); y <= Math.min(eb.board.rows - 1, h.y + 4); y++) {
    let row = '';
    for (let xx = Math.max(0, h.x - 6); xx <= Math.min(eb.board.cols - 1, h.x + 6); xx++) {
      const e = C.entAt(eb.board, xx, y), c = C.cell(eb.board, xx, y) as Any;
      row += e ? (e === h ? '@' : e.team === 'hero' ? 'h' : 'M') : r.dist.has(y * eb.board.cols + xx) ? '+' : c?.t === 'r' || c?.t === 't' ? '#' : c?.t === 'w' ? '~' : '.';
    }
    console.log('  ' + row);
  }
}
