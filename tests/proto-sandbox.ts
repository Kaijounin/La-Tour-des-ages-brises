// Charge des fonctions du prototype HTML dans un bac à sable Node, pour comparer
// leurs résultats à ceux du nouveau code (« tests de parité »).
import vm from 'node:vm';
// @ts-expect-error module JS sans types
import { declText, fnText } from '../tools/proto.mjs';
import * as D from '../src/data';

const FNS = ['gseed', 'grng', 'cell', 'walkable', 'blocksLos', 'entAt', 'free', 'manh', 'leeched', 'moveCost',
  'reachOf', 'bfs', 'pathTo', 'los', 'modsFor', 'makeInst', 'fuseInst', 'applyMods', 'spellRange', 'canCast',
  'areaCells', 'damage', 'healEnt', 'pickRoomType'];
const CONSTS = ['grand', 'gri', 'gchoice', 'gshuffle', 'DIRS', 'key', 'roundMod', 'instName', 'apOf', 'mpOf', 'clamp'];

export function loadProto() {
  const noop = () => {};
  const ctx: Record<string, unknown> = {
    Math, Object, Map, Array, JSON, String,
    KINDS: D.KINDS, ITEMS: D.ITEMS, SPELLS: D.SPELLS, RULES: D.RULES, ROOMS: D.ROOMS,
    INT_MODS: D.INT_MODS, RANK_MUL: D.RANK_MUL, FUSE_RATE: D.FUSE_RATE,
    COLS: 12, ROWS: 12, grid: [], ents: [], bag: {}, instUid: 0, gState: 1,
    chest: () => ({ x: 0, y: 0 }), floatText: noop, burst: noop, shake: noop, updateTimeline: noop,
    rand: () => 0, addScore: noop, dmgFlash: 0, fx: [], rec: null, recTurn: null,
    sfx: new Proxy({}, { get: () => noop }),
    $: () => ({ classList: { add: noop, remove: noop }, offsetWidth: 0 }),
    kill: (e: { alive: boolean }) => { e.alive = false; }
  };
  vm.createContext(ctx);
  let src = '';
  for (const c of CONSTS) src += `var ${c} = ${declText(c)};\n`;
  for (const f of FNS) src += fnText(f) + '\n';
  vm.runInContext(src, ctx);
  return ctx as Record<string, any>;
}
