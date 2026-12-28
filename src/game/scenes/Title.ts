// Accueil : « ▶ Jouer » et « ⚙️ Paramètres ».
// Première partie : la voix du prologue, puis le choix du nom et de la classe du héros.
import { setProjection } from '../iso';
import { initSprites, preloadSprites, TS } from '../sprites';
import { lookAct, lookHtml, NO_LOOK } from '../looks';
import { applyFx, setAmbiance } from '../ambiance';
import { Scene } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, KINDS, ORIGINS, PROLOGUE, RES, SPELLS, START_TRAITS, TRAITS } from '../../data';
import { bestScore, profile, saveProfile, settings, wipeProfile } from '../save';
import { checkVersion, onVersionChange, updateNow, upToDate, versionLine } from '../version';
import { showStats } from '../statsScreen';
import { crumb, setReportContext } from '../bugReport';
import { startCoop } from '../coopStart';
import { esc, hideScreen, playVoice, showScreen } from '../ui';

export class TitleScene extends Scene {
  private wipeArm = 0;
  private page = '';
  constructor() { super('Title'); }

  preload() { preloadSprites(this); }

  create() {
    initSprites(this);
    document.getElementById('hud')!.innerHTML = '';
    setAmbiance('titre');
    crumb('accueil');
    setReportContext(() => ({ scene: 'accueil', page: this.page }), () => (this.page === 'settings' ? this.settings() : this.home()));
    this.home();
    // la vérification répond après l'affichage : on rafraîchit la ligne de version
    onVersionChange(() => { if (!this.scene.isActive()) return; if (this.page === 'home') this.home(); else if (this.page === 'settings') this.settings(); });
  }

  private home() {
    this.page = 'home';
    const p = profile(), h = p.started ? C.heroBuild(p) : null;
    showScreen(`<h1 class="title">La Tour<br>des Âges brisés</h1>
      <p class="sub">${h ? `${h.emoji ?? KINDS[h.kind].emoji} ${esc(h.name)} · niveau ${h.lvl} · étage ${p.cur}` : 'Tactique au tour par tour'}${bestScore() ? `<br>🏆 Meilleur score : ${bestScore().toLocaleString('fr-FR')}` : ''}</p>
      <div class="menu home"><button class="btn" data-default data-act="play">▶ Jouer</button><button class="btn alt" data-act="settings">⚙️ Paramètres</button></div>
      ${this.versionHtml()}`,
    act => { if (act === 'play') this.play(); else if (act === 'update') updateNow(); else this.settings(); });
  }

  /** Ligne de version, avec un bouton de mise à jour si une version plus récente est en ligne. */
  private versionHtml() {
    return `<p class="ver">${versionLine()}${upToDate() ? '' : ' <button class="btn" data-act="update">🔄 Mettre à jour</button>'}</p>`;
  }

