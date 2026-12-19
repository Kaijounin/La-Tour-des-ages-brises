// Première scène Phaser : un combat jouable, branché sur le moteur sans affichage (src/core).
// Le moteur calcule tout d'un coup et émet des événements ; la scène les rejoue un à un
// (déplacements, coups, soins, morts) avant de rendre la main au joueur.
import { Scene, type GameObjects } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, SPELLS, STANCES } from '../../data';
import type { BattleEvent, Entity } from '../../core';
import { TH, TW, toCell, toScreen, type IsoView } from '../iso';

/** État affiché d'un combattant (peut être en retard sur le moteur pendant les animations). */
interface Disp { x: number; y: number; hp: number; alive: boolean; alpha: number; emoji: GameObjects.Text; intent: GameObjects.Text }

const TERRAIN_COLOR: Record<string, number> = { g: 0x4f8a3c, m: 0x6b4f2e, p: 0x5d8a2a, d: 0xb99b62, w: 0x2f6fa8, r: 0x4f8a3c, t: 0x4f8a3c, v: 0x000000 };
const INTENT_ICON: Record<string, string> = { attack: '⚔️', heal: '💚', summon: '🐣', move: '👣', wait: '💤' };

export class BattleScene extends Scene {
  private view: IsoView = { ox: 512, oy: 150 };
  private rng = new C.Rng(Date.now() >>> 0);
  private factory = C.newFactory();
  private party: Entity[] = [];
  private dungeon = 'foret';
  private wave = 1;
  private battle!: C.Battle;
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
  private overlay?: GameObjects.Text;

  constructor() { super('Battle'); }

