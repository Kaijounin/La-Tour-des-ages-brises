// Simulateur d'équilibrage : des aventures entières jouées par l'IA (héros + compagnons),
// avec sauvegarde entre les expéditions, forge automatique et recrutement.
// Lancer : npx vite-node tools/simulate.ts [nombre d'aventures] [expéditions par aventure] [donjon] [nu]
// « nu » : aucun objet forgé ni potion (héros sans équipement).
import * as C from '../src/core';
import { ITEMS, RECRUITS } from '../src/data';

const N = +(process.argv[2] || 40), RUNS = +(process.argv[3] || 8), DG = process.argv[4] || 'foret', NU = process.argv[5] === 'nu';

/** Forge simple : chaque héros fabrique ou améliore ce qu'il peut, arme d'abord. */
function autoForge(p: C.Profile) {
  const party = p.roster.map(b => C.heroFromBuild(C.newFactory(), b)), f = new C.Forge(p.armory, p.inv);
  let did = true;
  while (did) {
    did = false;
    for (const h of party) for (const it of ITEMS.slice().sort((a, b) => (a.slot === 'arme' ? -1 : 1) - (b.slot === 'arme' ? -1 : 1))) {
      const own = C.owned(p.armory, h, it.id);
      if (!own && h.equip[it.slot]) continue;           // emplacement déjà pris par un autre objet
      const cost = f.craftCost(h, it.id);
      if (cost && f.canPay(cost) && f.craft(h, it.id)) did = true;
    }
  }
  C.writeBuilds(p, party);
}

let lastWave = 0;
function runOnce(p: C.Profile, rng: C.Rng, DG: string) {
  if (!NU) { autoForge(p); for (let i = 0; i < 3; i++) C.brew(p, 'potion'); }
  const f = C.newFactory(), party = C.teamOf(p, f);
  party[0].controller = 'ai'; party[0].stance = 'agressif'; party[0].ai = 'melee';
  const x = new C.Expedition({ rng, factory: f, dungeon: DG, party, inv: { ...p.inv }, armory: structuredClone(p.armory), bag: C.packBag(p, C.defaultBag(p)), scaleToParty: true });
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
  C.endExpedition(p, { party: x.party, inv: x.inv, armory: x.armory, bag: x.bag, dungeon: DG, wave: x.wave, won: x.phase === 'won' });
  lastWave = x.wave;
  return x.phase;
}

const deaths: Record<number, number> = {}, perRun: number[][] = [];
let wins = 0;
for (let a = 0; a < N; a++) {
  const rng = new C.Rng(1000 + a), p = C.newProfile('Sim', 'lame');
  p.roster[0].ctrl = 'ai';
  Object.assign(p.res, { w_bois: 40, w_eau: 40, w_fleur: 40, w_champi: 40, w_herbe: 40 });
  for (const r of RECRUITS[1].slice(0, 2)) C.recruit(p, r.rid);
  // PRE=foret,marais : ces donjons d'abord (jusqu'à la victoire), pour arriver avec une équipe de la bonne force
  for (const pre of (process.env.PRE || '').split(',').filter(Boolean)) for (let r = 0; r < 12; r++) if (runOnce(p, rng, pre) === 'won') break;
  for (let r = 0; r < RUNS; r++) {
    const x = { phase: runOnce(p, rng, DG), wave: lastWave };
    (perRun[r] ??= []).push(x.phase === 'won' ? 11 : x.wave);
    if (x.phase === 'won') { wins++; break; }
    deaths[x.wave] = (deaths[x.wave] || 0) + 1;
  }
}
const avg = (a: number[]) => (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1);
console.log(`${N} aventures, ${DG}, jusqu'à ${RUNS} expéditions chacune`);
console.log('salle atteinte en moyenne, par expédition :', perRun.map((a, i) => `#${i + 1} ${avg(a)} (${a.length})`).join(' · '));
console.log('morts par salle :', Object.entries(deaths).map(([w, n]) => `${w}:${n}`).join(' '));
console.log(`aventures gagnées : ${wins}/${N}`);
