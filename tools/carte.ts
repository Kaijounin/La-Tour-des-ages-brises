// Affiche une carte du monde en texte (pour vérifier la disposition) : npx vite-node tools/carte.ts [étage]
import * as C from '../src/core';
const w = C.genWorld(+(process.argv[2] || 1));
const ch: Record<string, string> = { g: '.', d: '=', w: '~', t: 'T', r: 'o', m: ',' };
const ico = (o: C.WorldObj) => (o.type === 'portal' ? o.dg![0].toUpperCase() : o.type === 'rift' ? 'R' : o.type === 'node' ? 'n' : 'B');
for (let y = 0; y < 22; y++) console.log(w.board.grid[y].map(c => (c.obj != null ? ico(w.objs[c.obj]) : c.dead && c.t === 't' ? 't' : ch[c.t])).join(''));
