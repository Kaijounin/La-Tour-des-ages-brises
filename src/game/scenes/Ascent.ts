// L'Ascension : plateformes qui apparaissent et disparaissent à chaque battement.
// Cliquez une case voisine (ou 2 cases plus loin pour sauter par-dessus un trou) ; ⏳ attend un battement.
import { setAmbiance } from '../ambiance';
import { Scene, type GameObjects } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, KINDS } from '../../data';
import { diamond, diamondPath } from '../draw';
import { PROJ, TH, TW, toCell, toScreen, type IsoView } from '../iso';
import { TS, UNITS } from '../sprites';
import { spriteFor } from '../looks';
import { TileLayer } from '../tiles';
import { attachGestures } from '../gestures';
import { profile, saveProfile } from '../save';
import { esc, screenOpen } from '../ui';
import { crumb, setReportContext } from '../bugReport';

export class AscentScene extends Scene {
  private a!: C.Ascent;
  private view: IsoView = { ox: 512, oy: 360, z: 1, rot: 0, n: 14 };
  private fx!: GameObjects.Graphics;
  private hero!: GameObjects.Text | GameObjects.Sprite;
  private heroKey = '';
  private tilesL!: TileLayer;
  /** Plateformes mouvantes : dalle, écume et compte à rebours, par case. */
  private plats = new Map<string, { box: GameObjects.Container; top: GameObjects.Image; label: GameObjects.Text; x: number; y: number; on: boolean }>();
  private goalGlow!: GameObjects.Graphics;
  private busy = false;
  private hover: { x: number; y: number } | null = null;
  private pos = { x: 0, y: 0, lift: 0, alpha: 1 };

  constructor() { super('Ascent'); }
  /** Ascension refaite pour le plaisir : au bout, retour au hameau (pas au Gardien). */
  private replay = false;
  init(data: { replay?: boolean }) { this.replay = !!data?.replay; }