  /** Auteurs des images et des polices (obligatoire pour les licences CC-BY et CC-BY-SA). */
  private credits() {
    const L = (t: string, u: string) => `<a href="${u}" target="_blank" rel="noopener" style="color:var(--gold-hi)">${t}</a>`;
    const row = (i: string, n: string, d: string) => `<div class="item"><span style="font-size:24px">${i}</span><span class="grow"><b>${n}</b><small>${d}</small></span></div>`;
    showScreen(`<h1>📜 Crédits</h1><p class="sub">Merci aux artistes qui partagent leur travail librement.</p><div class="list">
      ${row('⚔️', 'Vue de dessus : décors, héros et gobelins', `${L('Tiny Swords', 'https://pixelfrog-assets.itch.io/tiny-swords')}, par Pixel Frog`)}
      ${row('👹', 'Vue de dessus : monstres du Marais et de la Faille', `${L('Tiny Swords Enemy Pack', 'https://pixelfrog-assets.itch.io/')}, par Pixel Frog`)}
      ${row('🐂', 'Grotte du Minotaure', `${L('RPG Worlds Caves', 'https://szadiart.itch.io/rpg-worlds-ca')} par Szadi art · ${L('Cave Objects', 'https://free-game-assets.itch.io/free-top-down-pixel-art-cave-objects')} et Cursed Land par CraftPix`)}
      ${row('🧭', 'Héros : l\'aventurier et l\'aventurière', `${L('The Adventurer (Male, Female)', 'https://sscary.itch.io/the-adventurer-male')}, par Sscary`)}
      ${row('🏙️', 'Ville d\'Hautefaille (étage 2)', `${L('Modern Exteriors', 'https://limezu.itch.io/modernexteriors')}, par LimeZu`)}
      ${row('🏛️', 'Musée d\'Histoire : salles', `${L('Modern Interiors', 'https://limezu.itch.io/moderninteriors')}, par LimeZu`)}
      ${row('👻', 'Musée d\'Histoire : les Échappés', `${L('Gothicvania', 'https://ansimuz.itch.io/')}, par ansimuz (CC0)`)}
      ${row('🤖', 'Tour Ombretech : les robots', `${L('Warped et Tiny RPG', 'https://ansimuz.itch.io/')}, par ansimuz (CC0)`)}
      ${row('🌳', 'Vue isométrique : décor et héros', `${L('Tiny Tactics – Battle Kit I', 'https://opengameart.org/content/tiny-tactics-battle-kit-i')}, par Gabriel « tiopalada » Lima · CC0`)}
      ${row('👹', 'Monstres', `${L('Flare', 'https://github.com/flareteam/flare-game')} : Clint Bellanger, Justin Jacobs, Stefan Beller, Vwolfdog et les artistes de Flare · CC-BY-SA 3.0`)}
      ${row('🔮', 'Chaman gobelin', `${L('FLARE Mod – Goblin Shaman', 'https://opengameart.org/content/flare-mod-goblin-shaman')}, par Short-Ribs · CC-BY 3.0`)}
      ${row('🟢', 'Slime (vue isométrique)', `${L('Slime Flare sprite sheets', 'https://opengameart.org/content/slime-flare-sprite-sheets')}, par ryan.dansie · CC-BY 3.0`)}
      ${row('🧙', 'Magicien (vue isométrique)', `${L('Isometric Hero and Creatures', 'https://opengameart.org/content/isometric-hero-and-creatures')}, par Clint Bellanger · CC-BY 3.0`)}
      ${row('🔤', 'Polices', 'Cinzel (Natanael Gama) et Alegreya Sans (Juan Pablo del Peral) · SIL Open Font License')}
      </div><p class="sub" style="font-size:13px">Les monstres ont été réduits, recolorés et cernés pour aller avec le décor. Ces images retouchées sont partagées sous ${L('CC-BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/deed.fr')}.</p>
      <div class="row"><button class="btn" data-default data-back data-act="back">↩ Retour</button></div>`, () => this.settings());
  }

  private play() {
    if (profile().started) { hideScreen(); this.scene.start('World'); return; }
    this.page = 'prologue';
    playVoice(PROLOGUE, () => this.heroForm(true));
  }

