// Tableau des exploits et encyclopédie, façon bestiaire de Dofus : ce que l'on connaît s'affiche,
// le reste apparaît en noir (« ??? ») pour donner envie de le chercher.
import * as C from '../core';
import { DUNGEONS, EVENTS, ITEMS, KINDS, LOOT, RES, SLOTS, SPELLS, TRAITS } from '../data';
import { avatarOf } from './sprites';
import { bestScore, profile } from './save';
import { showStats } from './statsScreen';
import { esc, showScreen } from './ui';

type Tab = 'exploits' | 'traits' | 'kinds' | 'items' | 'events';
const TABS: [Tab, string][] = [['exploits', '📜 Exploits'], ['kinds', '🐾 Bestiaire'], ['traits', '✨ Passifs'], ['items', '⚒️ Équipements'], ['events', '❓ Événements']];

let tab: Tab = 'exploits', zone = 'foret', open: string | null = null;

/** Portrait d'un monstre (image du pack s'il y en a une, sinon émoji), noirci s'il est inconnu. */
function portrait(kind: string, known: boolean, big = false) {
  const src = avatarOf(kind), cls = `pt${big ? ' big' : ''}${known ? '' : ' unk'}`;
  return src ? `<img class="${cls}" src="${src}" alt="">` : `<span class="${cls}">${KINDS[kind].emoji}</span>`;
}
const bar = ([n, t]: [number, number]) => `<span class="cbar"><i style="width:${Math.round(100 * n / Math.max(1, t))}%"></i></span><b>${n}/${t}</b>`;

