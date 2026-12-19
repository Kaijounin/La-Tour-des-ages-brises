// Lecture du prototype HTML (reference/) : retrouve le texte d'une déclaration de haut niveau
// et l'évalue. Sert à extraire les données (extract-data.mjs) et aux tests de parité.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PROTO_PATH = join(ROOT, 'reference', 'Arenes d Ombrebois.html');

let cache = null;
export function protoScript() {
  if (cache) return cache;
  const html = readFileSync(PROTO_PATH, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  cache = scripts[scripts.length - 1][1];
  return cache;
}

/** Fin de l'expression qui commence à `i` (gère chaînes, gabarits et imbrication). */
function scanExpr(src, i) {
  let depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch; i++;
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\\') i++;
        else if (q === '`' && src[i] === '$' && src[i + 1] === '{') { i = scanExpr(src, i + 2) ; }
        i++;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') { while (src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') { if (depth === 0) return i; depth--; }
    else if ((ch === ';' || ch === '\n' || ch === ',') && depth === 0) return i;
  }
  return i;
}

/** Texte de l'initialiseur de `const NAME = ...` (premier niveau). */
export function declText(name) {
  const src = protoScript();
  const m = new RegExp(`^(?:const|let) ${name} = `, 'm').exec(src);
  if (!m) throw new Error(`Déclaration introuvable dans le prototype : ${name}`);
  const start = m.index + m[0].length;
  return src.slice(start, scanExpr(src, start));
}

/** Texte complet d'une fonction `function NAME(...) {...}`. */
export function fnText(name) {
  const src = protoScript();
  const m = new RegExp(`^(?:async )?function ${name}\\(`, 'm').exec(src);
  if (!m) throw new Error(`Fonction introuvable dans le prototype : ${name}`);
  let i = src.indexOf('){', m.index) + 1, depth = 0;   // après les paramètres (qui peuvent contenir « {} »)
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '/' && src[i + 1] === '/') { while (src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { const q = ch; i++; while (src[i] !== q) { if (src[i] === '\\') i++; i++; } continue; }
    if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return src.slice(m.index, i + 1);
  }
  throw new Error(`Fonction mal formée : ${name}`);
}

/** Évalue une déclaration de données pure. */
export function declValue(name) {
  return new Function(`return (${declText(name)});`)();
}
