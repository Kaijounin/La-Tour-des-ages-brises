// Textes d'information en combat : fiche d'un combattant ou d'une case (clic droit),
// infobulle au survol, icônes d'état, intention des monstres. Tout est du HTML simple.
import * as C from '../core';
import type { Battle, Entity } from '../core';
import { KINDS, LOOT, RES, RULES, SLOTS, SPELLS, TRAITS, modsText } from '../data';
import { xpNeed } from '../data/constants';
import { esc } from './ui';

const TERRAIN: Record<string, { n: (marsh: boolean) => string; i: string; d: string[] }> = {
  g: { n: m => (m ? 'Herbe des marais' : 'Herbe'), i: '🌱', d: ['Praticable : 1 ⚡ par case.', 'Ne bloque pas la ligne de vue.'] },
  m: { n: () => 'Boue', i: '🟫', d: ['Praticable mais collante : <b>2 ⚡ par case</b> (sauf Bottes de marais).', 'Ne bloque pas la ligne de vue.'] },
  p: { n: () => 'Flaque de poison', i: '☠️', d: ['Praticable : 1 ⚡ par case.', '<b>4 dégâts</b> à qui y finit son tour (sauf Bottes de marais).', 'Y repousser un ennemi lui inflige aussitôt 4 dégâts.', 'Les monstres l\'évitent.'] },
  d: { n: () => 'Chemin', i: '🟨', d: ['Praticable.'] },
  v: { n: () => 'Vide', i: '🌌', d: ['Rien. Seul un saut par-dessus permet de le franchir.'] },
  w: { n: m => (m ? 'Eau croupie' : 'Eau'), i: '💧', d: ['<b>Infranchissable.</b>', 'Ne bloque pas la ligne de vue : on peut tirer par-dessus.'] },
  r: { n: () => 'Rocher', i: '🪨', d: ['<b>Infranchissable.</b>', '<b>Bloque la ligne de vue</b> : impossible de tirer à travers.', 'Un ennemi repoussé contre lui subit des dégâts de choc.'] },
  t: { n: m => (m ? 'Arbre mort' : 'Arbre'), i: '🌳', d: ['<b>Infranchissable.</b>', '<b>Bloque la ligne de vue.</b>'] }
};
const AI_NAME: Record<string, string> = { melee: 'corps à corps', ranged: 'à distance', support: 'soutien' };

export interface InfoCtx { battle: Battle; hero: Entity | null; wave: number; marsh: boolean; multi: boolean }

const nameOf = (b: Battle, id: number) => { const o = b.ents.find(x => x.id === id); return o ? `${o.emoji} ${esc(o.name)}` : '?'; };
const hasExec = (ctx: InfoCtx) => !!ctx.hero?.spells.includes('exec');

/** Petites icônes affichées au-dessus d'un combattant. */
export function statusIcons(e: Entity, ctx: InfoCtx) {
  let s = '';
  if (e.team === 'mob' && e.alive && hasExec(ctx) && e.hp < e.maxHp * 0.4) s += '💀';
  if (e.taunt) s += '📣'; if (e.rooted) s += '🌿'; if (e.mark) s += '🎯'; if (e.dots.length) s += '🩸';
  if (e.hots.length) s += '⏳'; if (e.guardBy) s += '🤝'; if (e.riposte) s += '🔁'; if (e.buff) s += '💢';
  return s;
}

