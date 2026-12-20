// Scène principale : une expédition complète dans un donjon.
// Le moteur (src/core) calcule tout et émet des événements ; la scène les rejoue un à un,
// puis affiche l'écran de la phase en cours (niveau, portes, feu de camp, événement, forge…).
import { Scene, type GameObjects } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, FUSE_COST, ITEMS, RES, ROOMS, SPELLS, STANCES, modsText } from '../../data';
import type { ItemInstance } from '../../data/types';
import type { Battle, BattleEvent, Entity } from '../../core';
import { depthOf, TH, TW, toCell, toScreen, type IsoView } from '../iso';
import { esc, hideScreen, screenOpen, showScreen } from '../ui';

/** État affiché d'un combattant (peut être en retard sur le moteur pendant les animations). */
interface Disp { x: number; y: number; hp: number; alive: boolean; alpha: number; emoji: GameObjects.Text; intent: GameObjects.Text }

const TERRAIN_COLOR: Record<string, number> = { g: 0x4f8a3c, m: 0x6b4f2e, p: 0x5d8a2a, d: 0xb99b62, w: 0x2f6fa8, r: 0x4f8a3c, t: 0x4f8a3c };
const MARSH_COLOR: Record<string, number> = { g: 0x4a6a3a, m: 0x5a4328, p: 0x6a8a1a, w: 0x3a5a4a };
const INTENT_ICON: Record<string, string> = { attack: '⚔️', heal: '💚', summon: '🐣', move: '👣', wait: '💤' };
const STATUS_TXT: Record<string, string> = {
  taunt: 'Provoqué !', root: '🌿 Immobilisé', dot: '☠️ Empoisonné', mark: '🎯 Marqué', riposte: '🔁 En garde', rage: '💢 Rage',
  hot: '⏳ Soin continu', guard: '🤝 Protégé', cleanse: '🧴 Purifié', bleed: '🩸 Saigne', energy: '+3 ⚡'
};
const resIcon = (k: string) => RES[k]?.i ?? k;
const costHtml = (c: Record<string, number>, inv: Record<string, number>) =>
  Object.entries(c).map(([k, v]) => `<span class="${(inv[k] || 0) < v ? 'miss' : ''}">${resIcon(k)} ${v}</span>`).join(' ');

export class ExpeditionScene extends Scene {
  private view: IsoView = { ox: 512, oy: 330, z: 1, rot: 0, n: 12 };
  private rng = new C.Rng(Date.now() >>> 0);
  private factory = C.newFactory();
  private dungeon = 'foret';
  private exp!: C.Expedition;
  private battle: Battle | null = null;
  private queue: BattleEvent[] = [];
  private playing = false;
  private disp = new Map<number, Disp>();
  private selected: string | null = null;
  private hover: { x: number; y: number } | null = null;
  private gGround!: GameObjects.Graphics;
  private gFx!: GameObjects.Graphics;
  private gEnts!: GameObjects.Graphics;
  private hud!: GameObjects.Text;
  private info!: GameObjects.Text;
  private bar: GameObjects.Text[] = [];
  /** Écran secondaire ouvert par-dessus la phase (équipement depuis les portes). */
  private sub: 'equip' | null = null;
  private wsHero = 0;
  private fuseSel: ItemInstance[] = [];
  /** Mode test : l'IA joue aussi votre héros (touche P). */
  private autoHero = (() => { try { return localStorage.getItem('tour_autohero') === '1'; } catch { return false; } })();

  constructor() { super('Expedition'); }

