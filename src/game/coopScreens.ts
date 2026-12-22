// Préparation de la coopération : répartition des héros entre les deux joueurs,
// choix du donjon, et salon en ligne (héberger / rejoindre avec un code à 4 caractères).
import { DUNGEONS, KINDS, SPELLS } from '../data';
import { net } from './net';
import { esc, showScreen } from './ui';

/** Équipe de coop : [classe, joueur (0 ou 1)]. */
export type CoopTeam = [string, number][];
export interface CoopStart { dungeon: string; coop: { team: CoopTeam; seed: number; bags: Record<number, Record<string, number>>; online: boolean } }

const ORDER = ['tank', 'prie', 'lame', 'arc'];
let team: CoopTeam = [['tank', 0], ['prie', 1], ['lame', 0]];
const ownerOf = (k: string) => (team.find(t => t[0] === k) ?? [k, -1])[1];
const setOwner = (k: string, o: number) => { team = ORDER.map(x => (x === k ? [x, o] : team.find(t => t[0] === x) ?? [x, -1]) as [string, number]).filter(t => t[1] >= 0); };
const teamOk = () => team.some(t => t[1] === 0) && team.some(t => t[1] === 1);
const bagText = (b: Record<string, number>) => Object.entries(b).filter(([, n]) => n > 0).map(([k, n]) => `${SPELLS[k]?.icon ?? k}×${n}`).join(' ') || 'vide';

function teamRows(editable: boolean, labels: [string, string] = ['J1', 'J2']) {
  return ORDER.map(k => {
    const K = KINDS[k], o = ownerOf(k);
    const seg = ([[-1, '—'], [0, labels[0]], [1, labels[1]]] as [number, string][]).map(([v, l]) => `<button data-act="o:${k}:${v}" class="${o === v ? `on o${v}` : ''}" ${editable ? '' : 'disabled'}>${l}</button>`).join('');
    return `<div class="item"><span style="font-size:28px">${K.emoji}</span><span class="grow"><b>${esc(K.name)}</b><small>${esc(K.cls ?? '')} · ❤ ${K.hp} · ⚡ ${K.en}</small></span><span class="seg">${seg}</span></div>`;
  }).join('');
}