export function statusLines(e: Entity, ctx: InfoCtx): string[] {
  const b = ctx.battle, L: string[] = [];
  if (e.shield > 0) L.push(`🛡️ Bouclier de <b>${e.shield}</b> PV`);
  if (e.buff) L.push(`💢 +${Math.round(e.buff * 100)} % de dégâts (jusqu'au prochain tour de ${nameOf(b, e.buffBy)})`);
  if (e.taunt) L.push(`📣 Provoqué par ${nameOf(b, e.taunt)} : doit l'attaquer`);
  if (e.rooted) L.push('🌿 Immobilisé : ne peut pas se déplacer ce tour');
  if (e.mark) L.push(`🎯 Marqué : +30 % de dégâts subis (${e.mark} tour${e.mark > 1 ? 's' : ''})`);
  for (const d of e.dots) L.push(`${b.ents.find(x => x.id === d.src)?.team === 'hero' ? '🩸 Saigne' : '☠️ Empoisonné'} : perd ${d.dmg} PV au début de ses ${d.turns} prochains tours`);
  for (const h of e.hots) L.push(`⏳ Récupère ${h.heal} PV au début de ses ${h.turns} prochains tours`);
  if (e.guardBy) L.push(`🤝 Protégé par ${nameOf(b, e.guardBy)} : moitié des dégâts redirigée`);
  if (e.riposte) L.push('🔁 Riposte : contre-attaque les coups au corps à corps');
  if (e.team === 'hero' && C.leeched(b.board, e)) L.push('🦎 Lézard agrippé : +1 ⚡ par case');
  if (e.team === 'mob' && hasExec(ctx) && e.hp < e.maxHp * 0.4) L.push('💀 Exécutable (moins de 40 % de PV)');
  return L;
}

export function intentText(e: Entity, ctx: InfoCtx) {
  const it = e.intent; if (!it) return '';
  const sp = it.sid ? SPELLS[it.sid] : null;
  const mv = it.path.length ? `se déplace de ${it.path.length} case${it.path.length > 1 ? 's' : ''}, puis ` : '';
  const aft = it.after ? `, puis ${e.ai === 'melee' ? 'se replace' : 'recule'} de ${it.after.length} case${it.after.length > 1 ? 's' : ''}` : '';
  if (it.kind === 'attack' && sp) {
    const who = it.victims?.length ? it.victims.map(v => (v === ctx.hero && !ctx.multi ? 'vous' : `${v.emoji} ${esc(v.name)}`)).join(', ') : 'le vide';
    return `${mv}lance <b>${esc(sp.name)}</b>${sp.area ? ` (zone de ${sp.area.r})` : ''} sur ${who} · <span style="color:#ff8a7a">${it.min}–${it.max} dégâts${(it.n ?? 1) > 1 ? ` ×${it.n}` : ''}</span>${aft}`;
  }
  if (it.kind === 'heal' && sp?.heal) return `${mv}soigne <b>${it.healT === e ? 'lui-même' : it.healT ? esc(it.healT.name) : 'un allié'}</b> · <span style="color:#8be37a">+${sp.heal[0]}–${sp.heal[1]} PV</span>${aft}`;
  if (it.kind === 'summon') return `${mv}invoque un <b>Moustique</b>`;
  if (it.kind === 'move') return e.ai === 'melee' ? `s'approche${ctx.multi ? ' de l\'équipe' : ' de vous'} (${it.path.length} cases)` : `se repositionne (${it.path.length} cases)`;
  return 'reste sur place';
}

export function spellLine(c: Entity, sid: string) {
  const sp = SPELLS[sid]; if (!sp) return '';
  const mul = (c.dmgMul || 1) + (c.buff || 0), R2 = C.spellRange(c, sp);
  const bits = [`${sp.cost} ⚡`, sp.target === 'self' ? 'sur soi' : `portée ${sp.minR}–${R2}${sp.boost ? ` <span style="color:#7fd0ff">🎯 modifiable${R2 > sp.maxR ? ` (+${R2 - sp.maxR})` : ''}</span>` : ''}`];
  if (sp.los) bits.push('ligne de vue'); if (sp.line) bits.push('en ligne'); if (sp.area) bits.push(`zone ${sp.area.r}`);
  if (sp.dmg) bits.push(`<span style="color:#ff8a7a">${Math.round(sp.dmg[0] * mul)}–${Math.round(sp.dmg[1] * mul)} dégâts</span>`);
  if (sp.heal) bits.push(`<span style="color:#8be37a">soin ${Math.round(sp.heal[0] * (c.healMul || 1))}–${Math.round(sp.heal[1] * (c.healMul || 1))}</span>`);
  if (sp.shield) bits.push(`<span style="color:#8fd8ff">bouclier ${sp.shield[0]}–${sp.shield[1]}</span>`);
  if (sp.dot) bits.push(`poison ${sp.dot[0]}×${sp.dot[1]}`);
  if (sp.effect === 'pull') bits.push('attire'); if (sp.effect === 'push') bits.push('repousse'); if (sp.effect === 'summon') bits.push('invocation');
  if (sp.drain) bits.push(`vol de vie ${Math.round(sp.drain * 100)} %`);
  if (sp.perTurn && RULES.limits) bits.push(`${sp.perTurn}/tour`); if (sp.cd) bits.push(`recharge ${sp.cd}`);
  const cd = c.cd[sid] ? ` <span style="color:#ffcf70">(encore ${c.cd[sid]} t.)</span>` : '';
  return `<li>${sp.icon || '•'} <b>${esc(sp.name)}</b>${cd}<br><small>${bits.join(' · ')}</small></li>`;
}