  create() {
    this.gGround = this.add.graphics();
    this.gFx = this.add.graphics().setDepth(1);
    this.gEnts = this.add.graphics().setDepth(2);
    this.hud = this.add.text(16, 12, '', { fontFamily: 'system-ui, sans-serif', fontSize: '17px', color: '#ffe9a8', fontStyle: 'bold' }).setDepth(5000);
    this.info = this.add.text(512, 640, '', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#e8f0f0', align: 'center', wordWrap: { width: 940 } }).setOrigin(0.5, 0).setDepth(5000);
    this.add.text(1008, 12, 'Molette / + − : zoom · R / T : rotation · P : IA joue le héros · V : vitesse', { fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#9fb4b8' }).setOrigin(1, 0).setDepth(5000);
    this.input.on('pointermove', (p: { x: number; y: number }) => { this.hover = toCell(this.view, p.x, p.y + (TH / 2) * this.view.z); });
    this.input.on('pointerdown', (p: { x: number; y: number; rightButtonDown(): boolean }) => {
      if (p.rightButtonDown()) { this.selectSpell(null); return; }
      const c = toCell(this.view, p.x, p.y + (TH / 2) * this.view.z);
      if (c) this.act(c.x, c.y);
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.zoom(dy > 0 ? -0.1 : 0.1));
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev.key));
    this.setFast(this.fast, true);
    if (import.meta.env.DEV) (window as unknown as { scene: unknown }).scene = this;
    this.newExpedition();
  }

  // ------------------------------------------------------------ expédition

  /** Votre héros (Lame) et deux compagnons joués par l'IA. */
  private makeParty() {
    const mk = (kind: string, name: string, ai: boolean, stance?: string, trait?: string) => {
      const h = C.makeEntity(this.factory, kind, 0, 0, 'hero');
      h.name = name; h.trait = trait ?? null;
      if (ai && stance) { h.controller = 'ai'; h.stance = stance; h.ai = STANCES[stance].ai; }
      return h;
    };
    const hero = mk('lame', 'Kael', false, undefined, 'tenace');
    this.applyAuto(hero);
    return [hero, mk('tank', 'Brann', true, 'protecteur', 'rempart'), mk('prie', 'Sœur Ilya', true, 'soutien', 'priere')];
  }

  /** Animations accélérées ×2,5 (touche V), retenu d'une partie à l'autre. */
  private fast = (() => { try { return localStorage.getItem('tour_fast') === '1'; } catch { return false; } })();
  private setFast(on: boolean, quiet = false) {
    this.fast = on;
    this.time.timeScale = this.tweens.timeScale = on ? 2.5 : 1;
    try { localStorage.setItem('tour_fast', on ? '1' : '0'); } catch { /* stockage indisponible */ }
    if (!quiet) this.float(512, 90, on ? '⏩ Vitesse ×2,5' : '▶ Vitesse normale', '#ffe9a8', 20);
  }

  private applyAuto(h: Entity) {
    h.controller = this.autoHero ? 'ai' : 'human';
    if (this.autoHero) { h.stance = 'agressif'; h.ai = STANCES.agressif.ai; } else h.stance = undefined;
  }

  /** Active ou coupe l'IA sur votre héros ; elle reprend la main tout de suite si c'est son tour. */
  private toggleAuto() {
    this.autoHero = !this.autoHero;
    try { localStorage.setItem('tour_autohero', this.autoHero ? '1' : '0'); } catch { /* stockage indisponible */ }
    this.applyAuto(this.exp.party[0]);
    this.float(512, 90, this.autoHero ? '🤖 IA aux commandes' : '🎮 Vous reprenez la main', '#ffe9a8', 20);
    if (this.autoHero && this.battle && this.exp.phase === 'battle' && !this.playing && this.queue.length === 0 && this.battle.cur === this.exp.party[0]) {
      this.selectSpell(null); this.battle.advance(); this.exp.afterBattleStep(); this.play();
    }
    if (screenOpen() && this.exp.phase === 'levelup') this.renderPhase();
  }

  private newExpedition() {
    hideScreen(); this.sub = null;
    this.factory = C.newFactory();
    this.exp = new C.Expedition({
      rng: this.rng, factory: this.factory, dungeon: this.dungeon, party: this.makeParty(), bag: { potion: 1, bomb: 1 },
      emit: ev => this.queue.push(ev), onRoom: b => this.setupRoom(b)
    });
    this.exp.start();
    this.play();
  }

  /** Nouvelle salle : affichage des combattants à leur position de départ. */
  private setupRoom(b: Battle) {
    for (const d of this.disp.values()) { d.emoji.destroy(); d.intent.destroy(); }
    this.disp.clear();
    this.battle = b;
    this.selectSpell(null);
    for (const e of b.ents) this.addDisp(e);
    this.drawGround();
  }

  private addDisp(e: Entity) {
    const style = { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: `${Math.round(26 * e.size)}px` };
    const d: Disp = {
      x: e.x, y: e.y, hp: e.hp, alive: e.alive, alpha: 1,
      emoji: this.add.text(0, 0, e.emoji, style).setOrigin(0.5, 1),
      intent: this.add.text(0, 0, '', { fontFamily: style.fontFamily, fontSize: '15px', color: '#ffd0c0', backgroundColor: '#00000088', padding: { x: 3, y: 1 } }).setOrigin(0.5, 1)
    };
    this.disp.set(e.id, d);
    return d;
  }

  // ------------------------------------------------------------ rejeu des événements

  private play() {
    if (this.playing) return;
    const ev = this.queue.shift();
    if (!ev) { this.syncAll(); this.afterAnimations(); return; }
    this.playing = true;
    const ms = this.apply(ev);
    this.time.delayedCall(ms, () => { this.playing = false; this.play(); });
  }

  /** Les animations sont finies : on affiche la phase en cours. */
  private afterAnimations() {
    this.refreshHud();
    this.refreshBar();
    if (this.exp.phase === 'battle') { hideScreen(); return; }
    this.renderPhase();
  }

  private apply(ev: BattleEvent): number {
    const D = (e: Entity) => this.disp.get(e.id) ?? this.addDisp(e);
    switch (ev.type) {
      case 'turn': this.refreshHud(ev.e); this.refreshBar(); return ev.e.controller === 'human' ? 0 : 120;
      case 'move': {
        const d = D(ev.e), steps = ev.path.slice(), dur = ev.how === 'leap' ? 300 : ev.how === 'walk' ? 110 : 90;
        const stepTo = () => { const s = steps.shift(); if (s) this.tweens.add({ targets: d, x: s[0], y: s[1], duration: dur, onComplete: stepTo }); };
        stepTo();
        return ev.path.length * dur + 30;
      }
      case 'cast': {
        const sp = SPELLS[ev.sid], { sx, sy } = toScreen(this.view, ev.tx, ev.ty);
        this.float(sx, sy - 40, `${sp.icon ?? '✦'} ${sp.name}`, '#ffffff', 15);
        this.flash(sx, sy, sp.heal || sp.shield ? 0x9bffb0 : sp.fx === 'fire' ? 0xff8a1f : 0xffe9a8);
        return 260;
      }
      case 'hit': { const d = D(ev.tgt); d.hp = Math.max(0, d.hp - ev.dmg); this.floatOn(ev.tgt, `-${ev.dmg}`, ev.crit ? '#ffe040' : '#ff6a5a', ev.crit ? 26 : 20); this.cameras.main.shake(ev.crit ? 160 : 80, ev.crit ? 0.006 : 0.003); return 200; }
      case 'heal': { if (ev.amount <= 0) return 0; const d = D(ev.e); d.hp = Math.min(ev.e.maxHp, d.hp + ev.amount); this.floatOn(ev.e, `+${ev.amount}`, '#6bff7a', 17); return 140; }
      case 'shield': this.floatOn(ev.tgt, `🛡️ -${ev.absorbed}`, '#8fd8ff', 15); return 120;
      case 'guard': this.floatOn(ev.tgt, `🤝 ${ev.amount}`, '#8fd8ff', 14); return 80;
      case 'energy': this.floatOn(ev.e, `+${ev.amount} ⚡`, '#ffe27a', 15); return 80;
      case 'tenace': { D(ev.e).hp = 1; this.floatOn(ev.e, '👻 Âme accrochée !', '#d9c8ff', 16); return 300; }
      case 'riposte': this.floatOn(ev.src, 'RIPOSTE !', '#ffd85a', 16); return 150;
      case 'status': this.floatOn(ev.e, STATUS_TXT[ev.what] ?? '', '#ffcf70', 14); return STATUS_TXT[ev.what] ? 90 : 0;
      case 'poison': this.floatOn(ev.e, '☠️ Poison', '#9be36a', 14); return 120;
      case 'explode': { const { sx, sy } = toScreen(this.view, ev.e.x, ev.e.y); this.flash(sx, sy, 0x9be36a, 2); this.cameras.main.shake(200, 0.01); return 200; }
      case 'kill': { const d = D(ev.e); d.alive = false; this.tweens.add({ targets: d, alpha: 0, duration: 260 }); return 280; }
      case 'summon': case 'regrow': {
        const e = ev.e, d = D(e); d.x = e.x; d.y = e.y; d.alive = true; d.alpha = 1; d.hp = ev.type === 'regrow' ? Math.round(e.maxHp * 0.6) : e.maxHp;
        this.floatOn(e, ev.type === 'regrow' ? '🐍 Repousse !' : '🐣', '#9be36a', 15); return 220;
      }
      case 'morph': { const d = D(ev.to); d.alive = true; d.hp = ev.to.maxHp; this.floatOn(ev.to, '🌀 Nouvelle forme !', '#c9a0ff', 18); return 400; }
      case 'loot': { const t = Object.entries(ev.got).filter(([, n]) => n > 0).map(([k, n]) => `+${n} ${resIcon(k)}`).join(' '); if (t) this.floatOn(ev.e, t, '#ffe9a8', 13, -30); return 60; }
      case 'levelup': this.floatOn(ev.e, `NIVEAU ${ev.e.lvl} !`, '#e0c0ff', 20); return 300;
      case 'end': return 300;
    }
    return 0;
  }

  /** Fin des animations : l'affichage reprend exactement l'état du moteur. */
  private syncAll() {
    if (!this.battle) return;
    for (const e of this.battle.ents) {
      const d = this.disp.get(e.id) ?? this.addDisp(e);
      d.x = e.x; d.y = e.y; d.hp = e.hp; d.alive = e.alive; d.alpha = e.alive ? 1 : 0;
    }
  }

  private float(x: number, y: number, txt: string, color: string, size = 18) {
    if (!txt) return;
    const t = this.add.text(x, y, txt, { fontFamily: 'system-ui, sans-serif', fontSize: `${size}px`, color, fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(4000);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1000, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }
  private floatOn(e: Entity, txt: string, color: string, size = 18, dy = 0) {
    const d = this.disp.get(e.id), { sx, sy } = toScreen(this.view, d?.x ?? e.x, d?.y ?? e.y);
    this.float(sx + (Math.random() * 16 - 8), sy - 46 * e.size * this.view.z + dy, txt, color, size);
  }
  private flash(x: number, y: number, color: number, r = 1) {
    const c = this.add.circle(x, y, 8, color, 0.6).setDepth(3000);
    this.tweens.add({ targets: c, radius: TW * 0.7 * r * this.view.z, alpha: 0, duration: 350, onComplete: () => c.destroy() });
  }

  // ------------------------------------------------------------ combat : actions du joueur

  private humanTurn() { return this.exp.phase === 'battle' && !!this.battle?.waitingHuman() && !this.playing && this.queue.length === 0; }

  private act(x: number, y: number) {
    if (!this.humanTurn() || screenOpen()) return;
    const b = this.battle!;
    const ok = this.selected ? b.humanCast(this.selected, x, y) : b.humanMove(x, y);
    if (!ok) return;
    if (this.selected) this.selectSpell(null);
    this.exp.afterBattleStep();
    this.play();
  }

  private endTurn() {
    if (!this.humanTurn()) return;
    this.selectSpell(null);
    this.battle!.humanEndTurn();
    this.exp.afterBattleStep();
    this.play();
  }

  private selectSpell(sid: string | null) { this.selected = sid && this.selected !== sid ? sid : null; this.refreshBar(); }

  private zoom(d: number) { this.view.z = Math.max(0.6, Math.min(1.6, +(this.view.z + d).toFixed(2))); this.drawGround(); }
  private rotate(d: number) { this.view.rot = (this.view.rot + d + 4) & 3; this.drawGround(); }

  private onKey(k: string) {
    if (k === '+' || k === '=') return this.zoom(0.1);
    if (k === '-') return this.zoom(-0.1);
    if (k === 'r' || k === 'R') return this.rotate(1);
    if (k === 't' || k === 'T') return this.rotate(-1);
    if (k === 'p' || k === 'P') return this.toggleAuto();
    if (k === 'v' || k === 'V') return this.setFast(!this.fast);
    if (screenOpen()) {
      const n = parseInt(k, 10);
      const btn = document.querySelectorAll<HTMLElement>('#ui [data-key]')[n - 1];
      if (n >= 1 && btn) btn.click();
      else if (k === 'Enter') document.querySelector<HTMLElement>('#ui [data-default]')?.click();
      else if (k === 'Escape') document.querySelector<HTMLElement>('#ui [data-back]')?.click();
      return;
    }
    if (k === 'Escape') { this.selectSpell(null); return; }
    if (k === 'e' || k === 'E' || k === ' ') { this.endTurn(); return; }
    const n = parseInt(k, 10), h = this.battle?.cur;
    if (n >= 1 && h && this.humanTurn() && h.spells[n - 1]) this.selectSpell(h.spells[n - 1]);
  }

  private refreshHud(cur?: Entity) {
    const x = this.exp, inv = Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `${resIcon(k)}${n}`).join(' ');
    const who = cur ?? this.battle?.cur;
    this.hud.setText(`${DUNGEONS[x.dungeon].icon} ${DUNGEONS[x.dungeon].name} · salle ${x.wave}/${x.rooms}` +
      (x.phase === 'battle' && who ? ` — tour de ${who.emoji} ${who.name}` : '') + (inv ? `\n${inv}` : ''));
  }

  /** Barre de sorts du héros dont c'est le tour. */
  private refreshBar() {
    for (const t of this.bar) t.destroy();
    this.bar = [];
    const b = this.battle, h = b?.cur;
    if (!b || !h || !this.humanTurn()) { this.info.setText(this.exp.phase === 'battle' && b?.result === 'play' ? 'Les autres jouent…' : ''); return; }
    const style = { fontFamily: 'system-ui, sans-serif', fontSize: '15px', padding: { x: 8, y: 6 } };
    let x = 24;
    h.spells.forEach((sid, i) => {
      const sp = SPELLS[sid];
      const ok = C.apOf(h) >= sp.cost && !((h.cd[sid] || 0) > 0) && !(sp.perTurn && (h.casts[sid] || 0) >= sp.perTurn);
      const t = this.add.text(x, 712, `${i + 1} ${sp.icon ?? ''} ${sp.name} · ${sp.cost}⚡`, { ...style, backgroundColor: this.selected === sid ? '#a07a20' : ok ? '#1f3a40' : '#2a2a2a', color: ok ? '#ffffff' : '#888888' })
        .setDepth(5000).setInteractive({ useHandCursor: true });
      t.on('pointerdown', (_p: unknown, _x: number, _y: number, e: { stopPropagation(): void }) => { e.stopPropagation(); if (ok) this.selectSpell(sid); });
      this.bar.push(t); x += t.width + 8;
    });
    const end = this.add.text(1000, 712, 'Fin du tour (E)', { ...style, color: '#ffffff', backgroundColor: '#8a5a1a' }).setOrigin(1, 0).setDepth(5000).setInteractive({ useHandCursor: true });
    end.on('pointerdown', (_p: unknown, _x: number, _y: number, e: { stopPropagation(): void }) => { e.stopPropagation(); this.endTurn(); });
    this.bar.push(end);
    const sp = this.selected ? SPELLS[this.selected] : null;
    this.info.setText(`${h.emoji} ${h.name} · ❤️ ${h.hp}/${h.maxHp} · ⚡ ${h.en}` + (sp ? ` — ${sp.desc ?? ''} (clic droit ou Échap pour annuler)` : ' — cliquez une case éclairée pour vous déplacer, ou choisissez un sort (1–9).'));
  }

  // ------------------------------------------------------------ écrans entre les combats

  private renderPhase() {
    if (this.sub === 'equip') { this.renderForge(true); return; }
    const x = this.exp, on = (act: string) => this.onAct(act);
    switch (x.phase) {
      case 'levelup': {
        const c = x.levelChoice()!;
        const cards = c.list.map((o, i) => {
          if ('spell' in o) { const sp = SPELLS[o.spell]; return `<button class="card" data-key data-act="lv:${i}"><div class="ic">${sp.icon}</div><b>${i + 1}. ${esc(sp.name)}</b><small>${sp.cost} ⚡${sp.perTurn ? ` · ${sp.perTurn}/tour` : ''} — ${esc(sp.desc ?? '')}</small></button>`; }
          return `<button class="card" data-key data-act="lv:${i}"><div class="ic">${o.icon}</div><b>${i + 1}. ${esc(o.n)}</b><small>${esc(o.d)}</small></button>`;
        }).join('');
        const spell = c.list[0] && 'spell' in c.list[0];
        showScreen(`<h1>⭐ ${c.hero.emoji} ${esc(c.hero.name)} · niveau ${c.lvl}</h1><p class="sub">${spell ? 'Nouveau sort ! Choisissez celui que vous apprenez.' : 'Choisissez la statistique à améliorer.'}${c.hero.controller === 'ai' ? ' (compagnon : choix automatique selon sa posture)' : ''}</p><div class="cards">${cards}</div>`, on);
        if (c.hero.controller === 'ai') this.time.delayedCall(900, () => { if (x.phase === 'levelup' && x.levelChoice()?.hero === c.hero) this.onAct(`lv:${C.autoPickIdx(c.hero, c.list)}`); });
        return;
      }
      case 'doors': {
        const doors = x.doors.map((d, i) => `<button class="card door" data-key data-act="door:${i}"><small>Porte ${i + 1}</small><div class="ic">${d.reveal || d.type === 'boss' ? ROOMS[d.type].i : '🚪'}</div><i>« ${esc(d.hint)} »</i>${d.reveal ? `<small>🗺️ ${ROOMS[d.type].n}</small>` : ''}</button>`).join('');
        const loot = Object.entries(x.lastLoot).map(([k, n]) => `${resIcon(k)} +${n}`).join(' · ');
        showScreen(`<h1>${x.doors[0].type === 'boss' ? '👑 La salle du boss' : '🚪 Choisissez une porte'}</h1><p class="sub">Salle ${x.wave + 1} sur ${x.rooms}. Derrière chaque porte, un indice… pas toujours fiable.${loot ? `<br>Butin de la salle : ${loot}` : ''}</p><div class="cards">${doors}</div><div class="row"><button class="btn alt" data-act="equip">🎒 Changer d'équipement</button></div>`, on);
        return;
      }
      case 'fire': {
        const opts = x.fireOptions();
        if (x.roomResult) { showScreen(`<h1>🔥 Feu de camp</h1><p class="sub">${esc(x.roomResult)}</p><div class="row"><button class="btn" data-default data-act="leave">Continuer ▶</button></div>`, on); return; }
        showScreen(`<h1>🔥 Feu de camp</h1><p class="sub">Un feu crépite dans une alcôve tranquille. Vous avez le temps pour une seule chose.</p><div class="list">${opts.map((o, i) => `<button class="item card" style="width:auto" data-key data-act="fire:${i}"><span class="grow"><b>${i + 1}. ${esc(o.label)}</b><small>${esc(o.desc)}</small></span></button>`).join('')}</div>`, on);
        return;
      }
      case 'event': {
        const ev = x.event!;
        if (x.roomResult) { showScreen(`<h1>${ev.i} ${esc(ev.t)}</h1><p class="sub">${esc(x.roomResult)}</p><div class="row"><button class="btn" data-default data-act="leave">Continuer ▶</button></div>`, on); return; }
        showScreen(`<h1>${ev.i} ${esc(ev.t)}</h1><p class="sub">${esc(ev.x)}</p><div class="list">${ev.c.map((c, i) => `<button class="item card" style="width:auto" data-key data-act="evt:${i}" ${x.canChoose(i) ? '' : 'disabled'}><span class="grow"><b>${i + 1}. ${esc(c.l)}</b><small>${esc(c.d)}</small></span></button>`).join('')}</div>`, on);
        return;
      }
      case 'smith': this.renderForge(false); return;
      case 'won': {
        const loot = Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `${resIcon(k)} ${n}`).join(' · ');
        showScreen(`<h1>🏆 ${esc(DUNGEONS[x.dungeon].name)} vaincue !</h1><p class="sub">Les ${x.rooms} salles sont tombées.<br>Matériaux rapportés : ${loot || 'aucun'}</p><div class="row"><button class="btn" data-default data-act="new:foret">🌲 Nouvelle expédition : Forêt</button><button class="btn alt" data-act="new:marais">🐸 Marais Putride</button></div>`, on);
        return;
      }
      case 'lost':
        showScreen(`<h1>💀 Votre équipe est tombée</h1><p class="sub">${esc(DUNGEONS[x.dungeon].name)}, salle ${x.wave} sur ${x.rooms}.</p><div class="row"><button class="btn" data-default data-act="new:${x.dungeon}">🔁 Recommencer</button><button class="btn alt" data-act="new:${x.dungeon === 'foret' ? 'marais' : 'foret'}">Changer de donjon</button></div>`, on);
        return;
    }
  }

  /** Forgeron itinérant (`camp` = false) ou simple changement d'équipement depuis les portes. */
  private renderForge(camp: boolean) {
    const x = this.exp, h = x.party[this.wsHero] ?? x.party[0];
    const tabs = x.party.map((p, i) => `<button class="${p === h ? 'on' : ''}" data-act="hero:${i}">${p.emoji} ${esc(p.name)}</button>`).join('');
    const slots = (['arme', 'armure', 'amulette'] as const).map(s => { const it = h.equip[s]; return `<div class="item${it && this.fuseSel.includes(it) ? ' sel' : ''}"><span>${it ? it.i : '·'}</span><span class="grow"><b>${it ? esc(C.instName(it)) : `<i>${s} vide</i>`}</b>${it ? `<small>${esc(modsText(it.mods))}</small>` : ''}</span>${!camp && it ? `<button class="btn alt" data-act="fsel:eq:${s}">Fusion</button>` : ''}</div>`; }).join('');
    const chest = x.armory.chest.map(it => `<div class="item${this.fuseSel.includes(it) ? ' sel' : ''}"><span>${it.i}</span><span class="grow"><b>${esc(C.instName(it))}</b><small>${esc(modsText(it.mods))}</small></span><button class="btn alt" data-act="eq:${it.uid}">Équiper</button>${camp ? '' : `<button class="btn alt" data-act="fsel:ch:${it.uid}">Fusion</button>`}</div>`).join('') || '<p class="sub">Aucun objet en réserve.</p>';
    let html = `<h1>${camp ? '🎒 Équipement' : '🔨 Forgeron itinérant'}</h1><p class="sub">${camp ? 'Échangez les objets que vous portez avant de choisir une porte.' : '« Je voyage léger, alors c\'est 50 % plus cher. Et je n\'ai que ces modèles-là. »'}</p>`;
    html += `<div class="res">${Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `<span>${resIcon(k)} ${n}</span>`).join('') || 'Aucun matériau'}</div>`;
    html += `<div class="tabs" style="margin-top:12px">${tabs}</div><div class="list"><h3>Porté</h3>${slots}<h3>Réserve</h3>${chest}`;
    if (!camp) {
      html += `<h3>Fusion : ${this.fuseSel.length}/2 objets du même emplacement · coût ${costHtml(x.scaled(FUSE_COST), x.inv)}</h3><div class="row"><button class="btn" data-act="fuse" ${this.fuseSel.length === 2 && this.fuseSel[0].slot === this.fuseSel[1].slot && x.canPay(FUSE_COST) ? '' : 'disabled'}>✦ Fusionner</button></div>`;
      html += `<h3>Modèles proposés · refabriquer un objet possédé l'améliore</h3>` + x.offers.map(id => {
        const it = ITEMS.find(i => i.id === id)!, cost = x.craftCost(h, id);
        return `<div class="item"><span>${it.i}</span><span class="grow"><b>${esc(it.n)}</b><small>${esc(it.d)}</small><small>${cost ? costHtml(x.scaled(cost), x.inv) : 'déjà ★★★'}</small></span><button class="btn" data-act="craft:${id}" ${cost && x.canPay(cost) ? '' : 'disabled'}>${C.owned(x.armory, h, id) ? 'Améliorer' : 'Fabriquer'}</button></div>`;
      }).join('');
    }
    html += `</div><div class="row"><button class="btn" data-default data-back data-act="${camp ? 'back' : 'leave'}">${camp ? '↩ Retour aux portes' : 'Repartir ▶'}</button></div>`;
    showScreen(html, act => this.onAct(act));
  }

  private onAct(act: string) {
    const x = this.exp, [a, b, c] = act.split(':'), h = x.party[this.wsHero] ?? x.party[0];
    switch (a) {
      case 'lv': x.pickLevel(+b); break;
      case 'door': hideScreen(); x.chooseDoor(+b); this.fuseSel = []; this.wsHero = 0; break;
      case 'fire': x.fire(+b); break;
      case 'evt': x.choose(+b); break;
      case 'leave': x.leaveRoom(); this.fuseSel = []; break;
      case 'equip': this.sub = 'equip'; this.fuseSel = []; break;
      case 'back': this.sub = null; break;
      case 'hero': this.wsHero = +b; this.fuseSel = []; break;
      case 'eq': x.equipFromChest(h, +b); this.fuseSel = []; break;
      case 'craft': x.craft(h, b); break;
      case 'fsel': {
        const it = b === 'eq' ? h.equip[c as 'arme'] : x.armory.chest.find(i => i.uid === +c);
        if (!it) break;
        const i = this.fuseSel.indexOf(it);
        if (i >= 0) this.fuseSel.splice(i, 1); else this.fuseSel = [...this.fuseSel.slice(-1), it];
        break;
      }
      case 'fuse': if (this.fuseSel.length === 2) x.fuse(h, this.fuseSel[0], this.fuseSel[1]); this.fuseSel = []; break;
      case 'new': this.dungeon = b; this.newExpedition(); return;
    }
    // Un combat entièrement joué par l'IA se résout d'un coup : on rejoue d'abord ses animations.
    if (x.phase === 'battle' || this.queue.length) { hideScreen(); this.play(); return; }
    this.refreshHud();
    this.renderPhase();
  }

  // ------------------------------------------------------------ dessin

  private diamondPath(g: GameObjects.Graphics, x: number, y: number, k = 1) {
    const { sx, sy } = toScreen(this.view, x, y), w = (TW / 2) * k * this.view.z, h = (TH / 2) * k * this.view.z;
    g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy + h); g.lineTo(sx - w, sy); g.closePath();
  }
  private diamond(g: GameObjects.Graphics, x: number, y: number, k = 1) { this.diamondPath(g, x, y, k); g.fillPath(); }

  private drawGround() {
    const g = this.gGround, b = this.battle?.board;
    g.clear();
    if (!b) return;
    const marsh = this.exp.dungeon === 'marais';
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) {
      const c = b.grid[y][x], v = (c.v as number) ?? 0.5;
      g.fillStyle((marsh && MARSH_COLOR[c.t]) || TERRAIN_COLOR[c.t] || 0x4f8a3c, 1);
      this.diamond(g, x, y, 0.97);
      g.fillStyle(0xffffff, 0.04 + v * 0.05);
      this.diamond(g, x, y, 0.6);
      if (c.t === 'p') { g.fillStyle(0x9be36a, 0.35); this.diamond(g, x, y, 0.55); }
    }
  }

