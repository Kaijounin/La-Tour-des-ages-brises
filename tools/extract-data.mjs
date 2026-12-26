// Régénère src/data/*.generated.ts à partir du prototype (reference/).
// Usage : node tools/extract-data.mjs
// Seules les données « pures » sont extraites ; ce qui contient du comportement
// (STAT_CHOICES, EVENTS, textes de modificateurs) est porté à la main dans src/data/.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { declValue } from './proto.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
mkdirSync(OUT, { recursive: true });

/** JSON lisible : tableaux et petits objets de valeurs simples sur une ligne. */
function fmt(v, ind = '') {
  const simple = x => x === null || typeof x !== 'object';
  if (simple(v)) return JSON.stringify(v);
  const inner = ind + '  ';
  if (Array.isArray(v)) {
    if (v.every(simple)) return JSON.stringify(v).replace(/,/g, ', ');
    return '[\n' + v.map(x => inner + fmt(x, inner)).join(',\n') + '\n' + ind + ']';
  }
  const ks = Object.keys(v), key = k => /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
  const one = '{ ' + ks.map(k => `${key(k)}: ${fmt(v[k], '')}`).join(', ') + ' }';
  if (!one.includes('\n') && one.length <= 110) return one;
  return '{\n' + ks.map(k => `${inner}${key(k)}: ${fmt(v[k], inner)}`).join(',\n') + '\n' + ind + '}';
}

function hasFn(v) {
  if (typeof v === 'function') return true;
  if (v && typeof v === 'object') return Object.values(v).some(hasFn);
  return false;
}

const FILES = {
  'spells': { SPELLS: 'Record<string, SpellDef>', SPELL_POOL: 'Record<string, string[]>' },
  'kinds': { KINDS: 'Record<string, KindDef>', LOOT: 'Record<string, Record<string, [number, number]>>' },
  'items': { RES: 'Record<string, ResDef>', SLOTS: 'Record<string, string>', ITEMS: 'ItemDef[]', CONS: 'ConsDef[]', INT_MODS: 'string[]' },
  'dungeons': { DUNGEONS: 'Record<string, DungeonDef>', ROOMS: 'Record<string, RoomDef>' },
  'world': { WRES: 'Record<string, ResDef>', WCONS: 'WorldRecipe[]', NODES: 'Record<string, NodeDef>', RESPAWN: '[number, number]' },
  'companions': { STANCES: 'Record<string, StanceDef>', DEFAULT_STANCE: 'Record<string, string>', TRAITS: 'Record<string, TraitDef>', RECRUITS: 'Record<number, RecruitDef[]>', AUTO_STATS: 'string[]' },
  'story': { PROLOGUE: 'string[]', FLOOR2_VOICE: 'string[]', ASC_MAP: 'string[]', ASC_CYC: 'Record<string, PlatformCycle>' },
  'rules': { RULES: 'RulesDef' }
};

for (const [file, decls] of Object.entries(FILES)) {
  const types = new Set();
  let body = '';
  for (const [name, type] of Object.entries(decls)) {
    const v = declValue(name);
    if (hasFn(v)) throw new Error(`${name} contient du code : à porter à la main`);
    for (const t of type.match(/[A-Z][A-Za-z]+Def|WorldRecipe|PlatformCycle|SlotId/g) || []) types.add(t);
    body += `export const ${name}: ${type} = ${fmt(v)};\n\n`;
  }
  const head = `// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :\n// changez le prototype ou les données, puis relancez le script.\n` +
    (types.size ? `import type { ${[...types].sort().join(', ')} } from './types';\n` : '') + '\n';
  writeFileSync(join(OUT, `${file}.generated.ts`), head + body);
  console.log(`src/data/${file}.generated.ts`);
}