/** Fiche complète d'un combattant. */
export function entityHtml(e: Entity, ctx: InfoCtx) {
  const K = KINDS[e.kind], dead = !e.alive, b = ctx.battle;
  const tag = e.team === 'hero'
    ? `${esc(K.cls ?? K.name)}${ctx.multi && e.owner ? ` · 🎮 Joueur ${e.owner + 1}` : ''} · niveau ${e.lvl}`
    : `${e.boss ? '👑 Boss · ' : ''}Monstre${K.ai ? ` · ${AI_NAME[K.ai]}` : ''}`;
  let h = `<div class="itag">${tag}${dead ? (e.regrow > 0 ? ` · <span style="color:#ffcf70">repousse dans ${e.regrow} t.</span>` : ' · <span style="color:#ff8a7a">vaincu</span>') : ''}</div>`;
  h += `<div class="ihp"><b style="width:${Math.max(0, e.hp / e.maxHp * 100)}%;background:#e84a3c"></b><span>❤ ${e.hp} / ${e.maxHp}${e.shield > 0 ? ` · 🛡️ ${e.shield}` : ''}</span></div>`;
  const st = [`⚡ ${e === b.cur ? `${e.en} / ` : ''}${e.maxEn} par tour`, `🏃 initiative ${C.iniOf(e)}`];
  if (e.team === 'hero') {
    st.push(`réserve ${e.maxRes}`, `dégâts ×${(e.dmgMul + (e.buff || 0)).toFixed(2)}`, `critique ${Math.round(e.crit * 100)} %`);
    if (e.range) st.push(`portée +${e.range}`); if (e.healMul > 1) st.push(`soins ×${e.healMul.toFixed(2)}`);
    if (e.dr) st.push(`−${Math.round(e.dr * 100)} % dégâts subis`); if (e.flatRed) st.push(`−${e.flatRed} par coup`);
    if (e.steal) st.push(`vol de vie ${Math.round(e.steal * 100)} %`);
  } else { if (e.dmgMul > 1) st.push(`dégâts ×${e.dmgMul.toFixed(2)}`); if (e.anchored) st.push('immobile'); }
  h += `<div class="istats">${st.join(' · ')}</div>`;
  const sl = statusLines(e, ctx); if (sl.length && !dead) h += `<h4>État</h4><ul>${sl.map(x => `<li>${x}</li>`).join('')}</ul>`;
  if (e.team === 'mob' && !dead && e.intent && e !== b.cur) h += `<h4>🔮 Prochain tour</h4><p>${intentText(e, ctx)}</p>`;
  const threat = b.threatBy[e.id];
  if (e.team === 'hero' && !dead && threat && threat.max > 0) h += `<h4>⚠️ Menace</h4><p>Les monstres prévoient de lui infliger <b style="color:#ff8a7a">${threat.min}–${threat.max}</b> dégâts au prochain tour.</p>`;
  if (e.trait && TRAITS[e.trait]) h += `<h4>Trait</h4><p style="color:#d6ffb0">✦ ${esc(TRAITS[e.trait].n)} : ${esc(TRAITS[e.trait].d)}</p>`;
  if (K.info) h += `<h4>Particularité</h4><p style="color:#d6ffb0">${K.info}</p>`;
  h += `<h4>Sorts</h4><ul>${e.spells.map(sid => spellLine(e, sid)).join('')}</ul>`;
  if (e.team === 'hero') {
    const eq = Object.entries(SLOTS).map(([k, n]) => { const it = e.equip[k as keyof typeof e.equip]; return `<li>${n} : ${it ? `${it.i} <b>${esc(C.instName(it))}</b><br><small>${esc(modsText(it.mods))}</small>` : '<span style="opacity:.6">vide</span>'}</li>`; }).join('');
    h += `<h4>Équipement</h4><ul>${eq}</ul><div class="istats">XP ${e.xp} / ${xpNeed(e.lvl)}</div>`;
  } else {
    const loot = LOOT[e.kind];
    h += `<h4>Récompenses</h4><p>${loot ? Object.entries(loot).map(([k, [a, z]]) => `${RES[k].i} ${a === z ? a : `${a}–${z}`}`).join(' · ') : '—'} · ${C.xpFor(e.kind, ctx.wave)} XP<br><small style="opacity:.7">+ chance de 🪨 (35 %) et 💎 (10 %)</small></p>`;
  }
  return h;
}