/** Ouvre le tableau des exploits (et son encyclopédie). */
export function showCodex(onClose: () => void) {
  const p = profile(), c = C.codexOf(p), prog = C.codexProgress(p);
  const tabs = `<div class="tabs">${TABS.map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab:${k}">${n}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'exploits') {
    const s = p.stats;
    const best = Object.entries(DUNGEONS).filter(([k]) => k in s.best)
      .map(([k, d]) => `<div class="item"><span>${d.icon}</span><span class="grow"><b>${esc(d.name)}</b><small>Meilleure progression : salle ${s.best[k]} sur ${d.rooms ?? 10}</small></span></div>`).join('');
    const rows: [Tab, string, [number, number]][] = [['kinds', '🐾 Monstres rencontrés', prog.kinds], ['traits', '✨ Passifs connus', prog.traits], ['items', '⚒️ Équipements possédés', prog.items], ['events', '❓ Événements vécus', prog.events]];
    body = `<p class="sub">Expéditions : ${s.runs} · victoires : ${s.wins}${bestScore() ? ` · 🏆 meilleur score ${bestScore().toLocaleString('fr-FR')}` : ''}</p>
      <h3>Encyclopédie</h3><div class="cprog">${rows.map(([k, n, v]) => `<button class="cpr" data-act="tab:${k}"><span>${n}</span>${bar(v)}</button>`).join('')}</div>
      <h3>Donjons</h3><div class="list">${best || '<p class="sub">Aucune expédition pour l\'instant.</p>'}</div>
      <div class="row"><button class="btn alt" data-act="stats">📊 Statistiques détaillées</button></div>`;
  } else if (tab === 'kinds') {
    const zones = `<div class="tabs">${C.BESTIARY.map(z => `<button class="${zone === z.id ? 'on' : ''}" data-act="zone:${z.id}">${z.icon} ${esc(z.name)}</button>`).join('')}</div>`;
    const z = C.BESTIARY.find(x => x.id === zone)!;
    if (open && z.kinds.includes(open)) body = zones + monsterCard(open, c);
    else body = `${zones}<p class="sub">Touchez un monstre pour sa fiche. Abattez-en un pour connaître ses caractéristiques.</p><div class="cgrid">${z.kinds.map(k => {
      const met = !!c.met[k], K = KINDS[k];
      return `<button class="cc${met ? '' : ' unk'}" data-act="${met ? `kind:${k}` : 'none'}">${portrait(k, met)}<b>${met ? esc(K.name.replace('Gardien · ', '')) : '???'}</b>${met ? `<small>${c.kills[k] ? `⚔️ ${c.kills[k]} vaincu${c.kills[k] > 1 ? 's' : ''}` : 'jamais vaincu'}</small>` : ''}${K.boss ? '<i class="boss">👑</i>' : ''}</button>`;
    }).join('')}</div>`;
  } else if (tab === 'traits') {
    body = `<p class="sub">Les passifs se changent à l'✨ Autel des Échos, au nord du hameau. Ceux en noir restent à découvrir : à l'autel, ou auprès d'un certain spectre…</p><div class="list">${Object.entries(TRAITS).map(([k, t]) => {
      const known = !!c.traits[k], who = p.roster.filter(b => b.trait === k).map(b => esc(b.name)).join(', ');
      return `<div class="item${known ? '' : ' unk'}"><span>${known ? '✨' : '❔'}</span><span class="grow"><b>${known ? esc(t.n) : '???'}</b><small>${known ? esc(t.d) : 'Passif inconnu.'}${who ? ` · porté par ${who}` : ''}</small></span></div>`;
    }).join('')}</div>`;
  } else if (tab === 'items') {
    body = `<p class="sub">Tout objet possédé une fois (fabriqué, trouvé ou fusionné) est noté ici.</p>${(Object.keys(SLOTS) as (keyof typeof SLOTS)[]).map(sl => `<h3>${esc(SLOTS[sl] === "Anneau" ? "Anneaux" : SLOTS[sl] + "s")}</h3><div class="list">${ITEMS.filter(it => it.slot === sl).map(it => {
      const known = !!c.items[it.id];
      const cost = Object.entries(it.cost).map(([k, n]) => `${RES[k]?.i ?? k} ${n}`).join(' · ');
      return `<div class="item${known ? '' : ' unk'}"><span class="${known ? '' : 'pt unk'}">${it.i}</span><span class="grow"><b>${known ? esc(it.n) : '???'}</b><small>${known ? esc(it.d) : 'Objet inconnu.'}</small>${known ? `<small>Fabrication : ${cost}</small>` : ''}</span></div>`;
    }).join('')}</div>`).join('')}`;
  } else {
    body = `<div class="list">${EVENTS.map(ev => {
      const known = !!c.events[ev.id];
      return `<div class="item${known ? '' : ' unk'}"><span class="${known ? '' : 'pt unk'}">${ev.i}</span><span class="grow"><b>${known ? esc(ev.t) : '???'}</b><small>${known ? `${esc(ev.x)}<br>Choix : ${ev.c.map(ch => esc(ch.l)).join(' · ')}` : 'Événement jamais rencontré.'}</small></span></div>`;
    }).join('')}</div>`;
  }
  showScreen(`<h1>📜 Tableau des exploits</h1>${tabs}${body}<div class="row"><button class="btn" data-default data-back data-act="back">${open ? '↩ Retour' : '↩ Fermer'}</button></div>`, act => {
    const [a, b] = act.split(':');
    if (a === 'back') { if (open) { open = null; showCodex(onClose); } else onClose(); return; }
    if (a === 'stats') { showStats(() => showCodex(onClose)); return; }
    if (a === 'tab') { tab = b as Tab; open = null; }
    if (a === 'zone') { zone = b; open = null; }
    if (a === 'kind') open = b;
    showCodex(onClose);
  });
}

/** Fiche d'un monstre, façon bestiaire : portrait, caractéristiques, sorts, butin, lieu. */
function monsterCard(k: string, c: C.Codex) {
  const K = KINDS[k], kills = c.kills[k] || 0, z = C.BESTIARY.find(x => x.kinds.includes(k))!;
  const head = `<div class="mcard">${portrait(k, true, true)}<div><b>${esc(K.name)}</b>${K.boss ? ' <span class="tag">👑 Boss</span>' : ''}<small>${z.icon} ${esc(z.name)} · ⚔️ ${kills} vaincu${kills > 1 ? 's' : ''}</small></div></div>`;
  if (!kills) return `${head}<p class="sub">Abattez-en un pour connaître ses caractéristiques, ses sorts et son butin.</p>`;
  const spells = K.spells.map(s => { const sp = SPELLS[s]; return sp ? `<li><b>${esc(sp.name)}</b>${sp.dmg ? ` · ${sp.dmg[0]}–${sp.dmg[1]} dégâts` : ''} · ${sp.maxR === 0 ? 'autour de lui' : `portée ${sp.minR}–${sp.maxR}${sp.boost ? ' 🎯' : ''}`}</li>` : ''; }).join('');
  const loot = Object.entries(LOOT[k] || {}).map(([r, [a, b]]) => `<span class="bagc">${RES[r]?.i ?? r} ${RES[r]?.n ?? r} ${a === b ? a : `${a}–${b}`}</span>`).join(' ');
  return `${head}
    <div class="mstats"><span>❤️ ${K.hp} PV</span><span>🏃 Initiative ${K.ini ?? 8}</span><span>⚡ ${K.pa} PA</span><span>👣 ${K.pm} PM</span></div>
    ${K.info ? `<p class="sub" style="text-align:left">${esc(K.info)}</p>` : ''}
    <h3>Sorts</h3><ul class="mspells">${spells}</ul>
    <h3>Butin</h3><div>${loot || '<span class="sub">Rien de particulier.</span>'}</div>
    <p class="sub" style="text-align:left;font-size:12.5px">Tous les monstres peuvent aussi lâcher ${RES.pierre.i} ${esc(RES.pierre.n)} (35 %) et ${RES.cristal.i} ${esc(RES.cristal.n)} (5 %) ; les élites, ${RES.eclat?.i ?? '✨'} ${esc(RES.eclat?.n ?? "Éclat d'écho")} (20 %).</p>
    <p class="sub" style="font-size:12px">PV à la première salle : ils augmentent salle après salle.</p>`;
}