  create() {
    this.a = new C.Ascent();
    this.busy = false;
    this.view.n = this.a.board.cols;
    setAmbiance('neon', DUNGEONS.gardien.theme);
    this.fx = this.add.graphics().setDepth(1);
    this.plats.clear();
    this.tilesL = new TileLayer(this);
    this.drawIslands();
    // héros : le même personnage animé que dans le hameau (émoji si les images manquent)
    const hb = C.heroBuild(profile()), sk = spriteFor(this, hb.kind, hb.skin, hb.look);
    if (sk && this.textures.exists(`u_${sk}`)) {
      this.heroKey = sk;
      this.hero = sk.startsWith('ts_')
        ? this.add.sprite(0, 0, `u_${sk}`, 0).setOrigin(0.5, TS[sk.slice(3)].foot / TS[sk.slice(3)].h).setScale(1.3).play(`a_${sk}_idle`)
        : this.add.sprite(0, 0, `u_${sk}`, 0).setOrigin(0.5, UNITS[sk].foot / UNITS[sk].h).setScale(2.6);
    } else this.hero = this.add.text(0, 0, hb.emoji ?? KINDS[hb.kind].emoji, { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: '30px' }).setOrigin(0.5, 1);
    this.hero.setDepth(10);
    // la sortie : un tourbillon de lumière qui pulse
    const goal = toScreen(this.view, this.a.goal.x, this.a.goal.y);
    this.goalGlow = this.add.graphics().setDepth(2).setPosition(goal.sx, goal.sy);
    for (let i = 5; i > 0; i--) { this.goalGlow.fillStyle(0xc9a0ff, 0.07 * (6 - i)); this.goalGlow.fillEllipse(0, 0, 30 + i * 18, 18 + i * 9); }
    this.tweens.add({ targets: this.goalGlow, scale: 1.18, alpha: 0.7, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    const sw = this.add.text(goal.sx, goal.sy - 10, '🌀', { fontSize: '44px' }).setOrigin(0.5).setDepth(9);
    this.tweens.add({ targets: sw, angle: 360, repeat: -1, duration: 2600 });
    this.tweens.add({ targets: sw, y: goal.sy - 18, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });
    this.time.addEvent({ delay: 260, loop: true, callback: () => {
      const a = Math.random() * Math.PI * 2, c = this.add.circle(goal.sx + Math.cos(a) * 34, goal.sy + Math.sin(a) * 16, 1.5 + Math.random() * 2, [0xc9a0ff, 0xffffff, 0xffe27a][(Math.random() * 3) | 0]).setDepth(9);
      this.tweens.add({ targets: c, y: c.y - 40 - Math.random() * 30, alpha: 0, duration: 1200, onComplete: () => c.destroy() });
    } });
    this.pos = { x: this.a.x, y: this.a.y, lift: 0, alpha: 1 };
    // cadrage : tout le parcours visible, centré, quelle que soit la taille de l'écran
    const frame = () => {
      const W = this.scale.width, H = this.scale.height, n = this.view.n, cam = this.cameras.main;
      this.cameras.resize(W, H);
      cam.setZoom(Math.max(0.45, Math.min(1.2, (W - 20) / (n * TW), (H - 170) / (n * TH + 40))));
      cam.centerOn(this.view.ox, this.view.oy + 20);
    };
    frame();
    this.scale.on('resize', frame);
    this.events.once('shutdown', () => this.scale.off('resize', frame));
    attachGestures(this, {
      hover: (wx, wy) => { this.hover = toCell(this.view, wx, wy); },
      tap: (wx, wy) => { const c = toCell(this.view, wx, wy); if (c) this.step(c.x, c.y); },
      zoom: st => this.cameras.main.setZoom(Math.max(0.6, Math.min(1.8, this.cameras.main.zoom + st * 0.1)))
    });
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      if (ev.key === ' ' || ev.key === 'w' || ev.key === 'W') this.step(0, 0, true);
      if (ev.key === 'Escape') this.scene.start('World');
    });
    crumb('ascension');
    setReportContext(() => ({ scene: 'ascension', t: this.a.t, x: this.a.x, y: this.a.y, falls: this.a.falls }));
    this.events.once('shutdown', () => { setReportContext(null); document.getElementById('hud')!.innerHTML = ''; });
    this.draw(); this.hud();
  }

  private hud() {
    const el = document.getElementById('hud')!;
    el.innerHTML = `<div class="chips"><i>🌀 L'Ascension · battement ${this.a.t}</i><i>💀 chutes : ${this.a.falls}</i><button data-w>⏳ Attendre</button><button data-q>↩ Quitter</button></div>
      <div class="hint">Chaque pas (ou ⏳ attente, touche Espace) fait avancer le temps d'un <b>battement</b>. Les plateformes apparaissent et disparaissent en rythme.<br>🟩 sûre au prochain battement · 🟥 vous tomberez · une dalle rougit et tremble juste avant de sombrer ; absente, le chiffre dit dans combien de battements elle remonte. Sautez par-dessus le vide en cliquant 2 cases plus loin. Atteignez 🌀.</div>`;
    el.querySelector('[data-w]')!.addEventListener('click', () => this.step(0, 0, true));
    el.querySelector('[data-q]')!.addEventListener('click', () => this.scene.start('World'));
  }

