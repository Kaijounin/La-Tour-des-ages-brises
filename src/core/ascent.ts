// L'Ascension : un puzzle tactique vers l'antre du Gardien.
// Chaque pas (ou attente) fait avancer le temps d'un « battement » ; certaines plateformes
// apparaissent et disparaissent en rythme. On peut sauter par-dessus une case (2 cases plus loin).
import { ASC_CYC, ASC_MAP } from '../data';
import type { PlatformCycle } from '../data/types';
import { cell, DIRS } from './grid';
import type { Board, Cell } from './types';

export interface AscentTarget { x: number; y: number; jump: boolean; safe: boolean; goal: boolean }

export class Ascent {
  board: Board;
  /** Battement courant, position, dernier point sûr, nombre de chutes. */
  t = 0; x = 0; y = 0; cp = { x: 0, y: 0 }; falls = 0;
  goal = { x: 0, y: 0 };

  constructor() {
    const grid: Cell[][] = ASC_MAP.map((row, y) => [...row].map((ch, x) => {
      const c: Cell = { t: ch === '.' ? 'v' : 'g', v: ((x * 7 + y * 13) % 10) / 10, obj: null };
      if (ASC_CYC[ch]) c.cyc = ASC_CYC[ch];
      if (ch === 'S') { this.x = x; this.y = y; }
      if (ch === 'G') { this.goal = { x, y }; c.obj = 0; }
      return c;
    }));
    this.board = { cols: ASC_MAP[0].length, rows: ASC_MAP.length, grid, ents: [] };
    this.cp = { x: this.x, y: this.y };
  }

  /** La plateforme est-elle présente au battement t ? */
  static solid(c: Cell | null, t: number) {
    if (!c || c.t === 'v') return false;
    const cy = c.cyc as PlatformCycle | undefined;
    return !cy || ((t + cy.ph) % cy.p) < cy.on;
  }
  solidAt(x: number, y: number, t = this.t) { return Ascent.solid(cell(this.board, x, y), t); }
  /** Battements avant la réapparition d'une plateforme absente (8 au plus). */
  backIn(x: number, y: number) { let k = 1; while (k < 8 && !this.solidAt(x, y, this.t + k)) k++; return k; }

  /** Cases atteignables : voisines, ou 2 cases plus loin par-dessus un trou. */
  targets(): AscentTarget[] {
    const out: AscentTarget[] = [];
    for (const [dx, dy] of DIRS) for (const j of [1, 2]) {
      const x = this.x + dx * j, y = this.y + dy * j, c = cell(this.board, x, y);
      if (!c || c.t === 'v') continue;
      if (j === 2) { const m = cell(this.board, this.x + dx, this.y + dy); if (m && Ascent.solid(m, this.t) && m.obj == null) continue; }
      out.push({ x, y, jump: j === 2, safe: Ascent.solid(c, this.t + 1), goal: c.obj != null });
    }
    return out;
  }

  /**
   * Joue un pas vers (x, y), ou une attente si `wait`.
   * Renvoie 'goal' (arrivée), 'fall' (chute : retour au dernier point sûr), 'ok', ou null si le pas est impossible.
   */
  step(x: number, y: number, wait = false): 'goal' | 'fall' | 'ok' | null {
    if (!wait) {
      const t = this.targets().find(o => o.x === x && o.y === y);
      if (!t) return null;
      if (t.goal) return t.jump ? null : 'goal';
      this.x = x; this.y = y;
    }
    this.t++;
    const c = cell(this.board, this.x, this.y);
    if (Ascent.solid(c, this.t)) { if (!c!.cyc) this.cp = { x: this.x, y: this.y }; return 'ok'; }
    this.falls++;
    this.x = this.cp.x; this.y = this.cp.y;
    return 'fall';
  }
}
