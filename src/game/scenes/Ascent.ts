// L'Ascension : plateformes qui apparaissent et disparaissent à chaque battement.
// Cliquez une case voisine (ou 2 cases plus loin pour sauter par-dessus un trou) ; ⏳ attend un battement.
import { setAmbiance } from '../ambiance';
import { Scene, type GameObjects } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, KINDS } from '../../data';
import { diamond, diamondPath, drawTile, hsl } from '../draw';
import { TH, TW, toCell, toScreen, type IsoView } from '../iso';
import { attachGestures } from '../gestures';
import { profile, saveProfile } from '../save';
import { esc, screenOpen } from '../ui';
import { crumb, setReportContext } from '../bugReport';

export class AscentScene extends Scene {
  private a!: C.Ascent;
  private view: IsoView = { ox: 512, oy: 360, z: 1, rot: 0, n: 14 };
  private g!: GameObjects.Graphics;
  private fx!: GameObjects.Graphics;
  private hero!: GameObjects.Text;
  private labels: GameObjects.Text[] = [];
  private busy = false;
  private hover: { x: number; y: number } | null = null;
  private pos = { x: 0, y: 0, lift: 0, alpha: 1 };

  constructor() { super('Ascent'); }

  create() {
    this.a = new C.Ascent();
    this.busy = false; this.labels = [];
    this.view.n = this.a.board.cols;
    setAmbiance('neon', DUNGEONS.gardien.theme);
    this.g = this.add.graphics();
    this.fx = this.add.graphics().setDepth(1);
    const hb = C.heroBuild(profile());
    this.hero = this.add.text(0, 0, hb.emoji ?? KINDS[hb.kind].emoji, { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: '30px' }).setOrigin(0.5, 1).setDepth(10);
    const goal = toScreen(this.view, this.a.goal.x, this.a.goal.y);
    this.add.text(goal.sx, goal.sy + 4, '🌀', { fontSize: '40px' }).setOrigin(0.5, 1).setDepth(9);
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
      <div class="hint">Chaque pas (ou ⏳ attente, touche Espace) fait avancer le temps d'un <b>battement</b>. Les plateformes apparaissent et disparaissent en rythme.<br>🟩 sûre au prochain battement · 🟥 vous tomberez · bord pointillé : absente, le chiffre dit dans combien de battements elle revient. Sautez par-dessus le vide en cliquant 2 cases plus loin. Atteignez 🌀.</div>`;
    el.querySelector('[data-w]')!.addEventListener('click', () => this.step(0, 0, true));
    el.querySelector('[data-q]')!.addEventListener('click', () => this.scene.start('World'));
  }

  private draw() {
    const g = this.g, b = this.a.board, th = DUNGEONS.gardien.theme;
    g.clear();
    for (const l of this.labels) l.destroy();
    this.labels = [];
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) {
      const c = b.grid[y][x];
      if (c.t === 'v') continue;
      const { sx, sy } = toScreen(this.view, x, y);
      if (!this.a.solidAt(x, y)) {
        g.lineStyle(1.5, 0xc8aaff, 0.45); diamondPath(g, this.view, x, y, 0.86); g.strokePath();
        this.labels.push(this.add.text(sx, sy, String(this.a.backIn(x, y)), { fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#d9c8ff', fontStyle: 'bold' }).setOrigin(0.5));
        continue;
      }
      // épaisseur de la plateforme
      const w = TW / 2, h = TH / 2, d = TH * 0.45;
      g.fillStyle(c.cyc ? hsl(268, 30, 18) : hsl(30, 25, 20), 1);
      g.beginPath(); g.moveTo(sx - w, sy); g.lineTo(sx, sy + h); g.lineTo(sx + w, sy); g.lineTo(sx + w, sy + d); g.lineTo(sx, sy + h + d); g.lineTo(sx - w, sy + d); g.closePath(); g.fillPath();
      drawTile(g, this.view, c, x, y, th);
      if (c.cyc) { g.fillStyle(0xc9a0ff, 0.25); diamond(g, this.view, x, y, 0.5); }
      const next = this.a.solidAt(x, y, this.a.t + 1);
      if (c.cyc && !next) { g.lineStyle(2, 0xff6a5a, 0.9); diamondPath(g, this.view, x, y, 0.92); g.strokePath(); }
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
      if (t!.jump) await Promise.all([this.tween({ x, y }, 300), this.tween({ lift: -20 }, 150).then(() => this.tween({ lift: 0 }, 150))]);
      else await this.tween({ x, y }, 160);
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
    const p = profile(); p.asc[p.cur] = true; saveProfile(p);
    const { sx, sy } = toScreen(this.view, this.pos.x, this.pos.y);
    for (let i = 0; i < 40; i++) {
      const c = this.add.circle(sx, sy - 20, 2 + Math.random() * 3, [0xc9a0ff, 0xffffff, 0xffe27a][i % 3]).setDepth(40), a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 140;
      this.tweens.add({ targets: c, x: sx + Math.cos(a) * v, y: sy - 20 + Math.sin(a) * v - 60, alpha: 0, duration: 900, onComplete: () => c.destroy() });
    }
    this.float(sx, sy - 70, 'Ascension réussie !', '#e0c8ff');
    document.getElementById('hud')!.innerHTML = `<div class="chips"><i>🌀 ${esc('Ascension réussie')} en ${this.a.t} battements · ${this.a.falls} chute${this.a.falls > 1 ? 's' : ''}</i></div>`;
    this.time.delayedCall(1100, () => this.scene.start('World', { portal: 'gardien' }));
  }
}