  /** Îles fixes : herbe de la Faille sur une mer violette, falaise sous chaque bord. Les plateformes mouvantes ont leur propre dalle. */
  private drawIslands() {
    const b = this.a.board, th = DUNGEONS.foret.theme;   // herbe et pierre d'origine ; seule la mer prend la teinte de la Faille
    // la mer de la Faille déborde largement du parcours
    const mid = toScreen(this.view, (b.cols - 1) / 2, (b.rows - 1) / 2);
    if (this.textures.exists('ts_water')) this.add.tileSprite(mid.sx, mid.sy, 64 * 40, 64 * 40, 'ts_water').setDepth(-15).setTint(0x5a4aa0);
    const grid = b.grid.map(row => row.map(c => (c.cyc ? { ...c, t: 'v' as const } : { ...c, h: c.t === 'v' ? 0 : 1 })));
    if (PROJ === 'top') this.tilesL.draw(this.view, grid as C.Cell[][], th);
    for (const im of this.tilesL.imgs) if ('texture' in im && im.texture.key === 'ts_water') (im as GameObjects.TileSprite).setTint(0x5a4aa0);
    if (!this.textures.exists('ts_elev')) return;
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) {
      const c = b.grid[y][x];
      if (!c.cyc) continue;
      const { sx, sy } = toScreen(this.view, x, y);
      // un petit pilier de pierre coiffé d'herbe, qui monte et descend dans la mer
      const foam = this.add.sprite(0, 18, 'ts_foam', 0).setScale(0.7).setTint(0xc8b8ff).play({ key: 'a_ts_foam', startFrame: (x * 3 + y) % 8 });
      const cliff = this.add.image(0, 58, 'ts_elev', 23).setScale(0.9);
      const base = this.add.image(0, 0, 'ts_elev', 19).setScale(0.9);
      const top = this.add.image(0, 0, 'ts_flat', 33).setScale(0.9);
      const box = this.add.container(sx, sy, [foam, cliff, base, top]).setDepth(-8 + y * 0.02);
      const label = this.add.text(sx, sy, '', { fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: '#f0e6ff', fontStyle: 'bold', stroke: '#2a1850', strokeThickness: 5 }).setOrigin(0.5).setDepth(3);
      this.plats.set(`${x},${y}`, { box, top, label, x, y, on: true });
    }
  }

  /** État des plateformes mouvantes : présentes, sur le point de disparaître (rouge), ou absentes (le chiffre dit dans combien de battements elles reviennent). */
  private draw() {
    for (const p of this.plats.values()) {
      const on = this.a.solidAt(p.x, p.y), next = this.a.solidAt(p.x, p.y, this.a.t + 1);
      if (on !== p.on) {
        const { sy } = toScreen(this.view, p.x, p.y);
        this.tweens.add({ targets: p.box, alpha: on ? 1 : 0.18, scale: on ? 1 : 0.7, y: on ? sy : sy + 18, duration: 300, ease: on ? 'Back.easeOut' : 'Quad.easeIn' });
        p.on = on;
      }
      if (on && !next) p.top.setTint(0xff6a5a); else p.top.clearTint();
      p.label.setText(on ? '' : String(this.a.backIn(p.x, p.y)));
      if (on && !next) this.tweens.add({ targets: p.box, x: p.box.x + 2, yoyo: true, repeat: 3, duration: 50 });
    }
  }

  update() {
    const f = this.fx; f.clear();
    if (!this.busy && !screenOpen()) {
      for (const o of this.a.targets()) {
        f.fillStyle(o.goal ? 0xc8a0ff : o.safe ? 0x78ff96 : 0xff5050, o.goal ? 0.3 : 0.25); diamond(f, this.view, o.x, o.y, 0.86);
        f.lineStyle(1.5, o.goal ? 0xd9c8ff : o.safe ? 0x9bffb0 : 0xff9a8a, 1); diamondPath(f, this.view, o.x, o.y, 0.86); f.strokePath();
      }
      if (this.hover && C.cell(this.a.board, this.hover.x, this.hover.y)) { f.lineStyle(2, 0xffffff, 0.6); diamondPath(f, this.view, this.hover.x, this.hover.y); f.strokePath(); }
    }
    const { sx, sy } = toScreen(this.view, this.pos.x, this.pos.y);
    this.hero.setPosition(sx, sy - 2 + this.pos.lift).setAlpha(this.pos.alpha);
  }

  private tween(props: Record<string, number>, duration: number, ease = 'Sine.easeInOut') {
    return new Promise<void>(res => this.tweens.add({ targets: this.pos, ...props, duration, ease, onComplete: () => res() }));
  }

  private async step(x: number, y: number, wait = false) {
    if (this.busy) return;
    const t = wait ? null : this.a.targets().find(o => o.x === x && o.y === y);
    if (!wait && !t) return;
    const from = { x: this.a.x, y: this.a.y };
    const r = this.a.step(x, y, wait);
    if (!r) return;
    this.busy = true;
    if (r === 'goal') { await this.tween({ x, y }, 200); this.win(); return; }
    if (!wait) {
      const s0 = toScreen(this.view, from.x, from.y), s1 = toScreen(this.view, x, y);
      if (this.heroKey && 'play' in this.hero) { if (s1.sx !== s0.sx) this.hero.setFlipX(s1.sx < s0.sx); if (this.anims.exists(`a_${this.heroKey}_run`)) this.hero.play(`a_${this.heroKey}_run`); }
      if (t!.jump) await Promise.all([this.tween({ x, y }, 300), this.tween({ lift: -20 }, 150).then(() => this.tween({ lift: 0 }, 150))]);
      else await this.tween({ x, y }, 160);
      if (this.heroKey && 'play' in this.hero && this.anims.exists(`a_${this.heroKey}_idle`)) this.hero.play(`a_${this.heroKey}_idle`);
    } else { const { sx, sy } = toScreen(this.view, from.x, from.y); this.float(sx, sy - 40, '⏳', '#d9c8ff'); await new Promise(res => this.time.delayedCall(200, res)); }
    if (r === 'fall') {
      const { sx, sy } = toScreen(this.view, this.pos.x, this.pos.y);
      this.float(sx, sy - 40, 'Chute !', '#ff9a8a'); this.cameras.main.shake(150, 0.006);
      await this.tween({ lift: TW * 4, alpha: 0 }, 600, 'Quad.easeIn');
      this.pos.x = this.a.x; this.pos.y = this.a.y; this.pos.lift = -TW * 2; this.pos.alpha = 1;
      await this.tween({ lift: 0 }, 350, 'Bounce.easeOut');
    }
    this.draw(); this.hud();
    this.busy = false;
  }

  private float(x: number, y: number, txt: string, color: string) {
    const t = this.add.text(x, y, txt, { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color, fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(50);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1000, onComplete: () => t.destroy() });
  }

  private win() {
    const p = profile(), prev = p.ascBest;
    const record = !prev || this.a.t < prev.t || (this.a.t === prev.t && this.a.falls < prev.falls);
    p.asc[p.cur] = true; if (record) p.ascBest = { t: this.a.t, falls: this.a.falls }; saveProfile(p);
    const { sx, sy } = toScreen(this.view, this.pos.x, this.pos.y);
    for (let i = 0; i < 40; i++) {
      const c = this.add.circle(sx, sy - 20, 2 + Math.random() * 3, [0xc9a0ff, 0xffffff, 0xffe27a][i % 3]).setDepth(40), a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 140;
      this.tweens.add({ targets: c, x: sx + Math.cos(a) * v, y: sy - 20 + Math.sin(a) * v - 60, alpha: 0, duration: 900, onComplete: () => c.destroy() });
    }
    this.float(sx, sy - 70, record && prev ? 'Nouveau record !' : 'Ascension réussie !', '#e0c8ff');
    document.getElementById('hud')!.innerHTML = `<div class="chips"><i>🌀 ${esc('Ascension réussie')} en ${this.a.t} battements · ${this.a.falls} chute${this.a.falls > 1 ? 's' : ''}${record && prev ? ' · 🏅 nouveau record' : prev ? ` · record : ${prev.t} battements` : ''}</i></div>`;
    this.time.delayedCall(1400, () => this.scene.start('World', this.replay ? {} : { portal: 'gardien' }));
  }
}
