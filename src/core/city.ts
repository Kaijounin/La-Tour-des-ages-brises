// Étage 2 : Hautefaille, une ville moderne (src/data/monde2.json, généré par tools/maps/hautefaille.py).
// Les images (pack Modern Exteriors de LimeZu) sont privées ; sans elles, la ville se dessine en aplats.
import { cell } from './grid';
import { Rng } from './rng';
import MONDE2 from '../data/monde2.json';
import type { Board, Cell } from './types';
import type { World, WorldObj, WorldObjType } from './world';

/** Bâtiment : emprise en cases (coin haut-gauche x, y ; largeur w, hauteur h). `p` : l'image vient des décors. */
export interface CityBuilding { k: string; x: number; y: number; w: number; h: number; p?: boolean }
/** Décor posé sur une case (x peut tomber entre deux cases) ; `cells` : cases qu'il bloque. */
export interface CityProp { k: string; x: number; y: number; cells?: [number, number][] }
export interface CityData {
  version: number; name: string; size: number; spawn: [number, number];
  /** « . » trottoir · « = » route · « v » gazon */
  rows: string[];
  /** Bandes de route (lignes h, colonnes v), pour les marquages au sol. */
  roads: { h: [number, number][]; v: [number, number][] };
  blds: CityBuilding[];
  objs: { type: WorldObjType; x: number; y: number; dg?: string; kind?: string; id?: string; fl?: number; icon?: string; n?: string }[];
  props: CityProp[];
}
export const cityData = (): CityData => MONDE2 as unknown as CityData;
/** Sol d'une case de la ville (pour le dessin). */
export type CityGround = 'pave' | 'road' | 'grass';

export function buildCity(d: CityData = cityData()): World {
  const n = d.size, r = new Rng(2026);
  const grid: Cell[][] = [];
  for (let y = 0; y < n; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < n; x++) {
      const ch = d.rows[y]?.[x] ?? '.', gk: CityGround = ch === '=' ? 'road' : ch === 'v' ? 'grass' : 'pave';
      row.push({ t: ch === '=' ? 'd' : 'g', v: r.next(), obj: null, gk });
    }
    grid.push(row);
  }
  const board: Board = { cols: n, rows: n, grid, ents: [] };
  const objs: WorldObj[] = [];
  for (const o of d.objs) { const c = cell(board, o.x, o.y); if (!c || c.obj != null) continue; const w: WorldObj = { ...o, idx: objs.length }; c.obj = w.idx; objs.push(w); }
  // les bâtiments bloquent leur emprise ; chaque case renvoie au lieu dont la porte s'y trouve (on touche le bâtiment pour y aller)
  for (const b of d.blds) {
    const door = objs.find(o => o.x >= b.x && o.x < b.x + b.w && o.y >= b.y && o.y < b.y + b.h);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      const c = cell(board, x, y); if (!c) continue;
      c.block = true; if (door) c.bo = door.idx;
    }
  }
  for (const p of d.props) for (const [x, y] of p.cells ?? []) { const c = cell(board, x, y); if (c) c.block = true; }
  return { board, objs, spawn: { x: d.spawn[0], y: d.spawn[1] } };
}