export function cellTitle(x: number, y: number, ctx: InfoCtx) {
  const c = C.cell(ctx.battle.board, x, y); if (!c) return 'Case';
  const T = TERRAIN[c.t]; return `${T.i} ${T.n(ctx.marsh)}`;
}

/** Fiche d'une case : terrain, occupant, moignon d'Hydre, coût pour y aller. */
export function cellHtml(x: number, y: number, ctx: InfoCtx) {
  const b = ctx.battle, c = C.cell(b.board, x, y); if (!c) return '';
  let h = `<div class="itag">Case (${x}, ${y})</div><ul>${TERRAIN[c.t].d.map(d => `<li>${d}</li>`).join('')}</ul>`;
  const o = C.entAt(b.board, x, y); if (o) h += `<p>Occupée par <a href="#" data-open="${o.id}">${o.emoji} ${esc(o.name)}</a></p>`;
  const stump = b.ents.find(e => !e.alive && e.regrow > 0 && e.x === x && e.y === y);
  if (stump) h += `<p>🐍 Moignon d'Hydre : la tête repousse dans <b>${stump.regrow}</b> tour${stump.regrow > 1 ? 's' : ''}. Une tête repousse 2 fois au plus ; achevée au feu, elle ne repousse pas.</p>`;
  const me = ctx.hero;
  if (me && me.alive && C.walkable(b.board, x, y)) {
    const p = C.pathTo(b.board, C.reachOf(b.board, me, 99), x, y);
    if (p && p.length) h += `<div class="istats">Depuis ${me.emoji} ${esc(me.name)} : ${C.pathCost(b.board, me, p)} ⚡ (${p.length} case${p.length > 1 ? 's' : ''})</div>`;
  }
  return h;
}

/** Infobulle au survol d'un combattant. */
export function tipHtml(e: Entity, ctx: InfoCtx) {
  const K = KINDS[e.kind], sl = statusIcons(e, ctx);
  const tr = e.trait && TRAITS[e.trait] ? `<div class="tsub">✦ ${esc(TRAITS[e.trait].n)} : ${esc(TRAITS[e.trait].d)}</div>` : '';
  const ki = K.info ? `<div class="tsub">${K.info}</div>` : '';
  const it = e.team === 'mob' && e.intent && e.alive ? `<div class="tsub" style="color:#ffd0c0">🔮 ${intentText(e, ctx)}</div>` : '';
  return `<b>${e.emoji} ${esc(e.name)}</b>${e.boss ? ' <span style="color:#ffd85a">· Boss</span>' : ''} ${sl}<div><span style="color:#ff8a7a">❤ ${e.hp}/${e.maxHp}</span> · <span style="color:#ffd85a">⚡ ${e.maxEn}</span>${e.shield > 0 ? ` · <span style="color:#8fd8ff">🛡️ ${e.shield}</span>` : ''}</div>${tr}${ki}${it}<div class="tsub" style="opacity:.6">Clic droit : fiche détaillée</div>`;
}
