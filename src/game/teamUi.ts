// Fenêtre « Équipe » : chaque personnage, ses statistiques (classe, niveaux, équipement et effets) et ses sorts.
import * as C from '../core';
import type { Entity } from '../core/types';
import { KINDS, SPELLS, TRAITS, modsText } from '../data';
import { spellLine } from './combatInfo';
import { esc } from './ui';

const num = (v: number, pct?: boolean) => pct ? `${Math.round(v * 100)} %` : `${Math.round(v * 10) / 10}`;
const delta = (v: number, pct?: boolean) => Math.abs(v) < 1e-6 ? '<span class="z">·</span>' : `<span class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '+' : '−'}${num(Math.abs(v), pct)}</span>`;

/** Fiches de l'équipe ; `tag` ajoute une mention par personnage (par exemple « dans l'équipe »). */
export function teamHtml(heroes: Entity[], tag?: (h: Entity) => string) {
  return `<div class="team">${heroes.map((h, i) => {
    const K = KINDS[h.kind], T = h.trait ? TRAITS[h.trait] : null;
    const rows = C.statSheet(h).map(r => `<tr><td>${r.icon} ${esc(r.n)}</td><td>${num(r.base, r.pct)}</td><td>${delta(r.lv, r.pct)}</td><td>${delta(r.gear, r.pct)}</td><td><b>${num(r.total, r.pct)}</b></td></tr>`).join('');
    const gear = (['arme', 'armure', 'amulette', 'anneau'] as const).map(s => { const it = h.equip[s]; return it ? `<li>${it.i} <b>${esc(C.instName(it))}</b>${it.broken ? ' 🔧' : ''}<br><small>${esc(modsText(it.mods))}</small></li>` : ''; }).join('');
    const spells = h.spells.filter(s => SPELLS[s]).map(s => spellLine(h, s).replace('</small></li>', `${SPELLS[s].desc ? `<br>${esc(SPELLS[s].desc!)}` : ''}</small></li>`)).join('');
    return `<details class="tcard"${i === 0 ? ' open' : ''}><summary><span class="tn">${h.emoji} <b>${esc(h.name)}</b> · ${esc(K.name)} · niv. ${h.lvl}</span><span class="tt">${tag ? tag(h) : ''} ❤️ ${h.hp}/${h.maxHp}</span></summary>
      ${T ? `<p class="trait">✨ <b>${esc(T.n)}</b> · ${esc(T.d)}</p>` : '<p class="trait sub">Pas de passif.</p>'}
      <table class="stats"><thead><tr><th></th><th>Classe</th><th>Niveaux</th><th>Équip. et effets</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      ${gear ? `<h3>Équipement</h3><ul class="sp">${gear}</ul>` : '<p class="sub">Aucun équipement porté.</p>'}
      <h3>Sorts</h3><ul class="sp">${spells}</ul>
    </details>`;
  }).join('')}</div>`;
}
