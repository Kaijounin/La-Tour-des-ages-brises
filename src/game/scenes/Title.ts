// Accueil : « ▶ Jouer » et « ⚙️ Paramètres ».
// Première partie : la voix du prologue, puis le choix du nom et de la classe du héros.
import { Scene } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, KINDS, PROLOGUE } from '../../data';
import { profile, saveProfile, settings, wipeProfile } from '../save';
import { esc, hideScreen, showScreen } from '../ui';

export class TitleScene extends Scene {
  private wipeArm = 0;
  private page = '';
  constructor() { super('Title'); }

  create() {
    document.getElementById('hud')!.innerHTML = '';
    this.home();
  }

  private home() {
    this.page = 'home';
    const p = profile(), h = p.started ? C.heroBuild(p) : null;
    showScreen(`<h1 class="title">La Tour<br>des Âges brisés</h1>
      <p class="sub">${h ? `${h.emoji ?? KINDS[h.kind].emoji} ${esc(h.name)} · niveau ${h.lvl} · étage ${p.cur}` : 'Tactique au tour par tour'}</p>
      <div class="menu"><button class="btn" data-default data-act="play">▶ Jouer</button><button class="btn alt" data-act="settings">⚙️ Paramètres</button></div>`,
    act => { if (act === 'play') this.play(); else this.settings(); });
  }

  private play() {
    if (profile().started) { hideScreen(); this.scene.start('World'); return; }
    this.page = 'prologue';
    this.voice(PROLOGUE, () => this.heroForm());
  }

  /** Texte de la voix, ligne par ligne (clic ou Entrée pour avancer). */
  private voice(lines: string[], done: () => void) {
    let i = 0;
    const show = () => {
      if (i >= lines.length) { done(); return; }
      const shown = lines.slice(Math.max(0, i - 2), i + 1);
      showScreen(`<div class="voice" data-act="next" data-default>${shown.map((l, j) => `<p class="${j < shown.length - 1 ? 'old' : ''}">${esc(l)}</p>`).join('')}</div><p class="sub">Cliquez pour continuer · <span data-act="skip" style="text-decoration:underline;cursor:pointer">passer</span></p>`,
        act => { if (act === 'skip') i = lines.length; else i++; show(); });
    };
    show();
  }

  private heroForm(name = '', pick: string | null = null) {
    showScreen(`<div class="voice"><p>Qui étais-tu ?</p></div>
      <input class="name" id="heroName" maxlength="16" placeholder="Ton nom" autocomplete="off" value="${esc(name)}">
      <div class="cards" style="margin-top:14px">${['tank', 'prie', 'lame'].map(k => `<button class="card${pick === k ? ' on' : ''}" data-act="k:${k}" style="width:180px;text-align:center"><div class="ic">${KINDS[k].emoji}</div><b>${esc(KINDS[k].name)}</b></button>`).join('')}</div>
      <div class="row"><button class="btn" data-act="go" ${pick ? '' : 'disabled'}>Ouvrir les yeux</button></div>
      <p class="sub" style="font-size:13px">La personnalisation complète du héros viendra plus tard.</p>`,
    act => {
      const input = document.getElementById('heroName') as HTMLInputElement;
      if (act.startsWith('k:')) { this.heroForm(input.value, act.slice(2)); return; }
      if (act === 'go' && pick) { saveProfile(C.newProfile(input.value, pick)); hideScreen(); this.scene.start('World'); }
    });
    const input = document.getElementById('heroName') as HTMLInputElement;
    input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  }

  private settings() {
    this.page = 'settings';
    const row = (id: string, on: boolean, n: string, d: string) => `<div class="toggle${on ? ' on' : ''}" data-act="${id}"><span><b>${n}</b><br><small style="opacity:.75">${d}</small></span><span class="sw"></span></div>`;
    const p = profile();
    showScreen(`<h1>⚙️ Paramètres</h1><div class="list">
      <h3>Mode test</h3>
      ${row('autoHero', settings.autoHero, '🤖 L\'IA joue aussi votre héros', 'Aussi en jeu avec la touche P.')}
      ${row('fast', settings.fast, '⏩ Animations ×2,5', 'Aussi en jeu avec la touche V.')}
      ${row('autoRooms', settings.autoRooms, '🚪 Choix automatiques entre les salles', 'Quand l\'IA joue toute l\'équipe : portes, feu de camp et événements choisis au hasard.')}
      <h3>Accès direct (héros temporaire, rien n'est sauvegardé)</h3>
      <div class="row">${['foret', 'marais'].map(d => `<button class="btn alt" data-act="direct:${d}">${DUNGEONS[d].icon} ${esc(DUNGEONS[d].name)}</button>`).join('')}</div>
      <h3>Aventure</h3>
      <p class="sub" style="text-align:left">${p.started ? `Expéditions : ${p.stats.runs} · victoires : ${p.stats.wins}` : 'Aucune aventure commencée.'}</p>
      <button class="btn alt" data-act="wipe">${Date.now() - this.wipeArm < 3000 ? '⚠️ Cliquez encore pour confirmer' : '🗑️ Réinitialiser l\'aventure'}</button>
      </div><div class="row"><button class="btn" data-back data-default data-act="back">↩ Retour</button></div>`,
    act => {
      if (act === 'back') { this.home(); return; }
      if (act === 'autoHero') settings.autoHero = !settings.autoHero;
      if (act === 'fast') settings.fast = !settings.fast;
      if (act === 'autoRooms') settings.autoRooms = !settings.autoRooms;
      if (act.startsWith('direct:')) { hideScreen(); this.scene.start('Expedition', { dungeon: act.slice(7), persistent: false }); return; }
      if (act === 'wipe') {
        if (Date.now() - this.wipeArm < 3000) { wipeProfile(); this.wipeArm = 0; }
        else { this.wipeArm = Date.now(); this.time.delayedCall(3000, () => { if (this.page === 'settings') this.settings(); }); }
      }
      this.settings();
    });
  }
}