/** Coop locale : deux joueurs sur le même écran, chacun joue ses héros à son tour. */
export function localCoop(o: { dungeon?: string; bag: Record<string, number>; back: () => void; go: (d: CoopStart) => void }) {
  const draw = () => {
    showScreen(`<h1>🤝 Coopération locale</h1><p class="sub">Deux joueurs sur le même écran : chacun contrôle ses héros et prend la souris à son tour.<br>Choisissez qui joue quel héros.</p>
      <div class="list">${teamRows(true)}</div><p class="sub miss">${teamOk() ? '' : 'Chaque joueur doit contrôler au moins un héros.'}</p>
      <div class="row"><button class="btn" data-default data-act="go" ${teamOk() ? '' : 'disabled'}>${o.dungeon ? `⚔️ Entrer : ${DUNGEONS[o.dungeon].icon} ${esc(DUNGEONS[o.dungeon].name)}` : 'Choisir le donjon ▶'}</button><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
    act => {
      const [a, k, v] = act.split(':');
      if (a === 'o') { setOwner(k, +v); draw(); return; }
      if (a === 'back') { o.back(); return; }
      if (a === 'go') {
        const start = (dungeon: string) => o.go({ dungeon, coop: { team: team.slice(), seed: (Math.random() * 4294967296) >>> 0, bags: { 0: o.bag }, online: false } });
        if (o.dungeon) start(o.dungeon); else pickDungeon(start, draw);
      }
    });
  };
  draw();
}

function pickDungeon(done: (id: string) => void, back: () => void) {
  const list = Object.entries(DUNGEONS).filter(([, d]) => !d.hidden);
  showScreen(`<h1>Choisissez le donjon</h1><div class="cards">${list.map(([id, d], i) => `<button class="card" data-key data-act="d:${id}" style="width:260px"><div class="ic">${d.icon}</div><b>${i + 1}. ${esc(d.name)} ${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}</b><small>${esc(d.desc)}</small><small>👑 ${esc(d.boss)}</small></button>`).join('')}</div><div class="row"><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
    act => { if (act === 'back') back(); else done(act.slice(2)); });
}

/** Coop en ligne : salon d'attente, puis lancement simultané chez l'hôte et l'invité. */
export function onlineCoop(o: { dungeon?: string; bag: Record<string, number>; back: () => void; go: (d: CoopStart) => void }) {
  let dungeon = o.dungeon ?? 'foret', guestBag: Record<string, number> | null = null, code = '';
  const leave = () => { net.reset(); net.onChange = () => {}; o.back(); };
  const sendLobby = () => net.send({ t: 'lobby', team, dungeon });
  const choose = () => {
    showScreen(`<h1>🌐 Coop en ligne</h1><p class="sub">Jouez à deux, chacun sur son ordinateur. Il faut une connexion internet.</p>
      <div class="menu"><button class="btn" data-act="host">🏠 Héberger une partie</button></div>
      <div class="row"><input class="name" id="netCode" maxlength="4" placeholder="CODE" autocomplete="off" spellcheck="false" style="min-width:120px;text-transform:uppercase;letter-spacing:.2em" value="${esc(code)}"><button class="btn" data-act="join">🔗 Rejoindre</button></div>
      <p class="sub" style="font-size:13px">L'hôte reçoit un code de 4 caractères à transmettre à son ami. L'ami le tape ici puis clique Rejoindre.<br>🎒 Votre sac : ${bagText(o.bag)}</p>
      <div class="row"><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
    act => {
      const inp = document.getElementById('netCode') as HTMLInputElement | null;
      if (act === 'back') { leave(); return; }
      if (act === 'host') { net.host(); lobby(); return; }
      if (act === 'join') { code = inp?.value ?? ''; if (net.join(code)) lobby(); else inp?.focus(); }
    });
    const inp = document.getElementById('netCode') as HTMLInputElement;
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') (document.querySelector('#ui [data-act="join"]') as HTMLElement).click(); });
  };
  const lobby = () => {
    net.onChange = draw;
    net.onMsg = m => {
      if (m.t === 'hello' && net.role === 'host') { guestBag = m.bag || {}; sendLobby(); draw(); }
      if (m.t === 'lobby' && net.role === 'guest') { team = m.team; dungeon = m.dungeon; draw(); }
      if (m.t === 'start' && net.role === 'guest') { net.onMsg = mm => net.pending.push(mm); o.go({ dungeon: m.dungeon, coop: { team: m.team, seed: m.seed, bags: m.bags, online: true } }); }
    };
    net.onGone = () => { guestBag = null; draw(); };
    draw();
  };
  let helloSent = false;
  const draw = () => {
    const host = net.role === 'host', connected = net.connected;
    if (connected && net.role === 'guest' && !helloSent) { helloSent = true; net.send({ t: 'hello', bag: o.bag }); }
    const dgs = o.dungeon ? `<p class="sub">${DUNGEONS[o.dungeon].icon} ${esc(DUNGEONS[o.dungeon].name)}</p>`
      : `<div class="tabs">${Object.entries(DUNGEONS).filter(([, d]) => !d.hidden).map(([id, d]) => `<button data-act="dg:${id}" class="${dungeon === id ? 'on' : ''}" ${host ? '' : 'disabled'}>${d.icon} ${esc(d.name)}</button>`).join('')}</div>`;
    const ok = connected && teamOk();
    showScreen(`<h1>🌐 Coop en ligne</h1><div class="netcode">${net.code || '····'}</div><p class="sub">${net.status}</p>
      <div class="list">${teamRows(host, ['J1 (hôte)', 'J2'])}</div>${dgs}
      <p class="sub" style="font-size:13px">🎒 Votre sac : ${bagText(o.bag)}${host && guestBag ? ` · sac du Joueur 2 : ${bagText(guestBag)}` : ''}</p>
      <div class="row">${host ? `<button class="btn" data-default data-act="start" ${ok ? '' : 'disabled'}>${!connected ? '⏳ En attente du Joueur 2…' : teamOk() ? '⚔️ Lancer la partie' : 'Chaque joueur doit avoir un héros'}</button>` : ''}<button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
    act => {
      const [a, k, v] = act.split(':');
      if (a === 'back') { leave(); return; }
      if (!host) return;
      if (a === 'o') { setOwner(k, +v); sendLobby(); draw(); }
      if (a === 'dg') { dungeon = k; sendLobby(); draw(); }
      if (a === 'start' && ok) {
        const seed = (Math.random() * 4294967296) >>> 0, bags = { 0: o.bag, 1: guestBag ?? {} };
        net.send({ t: 'start', seed, team, dungeon, bags });
        o.go({ dungeon, coop: { team: team.slice(), seed, bags, online: true } });
      }
    });
  };
  choose();
}