  update() {
    const b = this.battle;
    if (!b) return;
    const g = this.gFx, ge = this.gEnts, n = b.board.cols;
    g.clear(); ge.clear();
    if (this.humanTurn() && b.cur && !screenOpen()) {
      const h = b.cur;
      if (this.selected) {
        const sp = SPELLS[this.selected];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
          if (C.canCast(b.board, h, this.selected, sp, x, y, h.x, h.y, b.bag)) { g.fillStyle(0x5fb4e8, 0.35); this.diamond(g, x, y, 0.9); }
        if (this.hover && C.canCast(b.board, h, this.selected, sp, this.hover.x, this.hover.y, h.x, h.y, b.bag))
          for (const [x, y] of C.areaCells(b.board, sp, this.hover.x, this.hover.y)) { g.fillStyle(0xff9a3a, 0.45); this.diamond(g, x, y, 0.8); }
      } else {
        const r = C.reachOf(b.board, h);
        for (const k of r.dist.keys()) { const x = k % n, y = (k / n) | 0; if (x !== h.x || y !== h.y) { g.fillStyle(0xd8ffb8, 0.38); this.diamond(g, x, y, 0.86); } }
        if (this.hover) { const p = C.pathTo(b.board, r, this.hover.x, this.hover.y); if (p) for (const [x, y] of p) { g.fillStyle(0xffe27a, 0.85); this.diamond(g, x, y, 0.35); } }
      }
    }
    if (this.hover) { g.lineStyle(2, 0xffffff, 0.6); this.diamondPath(g, this.hover.x, this.hover.y); g.strokePath(); }
    const items: { d: number; draw: () => void }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const t = b.board.grid[y][x].t;
      if (t === 'r' || t === 't') items.push({ d: depthOf(this.view, x, y), draw: () => this.drawObstacle(ge, x, y, t) });
    }
    for (const e of b.ents) {
      const d = this.disp.get(e.id); if (!d) continue;
      items.push({ d: depthOf(this.view, d.x, d.y) + 0.1, draw: () => this.drawEnt(ge, e, d) });
    }
    items.sort((a, z) => a.d - z.d).forEach(i => i.draw());
  }

  private drawObstacle(g: GameObjects.Graphics, x: number, y: number, t: string) {
    const { sx, sy } = toScreen(this.view, x, y), z = this.view.z;
    if (t === 'r') { g.fillStyle(0x7d858f, 1); g.fillEllipse(sx, sy - 6 * z, 40 * z, 26 * z); g.fillStyle(0x9aa3ad, 1); g.fillEllipse(sx - 4 * z, sy - 10 * z, 26 * z, 14 * z); }
    else {
      const dead = this.exp.dungeon === 'marais';
      g.fillStyle(0x5a3f28, 1); g.fillRect(sx - 3 * z, sy - 22 * z, 6 * z, 22 * z);
      g.fillStyle(dead ? 0x4a4a2a : 0x2f6b2a, 1); g.fillCircle(sx, sy - 34 * z, 18 * z);
      g.fillStyle(dead ? 0x6a6a3a : 0x3f8a36, 1); g.fillCircle(sx - 5 * z, sy - 40 * z, 11 * z);
    }
  }

  private drawEnt(g: GameObjects.Graphics, e: Entity, d: Disp) {
    const { sx, sy } = toScreen(this.view, d.x, d.y), s = e.size * this.view.z;
    const show = d.alive || d.alpha > 0.01;
    d.emoji.setVisible(show); d.intent.setVisible(false);
    if (!show) return;
    const a = d.alive ? 1 : d.alpha, depth = depthOf(this.view, d.x, d.y);
    if (this.battle?.cur === e && d.alive) { g.lineStyle(3, 0xffe27a, 0.9); g.strokeEllipse(sx, sy, 44 * s, 22 * s); }
    g.fillStyle(0x000000, 0.3 * a); g.fillEllipse(sx, sy + 2, 36 * s, 16 * s);
    g.fillStyle(e.team === 'hero' ? 0x3a7bd5 : e.boss || e.elite ? 0x9a2a2a : 0x8a4a3a, 0.85 * a); g.fillCircle(sx, sy - 14 * s, 15 * s);
    d.emoji.setPosition(sx, sy - 6 * s).setAlpha(a).setScale(this.view.z).setDepth(1000 + depth * 10);
    if (!d.alive) return;
    const w = 40 * this.view.z, pct = Math.max(0, Math.min(1, d.hp / e.maxHp)), by = sy - 52 * s;
    g.fillStyle(0x000000, 0.6); g.fillRect(sx - w / 2 - 1, by - 1, w + 2, 6);
    g.fillStyle(e.team === 'hero' ? 0x5fe36a : 0xff5a4a, 1); g.fillRect(sx - w / 2, by, w * pct, 4);
    if (e.shield > 0) { g.fillStyle(0x8fd8ff, 1); g.fillRect(sx - w / 2, by + 5, Math.min(w, e.shield * 2), 2); }
    if (e.team === 'mob' && e.intent && !this.playing) {
      const it = e.intent, dmg = it.kind === 'attack' && it.min != null ? ` ${it.min}–${it.max}${(it.n ?? 1) > 1 ? ` ×${it.n}` : ''}` : '';
      d.intent.setText(`${INTENT_ICON[it.kind] ?? ''}${dmg}`).setPosition(sx, by - 4).setVisible(true).setDepth(2000 + depth * 10);
    }
  }
}