  private hc = { name: '', kind: null as string | null, skin: 'adv_m', look: { ...NO_LOOK }, origin: null as string | null, trait: 'tenace' };
  private heroForm(first = false) {
    const h = this.hc;
    showScreen(`<div class="voice"><p>Qui étais-tu ?</p></div>
      <input class="name" id="heroName" maxlength="16" placeholder="Ton nom" autocomplete="off" value="${esc(h.name)}">
      ${lookHtml(this, h.skin, h.look)}
      <div class="cards" style="margin-top:12px">${['tank', 'prie', 'lame', 'arc'].map(k => `<button class="card${h.kind === k ? ' on' : ''}" data-act="k:${k}" style="width:150px;text-align:center"><div class="ic">${KINDS[k].emoji}</div><b>${esc(KINDS[k].name)}</b></button>`).join('')}</div>
      <div class="row"><button class="btn" data-act="next" ${h.kind ? '' : 'disabled'}>Suivant ➜</button></div>`,
    act => {
      h.name = (document.getElementById('heroName') as HTMLInputElement).value;
      if (lookAct(act, h)) { this.heroForm(); return; }
      if (act.startsWith('k:')) { h.kind = act.slice(2); if (!START_TRAITS[h.kind].includes(h.trait)) h.trait = 'tenace'; this.heroForm(); return; }
      if (act === 'next' && h.kind) this.originForm();
    });
    // curseur dans le nom seulement à l'arrivée et sur ordinateur : sur téléphone, le clavier cacherait les choix
    if (first && !matchMedia('(pointer: coarse)').matches) { const input = document.getElementById('heroName') as HTMLInputElement; input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }

  /** Deuxième étape : d'où vient le héros (petit bonus) et son trait de départ. */
  private originForm() {
    const h = this.hc, fem = h.skin === 'adv_f';
    const og = Object.entries(ORIGINS).map(([k, o]) => `<button class="card${h.origin === k ? ' on' : ''}" data-act="o:${k}" style="width:160px"><div class="ic">${o.icon}</div><b>${esc(fem ? o.f : o.n)}</b><small>${esc(o.d)}</small></button>`).join('');
    const tr = START_TRAITS[h.kind!].map(k => `<button class="card${h.trait === k ? ' on' : ''}" data-act="t:${k}" style="width:160px"><b>${esc(TRAITS[k].n)}</b><small>${esc(TRAITS[k].d)}</small></button>`).join('');
    showScreen(`<div class="voice"><p>D'où venais-tu ?</p></div><div class="cards">${og}</div>
      <div class="voice" style="margin-top:14px"><p>Et qu'est-ce qui te tenait debout ?</p></div><div class="cards">${tr}</div>
      <div class="row"><button class="btn alt" data-act="back">↩ Retour</button><button class="btn" data-act="go" ${h.origin ? '' : 'disabled'}>Ouvrir les yeux</button></div>`,
    act => {
      if (act === 'back') { this.heroForm(); return; }
      if (act.startsWith('o:')) { h.origin = act.slice(2); this.originForm(); return; }
      if (act.startsWith('t:')) { h.trait = act.slice(2); this.originForm(); return; }
      if (act === 'go' && h.kind && h.origin) {
        saveProfile(C.newProfile(h.name, h.kind, { skin: TS[h.skin] ? h.skin : undefined, look: TS[h.skin] ? h.look : undefined, origin: h.origin, trait: h.trait }));
        hideScreen(); this.scene.start('World');
      }
    });
  }

  /** Accès direct : la classe du héros (ou l'équipe de démonstration), puis le donjon. */
  private classPicker() {
    this.page = 'class';
    const cards = ['tank', 'prie', 'lame', 'arc'].map((k, i) => { const K = KINDS[k]; return `<button class="card" data-key data-act="c:${k}" style="width:230px"><div class="ic">${K.emoji}</div><b>${i + 1}. ${esc(K.name)}</b><small>${esc(K.cls ?? '')} — ${esc(K.desc ?? '')}</small><small>${K.spells.map(x => SPELLS[x].icon).join(' ')} · ❤ ${K.hp} PV · ⚡ ${K.en} par tour</small></button>`; }).join('');
    showScreen(`<h1>Choisissez votre héros</h1><p class="sub">Un héros seul, niveau 1. Rien n'est sauvegardé, mais la partie compte dans les statistiques.</p><div class="cards">${cards}<button class="card" data-key data-act="c:team" style="width:230px"><div class="ic">👥</div><b>5. Équipe de démonstration</b><small>Kael (vous), Brann et Frère Ilya joués par l'IA.</small></button></div><div class="row"><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
      act => { if (act === 'back') this.settings(); else this.dungeonPicker(act.slice(2)); });
  }
  private dungeonPicker(solo: string) {
    this.page = 'dungeon';
    const list = Object.entries(DUNGEONS).filter(([, d]) => !d.hidden);
    const cards = list.map(([id, d], i) => `<button class="card" data-key data-act="d:${id}" style="width:280px"><div class="ic">${d.icon}</div><b>${i + 1}. ${esc(d.name)} ${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}</b><small>${esc(d.desc)}</small><small>${d.mobs.map(k => `${KINDS[k].emoji} ${esc(KINDS[k].name)}`).join(' · ')}</small><small>👑 ${esc(d.boss)}</small><small style="color:#ffcf70">${d.rule}</small><small>Ressources : ${d.res.map(r => RES[r].i).join(' ')}</small></button>`).join('');
    showScreen(`<h1>Choisissez le donjon</h1><div class="cards">${cards}</div><div class="row"><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
      act => { if (act === 'back') { this.classPicker(); return; } hideScreen(); this.scene.start('Expedition', { dungeon: act.slice(2), persistent: false, solo }); });
  }

  private settings() {
    this.page = 'settings';
    const row = (id: string, on: boolean, n: string, d: string) => `<div class="toggle${on ? ' on' : ''}" data-act="${id}"><span><b>${n}</b><br><small style="opacity:.75">${d}</small></span><span class="sw"></span></div>`;
    const p = profile();
    showScreen(`<h1>⚙️ Paramètres</h1><div class="list">
      <h3>Mode test</h3>
      ${row('fast', settings.fast, '⏩ Animations ×2,5', 'Aussi en jeu avec la touche V.')}
      <div class="item"><span class="grow"><b>🗺️ Vue du plateau</b><small>De dessus (nouveaux graphismes Tiny Swords) ou isométrique (l'ancienne vue).</small></span><span class="tabs" style="margin:0">${(['top', 'iso'] as const).map(v => `<button class="${settings.view === v ? 'on' : ''}" data-act="view:${v}">${v === 'top' ? 'De dessus' : 'Isométrique'}</button>`).join('')}</span></div>
      <div class="item"><span class="grow"><b>✨ Effets d'ambiance</b><small>Brume et particules animées. « Auto » les coupe si l'appareil a du mal à suivre.</small></span><span class="tabs" style="margin:0">${(['auto', 'on', 'off'] as const).map(v => `<button class="${settings.fx === v ? 'on' : ''}" data-act="fx:${v}">${v === 'auto' ? 'Auto' : v === 'on' ? 'Oui' : 'Non'}</button>`).join('')}</span></div>
      ${row('autoRooms', settings.autoRooms, '🚪 Choix automatiques entre les salles', 'Quand l\'IA joue toute l\'équipe : chemin sur la carte, feu de camp et événements choisis au hasard.')}
      <h3>Jouer à deux</h3><div class="row"><button class="btn alt" data-act="local">🤝 Coop locale</button><button class="btn alt" data-act="online">🌐 Coop en ligne</button></div>
      <h3>Apprendre</h3><div class="row"><button class="btn alt" data-act="tuto">🎓 Tutoriel</button></div>
      <h3>Accès direct (héros temporaire, la progression n'est pas gardée)</h3>
      <div class="row"><button class="btn alt" data-act="direct">⚔️ Choisir une classe et un donjon</button><button class="btn alt" data-act="stats">📊 Statistiques</button><button class="btn alt" data-act="credits">📜 Crédits</button><button class="btn alt" data-act="editor">🗺️ Éditeur de carte</button></div>
      <h3>Aventure</h3>
      <p class="sub" style="text-align:left">${p.started ? `Expéditions : ${p.stats.runs} · victoires : ${p.stats.wins}` : 'Aucune aventure commencée.'}</p>
      <h3>Version</h3>
      <p class="sub" style="text-align:left">${versionLine()}</p>
      <div class="row" style="justify-content:flex-start;margin-top:0"><button class="btn alt" data-act="checkver">🔎 Vérifier les mises à jour</button>${upToDate() ? '' : '<button class="btn" data-act="update">🔄 Mettre à jour</button>'}</div>
      <h3>Réinitialiser</h3>
      <button class="btn alt" data-act="wipe">${Date.now() - this.wipeArm < 3000 ? '⚠️ Cliquez encore pour confirmer' : '🗑️ Réinitialiser l\'aventure'}</button>
      </div><div class="row"><button class="btn" data-back data-default data-act="back">↩ Retour</button></div>`,
    act => {
      if (act === 'back') { this.home(); return; }
      if (act === 'update') { updateNow(); return; }
      if (act === 'checkver') { checkVersion().then(() => { if (this.page === 'settings') this.settings(); }); return; }
      if (act === 'fast') settings.fast = !settings.fast;
      if (act.startsWith('fx:')) { settings.fx = act.slice(3) as 'auto'; applyFx(); }
      if (act.startsWith('view:')) { settings.view = act.slice(5) as 'top'; setProjection(settings.view); }
      if (act === 'autoRooms') settings.autoRooms = !settings.autoRooms;
      if (act === 'local' || act === 'online') { startCoop(this, act === 'online', () => this.settings()); return; }
      if (act === 'tuto') { hideScreen(); this.scene.start('Expedition', { dungeon: 'tuto' }); return; }
      if (act === 'direct') { this.classPicker(); return; }
      if (act === 'editor') { window.open('editeur.html', '_blank'); return; }
      if (act === 'stats') { showStats(() => this.settings()); return; }
      if (act === 'credits') { this.credits(); return; }
      if (act === 'wipe') {
        if (Date.now() - this.wipeArm < 3000) { wipeProfile(); this.wipeArm = 0; }
        else { this.wipeArm = Date.now(); this.time.delayedCall(3000, () => { if (this.page === 'settings') this.settings(); }); }
      }
      this.settings();
    });
  }
}
