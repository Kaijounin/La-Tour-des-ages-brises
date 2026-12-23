// Charge des fonctions du prototype HTML dans un bac à sable Node, pour comparer
// leurs résultats à ceux du nouveau code (« tests de parité »).
// Tout ce qui touche à l'affichage (particules, sons, animations) est remplacé par des
// fonctions vides, découvertes automatiquement au premier appel.
import vm from 'node:vm';
// @ts-expect-error module JS sans types
import { declText, fnText } from '../tools/proto.mjs';
import * as D from '../src/data';

const FNS = ['gseed', 'grng', 'cell', 'walkable', 'blocksLos', 'entAt', 'free', 'manh', 'leeched', 'moveCost',
  'reachOf', 'pathCost', 'moveSpend', 'bfs', 'pathTo', 'los', 'modsFor', 'makeInst', 'fuseInst', 'applyMods', 'spellRange', 'canCast',
  'areaCells', 'damage', 'healEnt', 'pickRoomType', 'spend', 'walkCells', 'makeEnt', 'castSpell', 'knock', 'hook',
  'swapPlaces', 'recallAlly', 'kill', 'explode', 'dropLoot', 'grantXP', 'levelUpFX', 'wardenMorph', 'wardenScale',
  'gainRes', 'poisonHit', 'newRound', 'nearestFoe', 'weakestAlly', 'aiPlan', 'aiApproach', 'aiTurn', 'predictIntent',
  'moveAlong', 'traitTurnStart', 'genMap', 'genMapTuto', 'waveComp', 'waveCompMarais'];
const CONSTS = ['grand', 'gri', 'gchoice', 'gshuffle', 'DIRS', 'key', 'roundMod', 'instName', 'apOf', 'mpOf', 'clamp',
  'heroes', 'mobs', 'xpNeed', 'ENV'];

const resolved = () => Promise.resolve();

export function loadProto() {
  const noop = () => {};
  // les sorts du prototype portent leur identifiant
  const SPELLS = Object.fromEntries(Object.entries(D.SPELLS).map(([k, v]) => [k, { ...v, id: k }]));
  const ctx: Record<string, any> = {
    Math, Object, Map, Array, JSON, String, Promise, Number, Infinity,
    KINDS: D.KINDS, ITEMS: D.ITEMS, SPELLS, RULES: D.RULES, ROOMS: D.ROOMS, LOOT: D.LOOT, RES: D.RES,
    INT_MODS: D.INT_MODS, RANK_MUL: D.RANK_MUL, FUSE_RATE: D.FUSE_RATE, STAT_CHOICES: D.STAT_CHOICES,
    COLS: 12, ROWS: 12, grid: [], ents: [], order: [], party: [], bag: {}, bagOwn: {}, inv: {}, waveLoot: {},
    instUid: 0, gState: 1, dungeon: 'foret', endless: false, roomsOf: () => 10, uid: 0, wave: 1, state: 'play', gameId: 0, kills: 0, tuto: null, hero: null,
    TW: 64, TH: 32, H: 600, fx: [], rec: null, recTurn: null,
    chest: () => ({ x: 0, y: 0 }), iso: () => ({ x: 0, y: 0 }), rand: () => 0, choice: (a: unknown[]) => a[0],
    sfx: new Proxy({}, { get: () => noop }),
    $: () => ({ classList: { add: noop, remove: noop }, offsetWidth: 0 }),
    floatText: noop, burst: noop, dust: noop, shake: noop, banner: noop, face: noop, noise: noop,
    updateTimeline: noop, updateHUD: noop, addScore: noop, refreshIntents: noop,
    isMulti: () => false, wait: resolved, tweenMove: resolved, tweenVal: resolved, projectile: resolved
  };
  vm.createContext(ctx);
  let src = '';
  for (const c of CONSTS) src += `var ${c} = ${declText(c)};\n`;
  for (const f of FNS) src += fnText(f) + '\n';
  vm.runInContext(src, ctx);
  return ctx;
}

/**
 * Exécute `run` (qui peut être async) ; si le prototype appelle une fonction d'affichage
 * inconnue, elle est remplacée par une fonction vide et le scénario est rejoué.
 */
export async function withStubs<T>(P: Record<string, any>, run: () => T | Promise<T>): Promise<T> {
  for (let i = 0; i < 80; i++) {
    try { return await run(); }
    catch (err) {
      const m = /^(\w+) is not defined$/.exec((err as Error).message);
      if (!m || (err as Error).name !== 'ReferenceError') throw err;
      P[m[1]] = () => Promise.resolve();
    }
  }
  throw new Error('trop de fonctions manquantes');
}