  create() {
    this.gGround = this.add.graphics();
    this.gFx = this.add.graphics().setDepth(1);
    this.gEnts = this.add.graphics().setDepth(2);
    this.hud = this.add.text(16, 12, '', { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color: '#ffe9a8', fontStyle: 'bold' }).setDepth(5000);
    this.info = this.add.text(512, 600, '', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#e8f0f0', align: 'center', wordWrap: { width: 900 } }).setOrigin(0.5, 0).setDepth(5000);
    this.makeParty();
    this.newRoom();
    this.input.on('pointermove', (p: { x: number; y: number }) => { this.hover = toCell(this.view, p.x, p.y + TH / 2, 12, 12); });
    this.input.on('pointerdown', (p: { x: number; y: number; rightButtonDown(): boolean }) => {
      if (p.rightButtonDown()) { this.selectSpell(null); return; }
      const c = toCell(this.view, p.x, p.y + TH / 2, 12, 12);
      if (c) this.act(c.x, c.y);
    });
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev.key));
  }

  // ------------------------------------------------------------ partie

  /** Votre héros (Lame) et deux compagnons joués par l'IA. */
  private makeParty() {
    const mk = (kind: string, name: string, ai: boolean, stance?: string, trait?: string) => {
      const h = C.makeEntity(this.factory, kind, 0, 0, 'hero');
      h.name = name; h.trait = trait ?? null;
      if (ai && stance) { h.controller = 'ai'; h.stance = stance; h.ai = STANCES[stance].ai; }
      return h;
    };
    this.party = [mk('lame', 'Kael', false, undefined, 'tenace'), mk('tank', 'Brann', true, 'protecteur', 'rempart'), mk('prie', 'Sœur Ilya', true, 'soutien', 'priere')];
  }

  private newRoom() {
    for (const d of this.disp.values()) { d.emoji.destroy(); d.intent.destroy(); }
    this.disp.clear();
    this.overlay?.destroy(); this.overlay = undefined;
    this.selectSpell(null);
    const { board, order } = C.createRoom({ rng: this.rng, factory: this.factory, dungeon: this.dungeon, wave: this.wave, party: this.party });
    this.battle = new C.Battle({ board, order, rng: this.rng, factory: this.factory, party: this.party, wave: this.wave, emit: ev => this.queue.push(ev) });
    for (const e of board.ents) this.addDisp(e);
    this.drawGround();
    this.battle.begin();
    this.play();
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
    if (!ev) { this.syncAll(); this.refreshUi(); return; }
    this.playing = true;
    const ms = this.apply(ev);
    this.time.delayedCall(ms, () => { this.playing = false; this.play(); });
  }

  /** Applique un événement à l'affichage ; renvoie sa durée en millisecondes. */
  private apply(ev: BattleEvent): number {
    const D = (e: Entity) => this.disp.get(e.id) ?? this.addDisp(e);
    switch (ev.type) {
      case 'turn': this.hud.setText(`Salle ${this.wave} · ${DUNGEONS[this.dungeon].name} — tour de ${ev.e.emoji} ${ev.e.name}`); return ev.e.controller === 'human' ? 0 : 120;
      case 'move': {
        const d = D(ev.e), steps = ev.path.slice(), dur = ev.how === 'leap' ? 300 : ev.how === 'walk' ? 110 : 90;
        const stepTo = () => {
          const s = steps.shift(); if (!s) return;
          this.tweens.add({ targets: d, x: s[0], y: s[1], duration: dur, onComplete: stepTo });
        };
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
      case 'status': this.floatOn(ev.e, STATUS_TXT[ev.what] ?? ev.what, '#ffcf70', 14); return 90;
      case 'poison': this.floatOn(ev.e, '☠️ Poison', '#9be36a', 14); return 120;
      case 'explode': { const { sx, sy } = toScreen(this.view, ev.e.x, ev.e.y); this.flash(sx, sy, 0x9be36a, 2); this.cameras.main.shake(200, 0.01); return 200; }
      case 'kill': { const d = D(ev.e); d.alive = false; this.tweens.add({ targets: d, alpha: 0, duration: 260 }); return 280; }
      case 'summon': case 'regrow': { const e = ev.e, d = D(e); d.x = e.x; d.y = e.y; d.alive = true; d.alpha = 1; d.hp = ev.type === 'regrow' ? Math.round(e.maxHp * 0.6) : e.maxHp; this.floatOn(e, ev.type === 'regrow' ? '🐍 Repousse !' : '🐣', '#9be36a', 15); return 220; }
      case 'morph': { const d = D(ev.to); d.alive = true; d.hp = ev.to.maxHp; this.floatOn(ev.to, '🌀 Nouvelle forme !', '#c9a0ff', 18); return 400; }
      case 'loot': { const t = Object.entries(ev.got).filter(([, n]) => n > 0).map(([k, n]) => `+${n} ${RES_ICON[k] ?? k}`).join(' '); if (t) this.floatOn(ev.e, t, '#ffe9a8', 13, -30); return 60; }
      case 'levelup': this.floatOn(ev.e, `NIVEAU ${ev.e.lvl} !`, '#e0c0ff', 20); return 300;
      case 'end': this.showEnd(ev.result); return 0;
    }
    return 0;
  }

  /** Fin des animations : l'affichage reprend exactement l'état du moteur. */
  private syncAll() {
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
    this.float(sx + (Math.random() * 16 - 8), sy - 46 * e.size + dy, txt, color, size);
  }
  private flash(x: number, y: number, color: number, r = 1) {
    const c = this.add.circle(x, y, 8, color, 0.6).setDepth(3000);
    this.tweens.add({ targets: c, radius: TW * 0.7 * r, alpha: 0, duration: 350, onComplete: () => c.destroy() });
  }

  // ------------------------------------------------------------ joueur

  private humanTurn() { return this.battle.waitingHuman() && !this.playing && this.queue.length === 0; }

  private act(x: number, y: number) {
    if (!this.humanTurn()) return;
    const b = this.battle;
    if (this.selected) {
      if (b.humanCast(this.selected, x, y)) { this.selectSpell(null); this.play(); }
      return;
    }
    if (b.humanMove(x, y)) this.play();
  }

  private endTurn() {
    if (!this.humanTurn()) return;
    this.selectSpell(null);
    this.battle.humanEndTurn();
    this.play();
  }

  private selectSpell(sid: string | null) {
    this.selected = this.selected === sid ? null : sid;
    this.refreshUi();
  }

  private onKey(k: string) {
    if (this.battle?.result === 'won' && (k === 'n' || k === 'N' || k === 'Enter')) { this.wave++; this.newRoom(); return; }
    if (this.battle?.result === 'lost' && (k === 'r' || k === 'R' || k === 'Enter')) { this.wave = 1; this.factory = C.newFactory(); this.makeParty(); this.newRoom(); return; }
    if (k === 'Escape') { this.selectSpell(null); return; }
    if (k === 'e' || k === 'E' || k === ' ') { this.endTurn(); return; }
    const n = parseInt(k, 10);
    const h = this.battle?.cur;
    if (n >= 1 && h && this.humanTurn() && h.spells[n - 1]) this.selectSpell(h.spells[n - 1]);
  }

  /** Barre de sorts du héros dont c'est le tour. */
  private refreshUi() {
    for (const t of this.bar) t.destroy();
    this.bar = [];
    const b = this.battle;
    if (!b) return;
    const h = b.cur;
    if (!h || !this.humanTurn()) { this.info.setText(b.result === 'play' ? 'Les autres jouent…' : ''); return; }
    const style = { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#ffffff', padding: { x: 8, y: 6 } };
    let x = 24;
    h.spells.forEach((sid, i) => {
      const sp = SPELLS[sid];
      const ok = C.apOf(h) >= sp.cost && !((h.cd[sid] || 0) > 0) && !(sp.perTurn && (h.casts[sid] || 0) >= sp.perTurn);
      const t = this.add.text(x, 700, `${i + 1} ${sp.icon ?? ''} ${sp.name} · ${sp.cost}⚡`, { ...style, backgroundColor: this.selected === sid ? '#a07a20' : ok ? '#1f3a40' : '#2a2a2a', color: ok ? '#ffffff' : '#888888' })
        .setDepth(5000).setInteractive({ useHandCursor: true });
      t.on('pointerdown', (_p: unknown, _x: number, _y: number, e: { stopPropagation(): void }) => { e.stopPropagation(); if (ok) this.selectSpell(sid); });
      this.bar.push(t); x += t.width + 8;
    });
    const end = this.add.text(1000, 700, 'Fin du tour (E)', { ...style, backgroundColor: '#8a5a1a' }).setOrigin(1, 0).setDepth(5000).setInteractive({ useHandCursor: true });
    end.on('pointerdown', (_p: unknown, _x: number, _y: number, e: { stopPropagation(): void }) => { e.stopPropagation(); this.endTurn(); });
    this.bar.push(end);
    const sp = this.selected ? SPELLS[this.selected] : null;
    this.info.setText(`${h.emoji} ${h.name} · ❤️ ${h.hp}/${h.maxHp} · ⚡ ${h.en}` + (sp ? ` — ${sp.desc ?? ''} (clic droit ou Échap pour annuler)` : ' — cliquez une case verte pour vous déplacer, ou choisissez un sort (1–9).'));
  }

  private showEnd(result: 'won' | 'lost') {
    this.overlay?.destroy();
    const txt = result === 'won' ? `Salle ${this.wave} terminée !\n\nN ou Entrée : salle suivante` : 'Votre équipe est tombée…\n\nR ou Entrée : recommencer';
    this.overlay = this.add.text(512, 330, txt, { fontFamily: 'Georgia, serif', fontSize: '34px', color: result === 'won' ? '#ffe9a8' : '#ff9a8a', align: 'center', stroke: '#000', strokeThickness: 6, backgroundColor: '#000000aa', padding: { x: 28, y: 20 } }).setOrigin(0.5).setDepth(6000);
  }

  // ------------------------------------------------------------ dessin

  private diamond(g: GameObjects.Graphics, x: number, y: number, k = 1) {
    this.diamondPath(g, x, y, k);
    g.fillPath();
  }
  private diamondPath(g: GameObjects.Graphics, x: number, y: number, k = 1) {
    const { sx, sy } = toScreen(this.view, x, y), w = (TW / 2) * k, h = (TH / 2) * k;
    g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy + h); g.lineTo(sx - w, sy); g.closePath();
  }

  private drawGround() {
    const g = this.gGround, b = this.battle.board;
    g.clear();
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) {
      const c = b.grid[y][x], v = (c.v as number) ?? 0.5;
      g.fillStyle(TERRAIN_COLOR[c.t] ?? 0x4f8a3c, 1);
      this.diamond(g, x, y, 0.97);
      g.fillStyle(0xffffff, 0.04 + v * 0.05);
      this.diamond(g, x, y, 0.6);
      if (c.t === 'p') { g.fillStyle(0x9be36a, 0.35); this.diamond(g, x, y, 0.55); }
    }
  }

  update() {
    if (!this.battle) return;
    const b = this.battle, g = this.gFx, ge = this.gEnts;
    g.clear(); ge.clear();
    // cases jouables
    if (this.humanTurn() && b.cur) {
      const h = b.cur;
      if (this.selected) {
        const sp = SPELLS[this.selected];
        for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++)
          if (C.canCast(b.board, h, this.selected, sp, x, y, h.x, h.y, b.bag)) { g.fillStyle(0x5fb4e8, 0.35); this.diamond(g, x, y, 0.9); }
        if (this.hover && C.canCast(b.board, h, this.selected, sp, this.hover.x, this.hover.y, h.x, h.y, b.bag))
          for (const [x, y] of C.areaCells(b.board, sp, this.hover.x, this.hover.y)) { g.fillStyle(0xff9a3a, 0.45); this.diamond(g, x, y, 0.8); }
      } else {
        const r = C.reachOf(b.board, h);
        for (const k of r.dist.keys()) { const x = k % 12, y = (k / 12) | 0; if (x !== h.x || y !== h.y) { g.fillStyle(0x8be37a, 0.28); this.diamond(g, x, y, 0.9); } }
        if (this.hover) { const p = C.pathTo(b.board, r, this.hover.x, this.hover.y); if (p) for (const [x, y] of p) { g.fillStyle(0xd6ffb0, 0.55); this.diamond(g, x, y, 0.35); } }
      }
    }
    if (this.hover) { g.lineStyle(2, 0xffffff, 0.6); this.diamondPath(g, this.hover.x, this.hover.y); g.strokePath(); }
    // obstacles et combattants, triés par profondeur
    const items: { d: number; draw: () => void }[] = [];
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      const t = b.board.grid[y][x].t;
      if (t === 'r' || t === 't') items.push({ d: x + y, draw: () => this.drawObstacle(ge, x, y, t) });
    }
    for (const e of b.ents) {
      const d = this.disp.get(e.id); if (!d) continue;
      items.push({ d: d.x + d.y + 0.1, draw: () => this.drawEnt(ge, e, d) });
    }
    items.sort((a, z) => a.d - z.d).forEach(i => i.draw());
  }

  private drawObstacle(g: GameObjects.Graphics, x: number, y: number, t: string) {
    const { sx, sy } = toScreen(this.view, x, y);
    if (t === 'r') { g.fillStyle(0x7d858f, 1); g.fillEllipse(sx, sy - 6, 40, 26); g.fillStyle(0x9aa3ad, 1); g.fillEllipse(sx - 4, sy - 10, 26, 14); }
    else { g.fillStyle(0x5a3f28, 1); g.fillRect(sx - 3, sy - 22, 6, 22); g.fillStyle(0x2f6b2a, 1); g.fillCircle(sx, sy - 34, 18); g.fillStyle(0x3f8a36, 1); g.fillCircle(sx - 5, sy - 40, 11); }
  }

  private drawEnt(g: GameObjects.Graphics, e: Entity, d: Disp) {
    const { sx, sy } = toScreen(this.view, d.x, d.y), s = e.size;
    const show = d.alive || d.alpha > 0.01;
    d.emoji.setVisible(show); d.intent.setVisible(false);
    if (!show) return;
    const a = d.alive ? 1 : d.alpha;
    if (this.battle.cur === e && d.alive) { g.lineStyle(3, 0xffe27a, 0.9); g.strokeEllipse(sx, sy, 44 * s, 22 * s); }
    g.fillStyle(0x000000, 0.3 * a); g.fillEllipse(sx, sy + 2, 36 * s, 16 * s);
    g.fillStyle(e.team === 'hero' ? 0x3a7bd5 : e.boss ? 0x9a2a2a : 0x8a4a3a, 0.85 * a); g.fillCircle(sx, sy - 14 * s, 15 * s);
    d.emoji.setPosition(sx, sy - 6 * s).setAlpha(a).setDepth(1000 + (d.x + d.y) * 10);
    if (!d.alive) return;
    // barre de vie
    const w = 40, pct = Math.max(0, Math.min(1, d.hp / e.maxHp)), by = sy - 52 * s;
    g.fillStyle(0x000000, 0.6); g.fillRect(sx - w / 2 - 1, by - 1, w + 2, 6);
    g.fillStyle(e.team === 'hero' ? 0x5fe36a : 0xff5a4a, 1); g.fillRect(sx - w / 2, by, w * pct, 4);
    if (e.shield > 0) { g.fillStyle(0x8fd8ff, 1); g.fillRect(sx - w / 2, by + 5, Math.min(w, e.shield * 2), 2); }
    // intention des monstres
    if (e.team === 'mob' && e.intent && !this.playing) {
      const it = e.intent, dmg = it.kind === 'attack' && it.min != null ? ` ${it.min}–${it.max}${(it.n ?? 1) > 1 ? ` ×${it.n}` : ''}` : '';
      d.intent.setText(`${INTENT_ICON[it.kind] ?? ''}${dmg}`).setPosition(sx, by - 4).setVisible(true).setDepth(2000 + (d.x + d.y) * 10);
    }
  }
}

const STATUS_TXT: Record<string, string> = {
  taunt: 'Provoqué !', root: '🌿 Immobilisé', dot: '☠️ Empoisonné', mark: '🎯 Marqué', riposte: '🔁 En garde', rage: '💢 Rage',
  hot: '⏳ Soin continu', guard: '🤝 Protégé', cleanse: '🧴 Purifié', bleed: '🩸 Saigne', push: '', pull: '', swap: '', recall: '', summon: '', energy: '+3 ⚡'
};
const RES_ICON: Record<string, string> = { laine: '🧶', plume: '🪶', herbe: '🌿', pierre: '🪨', cristal: '💎', vase: '🫧', ecaille: '🦎' };
