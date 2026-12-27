// Équilibrage de l'étage 2 : une équipe finit la Forêt puis le Marais (comme un joueur), puis tente le Musée.
// Lancer : npx vite-node tools/sim_floor2.ts [aventures] [essais au Musée]
import * as C from '../src/core';
import { ITEMS, RECRUITS } from '../src/data';

const TARGET = process.env.DG || 'musee';   // DG=ombretech : le Musée d'abord, puis la Tour
const N = +(process.argv[2] || 20), TRIES = +(process.argv[3] || 4), MIX = process.argv[4];   // 4e argument : « mix » = les recrues d'Hautefaille partent au Musée
function autoForge(p: C.Profile) {
  const party = p.roster.map(b => C.heroFromBuild(C.newFactory(), b)), f = new C.Forge(p.armory, p.inv);
  let did = true;
  while (did) {
    did = false;
    for (const h of party) for (const it of ITEMS.slice().sort((a, b) => (a.slot === 'arme' ? -1 : 1) - (b.slot === 'arme' ? -1 : 1))) {
      const own = C.owned(p.armory, h, it.id);
      if (!own && h.equip[it.slot]) continue;
      const cost = f.craftCost(h, it.id);
      if (cost && f.canPay(cost) && f.craft(h, it.id)) did = true;
    }
  }
  C.writeBuilds(p, party);
}
function run(p: C.Profile, rng: C.Rng, dg: string) {
  autoForge(p); for (let i = 0; i < 3; i++) C.brew(p, 'potion');
  const f = C.newFactory(), party = C.teamOf(p, f);
  party[0].controller = 'ai'; party[0].stance = 'agressif'; party[0].ai = 'melee';
  const x = new C.Expedition({ rng, factory: f, dungeon: dg, party, inv: { ...p.inv }, armory: structuredClone(p.armory), bag: C.packBag(p, C.defaultBag(p)), scaleToParty: true });
  x.start();
  let guard = 0;
  while (x.phase !== 'won' && x.phase !== 'lost' && guard++ < 400) {
    if (x.phase === 'levelup') { const c = x.levelChoice()!; x.pickLevel(C.autoPickIdx(c.hero, c.list)); }
    else if (x.phase === 'doors') x.chooseDoor(rng.int(0, x.doors.length - 1));
    else if (x.phase === 'fire') { x.fire(0); x.leaveRoom(); }
    else if (x.phase === 'event') { const i = x.event!.c.findIndex((_, k) => x.canChoose(k)); x.choose(Math.max(0, i), 0); x.leaveRoom(); }
    else if (x.phase === 'smith') x.leaveRoom();
    else if (x.phase === 'battle') { if (x.battle!.result === 'play') x.battle!.advance(); x.afterBattleStep(); }
  }
  C.endExpedition(p, { party: x.party, inv: x.inv, armory: x.armory, bag: x.bag, dungeon: dg, wave: x.wave, won: x.phase === 'won' });
  return { won: x.phase === 'won', wave: x.wave };
}
const deathAt: Record<number, number> = {};
let first = 0, any = 0; const reach: number[] = [], lv: number[] = [];
for (let a = 0; a < N; a++) {
  const rng = new C.Rng(5000 + a), p = C.newProfile('Sim', 'lame');
  p.roster[0].ctrl = 'ai';
  Object.assign(p.res, { w_bois: 40, w_eau: 40, w_fleur: 40, w_champi: 40, w_herbe: 40 });
  for (const r of RECRUITS[1].slice(0, 2)) C.recruit(p, r.rid);
  for (const dg of ['foret', 'marais']) for (let i = 0; i < 12; i++) if (run(p, rng, dg).won) break;
  lv.push(p.roster.reduce((s, b) => s + b.lvl, 0) / p.roster.length);
  if (MIX) {
    C.recruit(p, RECRUITS[1][2].rid);
    p.cur = 2; for (const r of RECRUITS[2]) C.recruit(p, r.rid);   // témoin : une recrue de l'étage 1 arrivée tout aussi tard
    const two = MIX === 'fresh' ? [RECRUITS[1][0], RECRUITS[1][2]] : MIX === 'mix' ? [RECRUITS[2][a % 3], RECRUITS[2][(a + 1) % 3]] : RECRUITS[2].filter(r => r.kind === MIX).concat(RECRUITS[1][0]);
    p.team = [p.roster[0].rid, ...two.slice(0, 2).map(r => r.rid)];
  }
  if (TARGET !== 'musee') { for (let i = 0; i < 8; i++) if (run(p, rng, 'musee').won) break; lv.push(p.roster.reduce((s, b) => s + b.lvl, 0) / p.roster.length); }
  for (let t = 0; t < TRIES; t++) {
    const r = run(p, rng, TARGET); reach.push(r.won ? 11 : r.wave); if (!r.won) deathAt[r.wave] = (deathAt[r.wave] || 0) + 1;
    if (r.won) { if (t === 0) first++; any++; break; }
  }
}
const avg = (a: number[]) => (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1);
console.log(`${N} aventures · niveau moyen en arrivant : ${avg(lv)} · ${TARGET} gagné du 1er coup : ${first}/${N} · en ${TRIES} essais : ${any}/${N} · salle atteinte (11 = victoire) : ${avg(reach)}`);
const hist: Record<number, number> = {}; for (const r of reach) hist[r] = (hist[r] || 0) + 1; console.log('répartition :', JSON.stringify(hist));
console.log('défaites par salle :', JSON.stringify(deathAt));
