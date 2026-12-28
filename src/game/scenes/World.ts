// Monde extérieur (étage 1) : le hameau, la récolte, et les portails des donjons.
// Cliquez une case pour marcher, un bâtiment ou un point de récolte pour vous en approcher et l'utiliser.
import { buildingScale, placeKey } from '../placeArt';
import { BUILDINGS, CITY, DECO, PLACE_BUILDING, PUBLIC_PROPS, spriteOf, TS, UNITS } from '../sprites';
import { lookAct, lookHtml, NO_LOOK, spriteFor } from '../looks';
import { TileLayer } from '../tiles';
import { kindOf, setAmbiance } from '../ambiance';
import { GameObjects, Scene } from 'phaser';
import * as C from '../../core';
import { DUNGEONS, KINDS, NODES, RECRUITS, RES, SPELLS, STANCES, DEFAULT_STANCE, STASH_MAX, TRAITS, WCONS, WRES, BAG_MAX } from '../../data';
import type { Entity, World, WorldObj } from '../../core';
import { drawObstacle, drawSkirt, drawTile, diamondPath } from '../draw';
import { ForgeUI, type ForgeView } from '../forgeUi';
import { depthOf, toCell, toScreen, type IsoView, PROJ } from '../iso';
import { attachGestures } from '../gestures';
import { profile, saveProfile } from '../save';
import { showCodex } from '../codexUi';
import { crumb, setReportContext } from '../bugReport';
import { startCoop } from '../coopStart';
import { esc, hideScreen, screenOpen, setMenuButton, showScreen } from '../ui';
import { teamHtml } from '../teamUi';

/** Nom affiché sous les bâtiments en vue de dessus. */
const PLACE_NAME: Record<string, string> = { alch: 'Alchimiste', barracks: 'Caserne', smith: 'Armurerie', chest: 'Coffre', pigeon: 'Pigeonnier', dummy: 'Mannequin', board: 'Exploits', altar: 'Autel' };
const ICON: Record<string, string> = { alch: '⚗️', barracks: '⚔️', smith: '🔨', chest: '📦', board: '📜', altar: '✨', house: '🏠', rift: '🌀', dummy: '🎯', pigeon: '🕊️' };
const NAME: Record<string, string> = { alch: "L'Alchimiste", barracks: 'La Caserne', smith: "L'Armurerie", chest: 'Le Coffre', board: 'Tableau des exploits', altar: 'Autel des Échos', house: 'Maison', rift: 'La Faille', dummy: "Mannequin d'entraînement", pigeon: 'Le Pigeonnier' };
const HOUSE_LINE: Record<string, string> = { a: '🏠 « Bonne chance là-haut ! »', b: '🏠 Ça sent le pain chaud.', c: '🏠 « Revenez entier, cette fois. »',
  d: '🏠 Quelqu\'un chante derrière la porte.', e: '🏠 « Encore un aventurier… »', f: '🏠 La porte est fermée à clé.' };
/** Hautefaille : écriteau de chaque lieu (l'endroit de la ville, puis ce qu'on y fait). */
const CITY_NAME: Record<string, [string, string]> = { barracks: ['Caserne', 'recrues'], pigeon: ['Poste', 'pigeonnier'], smith: ['Armurerie', 'forge'], alch: ['Pharmacie', 'alchimie'],
  chest: ['Banque', 'coffre'], board: ['Mairie', 'exploits'], dummy: ['Gymnase', 'mannequin'], altar: ['Chapelle', 'autel'], rift: ['Place de la Faille', 'retour à l\'étage 1'] };
const NODE_COLOR: Record<string, number> = { herbe: 0x8be37a, champi: 0xff6a5a, fleur: 0xc9b0ff, eau: 0x9ad8ff, bois: 0xa07a4a };
const fmtTime = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const wcost = (c: Record<string, number>, have: Record<string, number>) =>
  Object.entries(c).map(([k, v]) => `<span class="${(have[k] || 0) < v ? 'miss' : ''}">${WRES[k]?.i ?? k} ${v}</span>`).join(' ');

export class WorldScene extends Scene {
  private view: IsoView = { ox: 0, oy: 0, z: 1, rot: 0, n: 22 };
  private world!: World;
  private rng = new C.Rng(Date.now() >>> 0);
  private me = { x: 6, y: 12 };
  private avatar!: GameObjects.Text | GameObjects.Sprite;
  private ground!: GameObjects.Graphics;
  private fx!: GameObjects.Graphics;
  private props: GameObjects.GameObject[] = [];
  private labels = new Map<number, GameObjects.Text | GameObjects.Image>();
  private busy = false;
  private walking = false;
  /** La caméra suit le héros (coupé quand on la déplace à la main, rétabli dès qu'il marche). */
  private follow = true;
  private hover: { x: number; y: number } | null = null;
  private forgeUi = new ForgeUI();
  private smithParty: Entity[] = [];
  private bag: Record<string, number> = {};

  private openPortal: string | null = null;
  constructor() { super('World'); }

  init(data: { portal?: string }) {
    this.openPortal = data?.portal ?? null;
    // Phaser garde les données du dernier lancement quand on relance la scène sans rien : on les efface
    // (sinon l'antre du Gardien se rouvrait à l'arrivée à l'étage 2)
    this.sys.settings.data = {};
  }

  private get floorName() { return profile().cur === 2 ? 'Hautefaille' : "Terres d'Ombrebois"; }
  /** Étage 2 en vue de dessus : la ville d'Hautefaille se dessine à part (bâtiments LimeZu ou aplats). */
  private get city() { return profile().cur === 2 && PROJ === 'top'; }
  private get theme() { return profile().cur === 2 ? DUNGEONS.neo.theme : DUNGEONS.foret.theme; }

  private tilesL!: TileLayer;

  create() {
    this.tilesL = new TileLayer(this);
    // vue de dessus : cases carrées plus grandes, on recule un peu la caméra
    this.view.z = PROJ === 'top' ? (window.matchMedia('(pointer: coarse)').matches ? 0.62 : 0.75) : 1;
    const p = profile();
    if (!p.started) { this.scene.start('Title'); return; }
    this.world = C.genWorld(p.cur);
    // étage 1 : les recrues attendent devant les maisons du hameau
    if (p.cur <= 2) C.placeRecruits(this.world, C.recruitOffers(p).map(r => r.rid));
    this.me = { ...this.world.spawn };
    this.view.n = this.world.board.cols;
    this.busy = false; this.walking = false; this.props = []; this.labels.clear();
    this.ground = this.add.graphics();
    this.fx = this.add.graphics().setDepth(1);
    const hb = C.heroBuild(p);
    const sk = spriteFor(this, hb.kind, hb.skin, hb.look);
    this.avatar = sk && this.textures.exists(`u_${sk}`)
      ? (sk.startsWith('ts_')
        ? this.add.sprite(0, 0, `u_${sk}`, 0).setOrigin(0.5, TS[sk.slice(3)].foot / TS[sk.slice(3)].h).setScale(this.view.z).play(`a_${sk}_idle`)
        : this.add.sprite(0, 0, `u_${sk}`, 0).setOrigin(0.5, UNITS[sk].foot / UNITS[sk].h).setScale(2 * this.view.z))
      : this.add.text(0, 0, hb.emoji ?? KINDS[hb.kind].emoji, { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: '30px' }).setOrigin(0.5, 1);
    this.drawAll();
    const cam = this.cameras.main;
    cam.setZoom(1.1);
    const s = toScreen(this.view, this.me.x, this.me.y); cam.centerOn(s.sx, s.sy);

    const cellAt = (wx: number, wy: number) => toCell(this.view, wx, wy);
    this.follow = true;
    attachGestures(this, {
      hover: (wx, wy) => { this.hover = cellAt(wx, wy); this.hint(); },
      tap: (wx, wy) => {
        // un bâtiment ou un point de récolte se touche aussi sur son icône, dessinée au-dessus de sa case
        const o = this.world.objs.find(ob => { const q = toScreen(this.view, ob.x, ob.y); return Math.abs(wx - q.sx) < 22 && wy > q.sy - 36 && wy < q.sy + 10; });
        const c = o ? { x: o.x, y: o.y } : cellAt(wx, wy);
        if (c) this.click(c.x, c.y);
      },
      info: (wx, wy) => { this.hover = cellAt(wx, wy); this.hint(); },
      zoom: st => cam.setZoom(Math.max(0.6, Math.min(1.8, cam.zoom + st * 0.1))),
      panned: () => { this.follow = false; }
    });
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev.key));
    this.hud();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => { this.refreshNodes(); this.hint(); } });
    setMenuButton('☰', 'Menu : guide du hameau, accueil et paramètres', () => this.menu());
    crumb(`monde : étage ${p.cur}`);
    setReportContext(() => {
      const q = profile();
      return { scene: 'monde', floor: q.cur, pos: this.me, asc: q.asc, down: q.down, roster: q.roster.map(b => ({ kind: b.kind, lvl: b.lvl, picks: b.picks.length, equip: b.equip.map(i => i.id) })), team: q.team, res: q.res, cons: q.cons, inv: q.inv, stats: q.stats };
    }, () => this.close());
    this.events.once('shutdown', () => { setMenuButton(null); setReportContext(null); document.getElementById('hud')!.innerHTML = ''; });
    if (import.meta.env.DEV) (window as unknown as { world: unknown }).world = this;
    if (this.openPortal) { const dg = this.openPortal; this.openPortal = null; this.bag = C.defaultBag(p); this.portal(dg); }
    else if (!p.seen?.guide) { p.seen = { ...(p.seen ?? {}), guide: true }; saveProfile(p); this.guide(); }
  }

  // ------------------------------------------------------------ dessin

  // ------------------------------------------------------------ écriteaux (texte HTML net, posé sur la carte)
  private tagLayer?: HTMLDivElement;
  private tags: { el: HTMLDivElement; x: number; y: number; up: boolean }[] = [];
  /** Écriteau en coordonnées de la carte ; `up` : posé au-dessus du point (sinon en dessous). */
  private tag(x: number, y: number, html: string, cls = '', up = false) {
    if (!this.tagLayer) {
      this.tagLayer = document.createElement('div'); this.tagLayer.id = 'wTags'; document.body.appendChild(this.tagLayer);
      this.events.once('shutdown', () => { this.tagLayer?.remove(); this.tagLayer = undefined; this.tags = []; });
    }
    const el = document.createElement('div'); el.className = `wtag ${cls}`; el.innerHTML = `<span>${html}</span>`;
    this.tagLayer.appendChild(el); this.tags.push({ el, x, y, up });
    this.placeTags();
  }
  private clearTags() { for (const t of this.tags) t.el.remove(); this.tags = []; }
  /** Suit la caméra : position à l'écran, taille selon le zoom (dans des limites lisibles). */
  private placeTags() {
    const cam = this.cameras.main, wv = cam.worldView, z = cam.zoom, k = Math.max(0.8, Math.min(1.3, z)), box = this.game.canvas.getBoundingClientRect();
    for (const t of this.tags) {
      const x = box.left + (t.x - wv.x) * z, y = box.top + (t.y - wv.y) * z;
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${t.up ? '-100%' : '0'}) scale(${k.toFixed(3)})`;
      t.el.style.transformOrigin = t.up ? '50% 100%' : '50% 0';
    }
  }

  private drawAll() {
    this.clearTags();
    for (const o of this.props) { this.tweens.killTweensOf(o); o.destroy(); }
    this.props = []; this.labels.clear();
    const b = this.world.board, g = this.ground, p2 = profile().cur === 2;
    g.clear();
    const th = this.theme, marsh = p2 ? th : DUNGEONS.marais.theme;
    setAmbiance(kindOf(th), th);
    if (this.city) { this.tilesL.clear(); this.drawCity(); }
    // sol en tuiles pixel art (marais teinté), sinon le dessin d'origine
    const tiled = this.city || this.tilesL.draw(this.view, b.grid, th, { marshAt: c => !!c.dead || c.t === 'm', deco: true, depthBase: 10 });
    if (!tiled) {
      drawSkirt(g, this.view, b.cols, th, (x, y) => !!C.cell(b, x, y));
      for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) { const c = b.grid[y][x]; drawTile(g, this.view, c, x, y, c.dead || (c.t === 'm') ? marsh : th, !!c.dead); }
    }
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) {
      const c = b.grid[y][x];
      if ((c.t === 't' || c.t === 'r') && !(tiled && (PROJ === 'top' || c.t === 'r' || (!p2 && !c.dead)))) {
        const og = this.add.graphics().setDepth(10 + depthOf(this.view, x, y) * 10);
        drawObstacle(og, this.view, x, y, c.t, p2 ? 'neon' : c.dead ? 'dead' : 'oak', (c.v as number) ?? 0.5);
        this.props.push(og);
      }
    }
    for (const o of this.world.objs) {
      if (this.city && o.type !== 'node' && o.type !== 'recruit') continue;   // la ville dessine ses lieux elle-même (drawCity)
      // grands bâtiments : centrés sur leurs 2 cases
      const { sx, sy } = toScreen(this.view, o.x + (C.objWidth(o) - 1) / 2, o.y), d = 10 + Math.max(...C.objCells(o).map(([x, y]) => depthOf(this.view, x, y))) * 10;
      const base = this.add.graphics().setDepth(d - 1);
      const col = o.type === 'node' ? NODE_COLOR[o.kind!] : o.type === 'portal' || o.type === 'rift' ? 0x9a6aff : o.type === 'locked' ? 0x5a5a8a : 0xd9b38a;
      base.fillStyle(0x000000, 0.25); base.fillEllipse(sx, sy + 2, 40, 18);
      base.fillStyle(col, o.type === 'node' ? 0.5 : 0.85); base.fillEllipse(sx, sy - 2, 34, 15);
      this.props.push(base);
      // recrue devant sa maison : le personnage (couleur jaune tant qu'il n'a pas rejoint l'équipe) et un écriteau
      if (o.type === 'recruit') {
        if (o.gone) { base.clear(); continue; }
        const r = (RECRUITS[1] || []).concat(RECRUITS[2] || []).find(x => x.rid === o.rid)!, z = this.view.z, sk = spriteOf(r.kind)?.replace(/^ts_/, '') ?? '', yk = sk.replace('_blue', '_yellow'), k = TS[yk] ? yk : sk;
        base.clear(); base.fillStyle(0xffd27a, 0.35); base.fillEllipse(sx, sy + 14 * z, 44 * z, 18 * z);
        if (PROJ === 'top' && TS[k] && this.textures.exists(`u_ts_${k}`)) {
          const u = TS[k], spr = this.add.sprite(sx, sy + 18 * z, `u_ts_${k}`).setOrigin(0.5, u.foot / u.h).setScale(z * u.scale).setDepth(d).play({ key: `a_ts_${k}_idle`, startFrame: o.idx % 3 });
          this.props.push(spr);
        } else this.props.push(this.add.text(sx, sy + 4, r.emoji ?? KINDS[r.kind].emoji, { fontFamily: 'system-ui, "Segoe UI Emoji", sans-serif', fontSize: '28px' }).setOrigin(0.5, 1).setDepth(d));
        // en ville, l'écriteau passe sous ses pieds : au-dessus, il cacherait celui du lieu voisin
        if (this.city) this.tag(sx, sy + 24 * z, `${r.emoji ?? KINDS[r.kind].emoji} ${esc(r.name)}<small>✋ à recruter</small>`, 'bob');
        else this.tag(sx, sy - 52 * z, `${r.emoji ?? KINDS[r.kind].emoji} ${esc(r.name)}<small>✋ à recruter</small>`, 'bob', true);
        continue;
      }
      // vue de dessus : un vrai bâtiment Tiny Swords à la place de l'icône (sauf ressources, Faille et lieux sans image)
      const bk = PROJ === 'top' ? PLACE_BUILDING[placeKey(o)] : undefined;
      if (bk && this.textures.exists(`b_${bk}`)) {
        base.clear(); base.fillStyle(0x000000, 0.22); base.fillEllipse(sx, sy + 20 * this.view.z, 70 * this.view.z, 22 * this.view.z);
        const B = BUILDINGS[bk], k = buildingScale(o.type, bk) * this.view.z;
        const im = this.add.image(sx, sy + 26 * this.view.z, `b_${bk}`).setOrigin(0.5, 1).setScale(k).setDepth(d);
        if (o.type === 'portal' && this.lockOf(o)) im.setAlpha(0.5).setTint(0x9a9a9a);
        this.props.push(im);
        if (!(o.type === 'portal' && this.lockOf(o))) this.tilesL.occluders.push(im);
        // petit écriteau sous le bâtiment
        const name = o.type === 'portal' ? '' : PLACE_NAME[o.type] ?? '';
        if (name) this.tag(sx, sy + 28 * this.view.z, esc(name));   // écriteau net (texte HTML), jamais caché par le bâtiment voisin
        if (o.type === 'portal') {
          const step = o.dg === 'foret' ? '① ' : o.dg === 'marais' ? '② ' : o.dg === 'grotte' ? '④ ' : '', locked = !!this.lockOf(o);
          this.tag(sx, sy + 26 * this.view.z - B.h * k - 4, `${step}${esc(DUNGEONS[o.dg!].name)}${locked ? ' 🔒' : ''}`, locked ? 'big off' : 'big', true);
        }
        continue;
      }
      // vue de dessus : points de récolte dessinés (herbes, champignons, buisson fleuri, bûches, source)
      if (PROJ === 'top' && o.type === 'node' && this.textures.exists(`n_${o.kind}`)) {
        const z = this.view.z;
        base.clear(); base.fillStyle(NODE_COLOR[o.kind!], 0.4); base.fillEllipse(sx, sy + 14 * z, 56 * z, 24 * z);
        base.lineStyle(2, 0xfff3c0, 0.8); base.strokeEllipse(sx, sy + 14 * z, 56 * z, 24 * z);
        const im = this.add.image(sx, sy + 22 * z, `n_${o.kind}`).setOrigin(0.5, 1).setScale(0.85 * z).setDepth(d);
        this.props.push(im); this.labels.set(o.idx, im);
        if (o.kind === 'fleur' || o.kind === 'herbe') this.tweens.add({ targets: im, scaleY: 0.85 * z * 1.04, yoyo: true, repeat: -1, duration: 1300 + (o.idx % 5) * 140, ease: 'Sine.easeInOut' });
        continue;
      }
      const icon = o.type === 'node' ? WRES[NODES[o.kind!].res].i : o.type === 'portal' ? DUNGEONS[o.dg!].icon : o.type === 'locked' ? o.icon! : ICON[o.type];
      const t = this.add.text(sx, sy + 4, icon, { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: o.type === 'node' ? '24px' : '32px' }).setOrigin(0.5, 1).setDepth(d);
      this.props.push(t); this.labels.set(o.idx, t);
      if (o.type === 'portal' || o.type === 'rift') {
        this.tweens.add({ targets: t, y: sy - 4, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
        // panneau : ordre de la route et verrou éventuel
        const step = o.type === 'rift' ? (o.fl === 1 ? '③ ' : '') : o.dg === 'foret' ? '① ' : o.dg === 'marais' ? '② ' : o.dg === 'grotte' ? '④ ' : '';
        const name = o.type === 'rift' ? (o.fl === 2 ? 'Faille descendante' : 'La Faille') : DUNGEONS[o.dg!].name;
        const locked = !!this.lockOf(o);
        this.tag(sx, sy - 40, `${step}${esc(name)}${locked ? ' 🔒' : ''}`, locked ? 'big off' : 'big', true);
        if (locked) t.setAlpha(0.45);
      }
    }
    this.refreshNodes();
    this.villageLife();
    this.placeAvatar();
  }

  /** Hautefaille : sol (trottoirs, routes, gazon), marquages, bâtiments, décors et écriteaux des lieux.
   *  Images LimeZu (privées) à leur taille d'origine : une case = 2 × 2 tuiles. Sans elles, des aplats. */
  private drawCity() {
    const v = this.view, z = v.z, b = this.world.board, d = C.cityData(), n = b.cols, S = 64 * z;
    const has = this.textures.exists('city_ground');
    const at = (x: number, y: number) => toScreen(v, x, y);
    const dep = (y: number) => 10 + depthOf(v, 0, y) * 10;
    // sol
    const flat = this.add.graphics().setDepth(-12); this.props.push(flat);
    const FLAT = { pave: 0xcfc6b4, road: 0x55545c, grass: 0x5f9e55 } as const;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = b.grid[y][x], gk = (c.gk as C.CityGround) ?? 'pave', p = at(x, y), f = CITY.ground.indexOf(gk);
      if (has && f >= 0) this.props.push(this.add.image(p.sx, p.sy, 'city_ground', f).setScale(z).setDepth(-12));
      else { flat.fillStyle(FLAT[gk], 1); flat.fillRect(p.sx - S / 2, p.sy - S / 2, S, S); }
    }
    // marquages : bordures, lignes médianes, passages piétons
    const mk = this.add.graphics().setDepth(-11); this.props.push(mk);
    const road = (x: number, y: number) => b.grid[y]?.[x]?.gk === 'road';
    const inH = (y: number) => d.roads.h.some(([a, e]) => y >= a && y <= e), inV = (x: number) => d.roads.v.some(([a, e]) => x >= a && x <= e);
    const zebraCol = (x: number) => d.roads.v.some(([a, e]) => x === a - 1 || x === e + 1), zebraRow = (y: number) => d.roads.h.some(([a, e]) => y === a - 1 || y === e + 1);
    mk.fillStyle(0x3c3a42, 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (road(x, y)) {
      const p = at(x, y);
      if (!road(x, y - 1) && y > 0) mk.fillRect(p.sx - S / 2, p.sy - S / 2, S, 3 * z);
      if (!road(x, y + 1) && y < n - 1) mk.fillRect(p.sx - S / 2, p.sy + S / 2 - 3 * z, S, 3 * z);
      if (!road(x - 1, y) && x > 0) mk.fillRect(p.sx - S / 2, p.sy - S / 2, 3 * z, S);
      if (!road(x + 1, y) && x < n - 1) mk.fillRect(p.sx + S / 2 - 3 * z, p.sy - S / 2, 3 * z, S);
    }
    mk.fillStyle(0xeeece4, 0.95);
    for (const [a] of d.roads.h) for (let x = 0; x < n; x++) {
      if (inV(x)) continue;
      const p = at(x, a);
      if (zebraCol(x)) { for (let yy = a; yy <= a + 1; yy++) for (let k = 0; k < 4; k++) { const q = at(x, yy); mk.fillRect(q.sx - 22 * z, q.sy - S / 2 + (6 + k * 16) * z, 44 * z, 9 * z); } }
      else mk.fillRect(p.sx - 14 * z, p.sy + S / 2 - 2 * z, 28 * z, 4 * z);
    }
    for (const [a] of d.roads.v) for (let y = 0; y < n; y++) {
      if (inH(y)) continue;
      const p = at(a, y);
      if (zebraRow(y)) { for (let xx = a; xx <= a + 1; xx++) for (let k = 0; k < 4; k++) { const q = at(xx, y); mk.fillRect(q.sx - S / 2 + (6 + k * 16) * z, q.sy - 22 * z, 9 * z, 44 * z); } }
      else mk.fillRect(p.sx + S / 2 - 2 * z, p.sy - 14 * z, 4 * z, 28 * z);
    }
    // bâtiments (emprise exacte, bas centré) et décors
    const label = (x: number, y: number, top: string, sub: string, _depth: number, col = '#ffe9a8') => this.tag(x, y, `<span style="color:${col}">${esc(top)}</span><small>${esc(sub)}</small>`, 'city', true);
    for (const bd of d.blds) {
      const tex = `${bd.p ? 'cp' : 'cb'}_${bd.k}`, bot = bd.y + bd.h - 1, p = at(bd.x + (bd.w - 1) / 2, bot), dd = dep(bot) + 6;
      if (this.textures.exists(tex)) {
        const im = this.add.image(p.sx, p.sy + S / 2, tex).setOrigin(0.5, 1).setScale(z).setDepth(dd);
        this.props.push(im); this.tilesL.occluders.push(im);
      } else {
        const g = this.add.graphics().setDepth(dd); this.props.push(g);
        g.fillStyle(bd.p ? 0x9a9aa8 : 0x8a6a5a, 1); g.fillRect(p.sx - bd.w * S / 2 + 4 * z, p.sy + S / 2 - bd.h * S, bd.w * S - 8 * z, bd.h * S - 4 * z);
        g.fillStyle(0x000000, 0.25); g.fillRect(p.sx - bd.w * S / 2 + 4 * z, p.sy + S / 2 - S * 1.2, bd.w * S - 8 * z, S * 1.2 - 4 * z);
      }
    }
    for (const pr of d.props) {
      const tex = `cp_${pr.k}`; if (!this.textures.exists(tex)) continue;
      const p = at(pr.x, pr.y), im = this.add.image(p.sx, p.sy + (pr.k === 'pond' ? S : S / 2), tex).setOrigin(0.5, 1).setScale(z).setDepth(pr.k === 'pond' ? -10 : dep(pr.y) + 4);   // la mare est au ras du sol
      this.props.push(im);
      if ((CITY.props[pr.k]?.h ?? 0) > 64 && pr.k !== 'pond') this.tilesL.occluders.push(im);
    }
    // écriteaux des lieux, au-dessus de leur porte ; la Faille luit dans la fontaine
    for (const o of this.world.objs) {
      if (o.type === 'node' || o.type === 'recruit') continue;
      const p = at(o.x, o.y), top = 10000 + o.y;
      if (o.type === 'locked') { label(p.sx, p.sy - S * 0.55, `${o.icon} ${o.n} 🔒`, 'donjon · bientôt', top, '#c8c8d8'); continue; }
      if (o.type === 'portal') { const D = DUNGEONS[o.dg!], lk = !!this.lockOf(o); label(p.sx, p.sy - S * 0.55, `${D.icon} ${D.name}${lk ? ' 🔒' : ''}`, lk ? 'donjon · après le Musée' : `donjon · ${'★'.repeat(D.stars)}`, top, lk ? '#c8c8d8' : '#ffd27a'); continue; }
      if (o.type === 'rift') {
        // halo au sol autour du bassin, et lueur violette par-dessus (la fontaine est fendue par la Faille)
        const cx = p.sx + S / 2, cy = p.sy - S * 0.55;
        const halo = this.add.ellipse(cx, cy + S * 0.3, S * 3.4, S * 2.2, 0x7a40ff, 0.22).setDepth(-10).setBlendMode(1);
        const glow = this.add.ellipse(cx, cy - S * 0.1, S * 1.7, S * 1.2, 0x9a60ff, 0.22).setDepth(dep(o.y) + 7).setBlendMode(1);
        this.props.push(halo, glow);
        this.tweens.add({ targets: [halo, glow], alpha: 0.1, scaleX: 1.1, scaleY: 1.1, yoyo: true, repeat: -1, duration: 1600, ease: 'Sine.easeInOut' });
        const [a, sub] = CITY_NAME.rift; label(p.sx + S / 2, p.sy - S * 2.4, `🌀 ${a}`, sub, top, '#d8b8ff'); continue;
      }
      const [a, sub] = CITY_NAME[o.type] ?? [NAME[o.type] ?? o.type, ''];
      label(p.sx, p.sy - S * 0.55, `${ICON[o.type] ?? ''} ${a}`, sub, top);
    }
  }

  private refreshNodes() {
    const p = profile(), now = Date.now();
    for (const o of this.world.objs) if (o.type === 'node') {
      const l = this.labels.get(o.idx), ready = C.nodeReady(p, o.id!, now);
      l?.setAlpha(ready ? 1 : 0.35);
      if (l instanceof GameObjects.Image) { if (ready) l.clearTint(); else l.setTint(0x8a8a8a); }
    }
  }

  /** Décor vivant de l'étage 1 (vue de dessus) : villageois, animaux, buissons… lus dans la carte (monde1.json ou éditeur).
   *  Rien ne bloque le passage ; un élément dont l'image manque (images privées absentes) est simplement omis. */
  private villageLife() {
    if (PROJ !== 'top' || profile().cur === 2) return;
    const v = this.view, z = v.z;
    const at = (x: number, y: number) => { const q = toScreen(v, x, y); return { x: q.sx, y: q.sy + 18 * z, d: 10 + depthOf(v, x, y) * 10 + 4 }; };
    const unit = (k: string, x: number, y: number, left = false, sc?: number) => {
      const u = TS[k], p = at(x, y);
      const s = this.add.sprite(p.x, p.y, `u_ts_${k}`).setOrigin(0.5, u.foot / u.h).setScale(z * (sc ?? u.scale)).setDepth(p.d).setFlipX(left)
        .play({ key: `a_ts_${k}_idle`, startFrame: Math.floor(x * 5 + y) % 3 });
      this.props.push(s); return s;
    };
    /** Va-et-vient le long d'un chemin (cases), avec une pause à chaque bout. */
    const walker = (k: string, pts: [number, number][], speed = 1.6, pause = 1400) => {
      const s = unit(k, pts[0][0], pts[0][1]), hasRun = this.anims.exists(`a_ts_${k}_run`);
      let i = 0, dir = 1;
      const step = () => {
        if (!s.active) return;
        const j = i + dir;
        if (j < 0 || j >= pts.length) { dir = -dir; s.play(`a_ts_${k}_idle`, true); this.time.delayedCall(pause, () => { if (s.active) step(); }); return; }
        const a = at(pts[i][0], pts[i][1]), b = at(pts[j][0], pts[j][1]), dist = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
        if (Math.abs(b.x - a.x) > 1) s.setFlipX(b.x < a.x);
        if (hasRun) s.play(`a_ts_${k}_run`, true);
        this.tweens.add({ targets: s, x: b.x, y: b.y, duration: Math.max(1, dist / Math.max(0.1, speed)) * 1000, onUpdate: () => s.setDepth(Math.max(a.d, b.d)),
          onComplete: () => { i = j; step(); } });
      };
      if (pts.length > 1) this.time.delayedCall(300 + Math.random() * 1500, step);
    };
    for (const it of C.worldData().deco) {
      if (it.t === 'unit') { if (this.textures.exists(`u_ts_${it.k}`) && TS[it.k]) unit(it.k, it.x, it.y, !!it.flip, it.s); }
      else if (it.t === 'walk') { if (this.textures.exists(`u_ts_${it.k}`) && TS[it.k] && it.pts.length) walker(it.k, it.pts, it.speed, it.pause); }
      else if (it.t === 'img') {
        // cc0…cc14 : planche de petits décors libres ; sign1, sign2, scarecrow : décors libres ; le reste : images privées
        const cc = /^cc(\d+)$/.exec(it.k), tex = cc ? 'ts_deco' : PUBLIC_PROPS.includes(it.k) ? `pd_${it.k}` : `d_${it.k}`;
        if (!this.textures.exists(tex)) continue;
        const p = at(it.x, it.y), im = this.add.sprite(p.x, p.y, tex, cc ? +cc[1] : 0).setOrigin(0.5, 1).setScale(it.s * z).setDepth(p.d - 1);
        if (it.k === 'fishhut' || it.k === 'deadtree' || /^(bld_|tree\d)/.test(it.k)) this.tilesL.occluders.push(im);
        if (it.k.startsWith('cloud')) im.setDepth(5000).setAlpha(0.85);   // les nuages passent au-dessus de tout
        if (tex.startsWith('d_') && DECO[it.k].n > 1) im.play({ key: `a_d_${it.k}`, startFrame: Math.floor(it.x * 3 + it.y) % DECO[it.k].n });
        this.props.push(im);
      } else if (it.t === 'tree' && this.textures.exists('ts_tree')) {
        const p = at(it.x, it.y);
        const t = this.add.sprite(p.x, p.y, 'ts_tree', 0).setOrigin(0.5, 0.86).setScale(it.s * z).setDepth(p.d).play({ key: 'a_ts_tree', startFrame: Math.floor(it.x + it.y) % 4 });
        this.props.push(t); this.tilesL.occluders.push(t);
      }
    }
  }

  /** Décalage des pieds : sous le centre de la case en vue de dessus. */
  private footY() { return PROJ === 'top' ? 18 * this.view.z : -2; }
  private placeAvatar() {
    const { sx, sy } = toScreen(this.view, this.me.x, this.me.y);
    this.avatar.setPosition(sx, sy + this.footY()).setDepth(10 + depthOf(this.view, this.me.x, this.me.y) * 10 + 5);
  }

  update(time: number, dt: number) {
    this.placeTags();
    const cam = this.cameras.main, sx = this.avatar.x, sy = this.avatar.y;
    // arbres et bâtiments transparents quand le héros passe derrière
    const av = this.avatar, aw = av.displayWidth, ah = av.displayHeight;
    this.tilesL.fadeOccluders([{ x: av.x - aw * av.originX + aw * 0.25, y: av.y - ah * av.originY + ah * 0.2, w: aw * 0.5, h: ah * 0.6, depth: av.depth }], dt);
    if (this.follow) {        // la caméra suit le héros en douceur, sauf si on l'a déplacée à la main
      const k = 1 - Math.exp(-Math.min(dt, 50) / 160);
      cam.scrollX += (sx - cam.width / 2 - cam.scrollX) * k;
      cam.scrollY += (sy - cam.height / 2 - cam.scrollY) * k;
    }
    // respiration au repos
    if (!this.walking && this.avatar instanceof GameObjects.Sprite && !this.avatar.texture.key.startsWith('u_ts_')) { const z = 2 * this.view.z; this.avatar.setScale(z, z * (1 + 0.03 * Math.sin(time / 420))); }
    const g = this.fx; g.clear();
    if (this.hover && !screenOpen()) {
      const o = this.objAt(this.hover.x, this.hover.y);
      g.lineStyle(2, o ? 0xffe27a : 0xffffff, 0.7); diamondPath(g, this.view, this.hover.x, this.hover.y); g.strokePath();
    }
  }

  private objAt(x: number, y: number): WorldObj | null {
    const c = C.cell(this.world.board, x, y);
    return c && c.obj != null ? this.world.objs[c.obj] : null;
  }

  // ------------------------------------------------------------ déplacements

  /** Marche continue le long du chemin (comme en combat) : vitesse constante, rebond des pas,
   *  de face ou de dos et tourné dans le sens de la marche, profondeur mise à jour en route. */
  private walk(path: [number, number][]) {
    if (!path.length) return Promise.resolve();
    this.follow = true;
    const spr = this.avatar instanceof GameObjects.Sprite ? this.avatar : null;
    const base = spr ? spr.texture.key.replace(/^u_/, '').replace(/_back$/, '') : '', ts = base.startsWith('ts_');
    const pts: [number, number][] = [[this.me.x, this.me.y], ...path], segs = path.length, per = 165;
    let seg = -1;
    this.walking = true;
    return new Promise<void>(res => this.tweens.addCounter({
      from: 0, to: segs, duration: per * segs, ease: segs > 1 ? 'Linear' : 'Sine.easeInOut',
      onUpdate: tw => {
        const v = tw.getValue() ?? 0, i = Math.min(segs - 1, Math.floor(v)), f = v - i, a = pts[i], b = pts[i + 1];
        const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
        if (i !== seg) {
          seg = i;
          if (spr) {
            const p = toScreen(this.view, a[0], a[1]), q = toScreen(this.view, b[0], b[1]), key = q.sy < p.sy - 0.5 ? `${base}_back` : base;
            if (Math.abs(q.sx - p.sx) > 0.5) spr.setFlipX(q.sx < p.sx);
            if (ts) { if (spr.anims.currentAnim?.key !== `a_${base}_run`) spr.play(`a_${base}_run`); }
            else if (this.textures.exists(`u_${key}`) && spr.anims.currentAnim?.key !== `a_${key}`) { spr.setTexture(`u_${key}`); spr.play(`a_${key}`); }
          }
        }
        // la case « occupée » change à mi-chemin, pour l'ordre d'affichage et la caméra
        const near = f < 0.5 ? a : b; this.me = { x: near[0], y: near[1] };
        const { sx, sy } = toScreen(this.view, x, y), bob = Math.abs(Math.sin(v * Math.PI * 2)) * 2.5;
        this.avatar.setPosition(sx, sy + this.footY() - bob).setDepth(10 + depthOf(this.view, x, y) * 10 + 5);
      },
      onComplete: () => {
        const e = pts[segs]; this.me = { x: e[0], y: e[1] }; this.placeAvatar(); this.walking = false;
        if (spr) { if (ts) spr.play(`a_${base}_idle`); else { spr.stop(); spr.setTexture(`u_${base}`, 0); } }
        res();
      }
    }));
  }
  private async click(x: number, y: number) {
    if (this.busy) return;
    const c = C.cell(this.world.board, x, y), o = this.objAt(x, y) ?? (c && typeof c.bo === 'number' ? this.world.objs[c.bo] : null);
    this.busy = true;
    try {
      if (o) {
        const t = C.approach(this.world, this.me.x, this.me.y, o);
        if (!t) { this.float(o.x, o.y, "Impossible de s'en approcher", '#ffd85a'); return; }
        await this.walk(t.path);
        this.interact(o);
        return;
      }
      const r = C.worldReach(this.world, this.me.x, this.me.y), p = C.worldPath(this.world, r, x, y);
      if (p && p.length) await this.walk(p);
    } finally { this.busy = false; }
  }

  private float(x: number, y: number, txt: string, color: string) {
    const { sx, sy } = toScreen(this.view, x, y);
    const t = this.add.text(sx, sy - 50, txt, { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color, fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(9000);
    this.tweens.add({ targets: t, y: sy - 95, alpha: 0, duration: 1400, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------ interface

  private hud() {
    const p = profile(), el = document.getElementById('hud')!;
    const res = Object.entries(WRES).map(([k, r]) => `<i class="${p.res[k] ? '' : 'z'}" title="${esc(r.n)}">${r.i} ${p.res[k] || 0}</i>`).join('');
    const cons = WCONS.map(c => `<i class="${p.cons[c.id] ? '' : 'z'}" title="${esc(SPELLS[c.id].name)}">${SPELLS[c.id].icon} ${p.cons[c.id] || 0}</i>`).join('');
    const hb = C.heroBuild(p);
    const test = p.cur === 1 && C.customWorldActive() ? `<i class="maptest">🧪 Carte d'essai · <a href="editeur.html">éditeur</a> · <a href="?carte=officielle">revenir à l'officielle</a></i>` : '';
    el.innerHTML = `<div class="chips"><i>🏘️ Étage ${p.cur} · ${this.floorName}</i>${test}<i>${hb.emoji ?? KINDS[hb.kind].emoji} ${esc(hb.name)} · niv. ${hb.lvl}</i></div><div class="chips">${res}</div><div class="chips">${cons}</div><div class="hint" id="wHint"></div>`;
    this.hint();
  }

  private hint() {
    const el = document.getElementById('wHint'); if (!el) return;
    const o = this.hover ? this.objAt(this.hover.x, this.hover.y) : null;
    el.style.display = !o && window.matchMedia?.('(pointer: coarse)').matches ? 'none' : '';
    if (!o) { el.innerHTML = 'Cliquez pour marcher, glissez pour regarder ailleurs. Récoltez 🌿, fabriquez chez l\'Alchimiste ⚗️, équipez-vous à l\'Armurerie 🔨, recrutez les compagnons qui attendent devant les maisons, puis entrez dans un donjon par un portail. Molette : zoom · ☰ : menu et guide du hameau.'; return; }
    if (o.type === 'node') {
      const N = NODES[o.kind!], r = WRES[N.res], p = profile(), now = Date.now();
      el.innerHTML = `<b>${r.i} ${esc(N.n)}</b> · donne ${N.amt[0]}–${N.amt[1]} ${esc(r.n)}. ${C.nodeReady(p, o.id!, now) ? '✅ Prêt à récolter.' : `⏳ Repousse dans ${fmtTime(p.nodes[o.id!] - now)}.`}`;
      return;
    }
    if (o.type === 'portal') { const d = DUNGEONS[o.dg!], why = this.lockOf(o); el.innerHTML = `<b>${d.icon} ${esc(d.name)}</b> ${'★'.repeat(d.stars)} · ${why ? `🔒 ${esc(why)}` : esc(d.desc)}`; return; }
    if (o.type === 'recruit') { const r = C.recruitOffers(profile()).find(x => x.rid === o.rid); if (r) { el.innerHTML = `<b>${r.emoji ?? KINDS[r.kind].emoji} ${esc(r.name)}</b> · ${esc(r.title)} (${esc(KINDS[r.kind].name)}) · touchez pour lui proposer de vous rejoindre.`; return; } }
    if (o.type === 'locked') { el.innerHTML = `<b>${o.icon} ${esc(o.n!)}</b> · 🔒 fermé pour l'instant : ce donjon arrive dans une prochaine version.`; return; }
    if (o.type === 'rift') {
      const p = profile();
      el.innerHTML = o.fl === 2 ? '<b>🌀 Faille descendante</b> · redescendre à l\'étage 1, les Terres d\'Ombrebois.'
        : p.down[1] ? '<b>🌀 La Faille</b> · le Gardien est vaincu : elle mène à l\'étage 2.'
        : p.asc[1] ? '<b>🌀 La Faille</b> · vous avez franchi l\'Ascension : elle mène directement devant le Gardien, ou vous laisse la refaire.'
        : '<b>🌀 La Faille</b> · une déchirure dans le ciel. Derrière : l\'Ascension, puis le Gardien des Âges.';
      return;
    }
    if (o.type === 'pigeon') { el.innerHTML = '<b>🕊️ Le Pigeonnier</b> · jouer en ligne avec un ami (code à 4 caractères). Vous emportez votre sac (jusqu\'à 3 de chaque consommable du coffre).'; return; }
    if (o.type === 'dummy') { el.innerHTML = '<b>🎯 Mannequin d\'entraînement</b> · lance le tutoriel : un combat guidé pour apprendre les bases.'; return; }
    el.innerHTML = `<b>${ICON[o.type]} ${o.type === 'barracks' && profile().cur === 2 ? 'Le Bureau des recrues' : NAME[o.type]}</b>`;
  }

  private onKey(k: string) {
    if (screenOpen()) {
      if (k === 'Escape') document.querySelector<HTMLElement>('#ui [data-back]')?.click();
      else if (k === 'Enter') document.querySelector<HTMLElement>('#ui [data-default]')?.click();
      return;
    }
    if (k === 'Escape') this.scene.start('Title');
  }

  private lockOf(o: WorldObj) { const p = profile(); return C.lockedReason(p.stats.best, p.asc, o); }

  /** Guide du hameau : chaque bâtiment, ce qu'il fait et ce qu'il demande. Affiché une fois après le prologue, puis depuis le menu ☰. */
  private guide(then: () => void = () => this.close()) {
    const p = profile(), f2 = p.cur === 2;
    const cons = WCONS.map(c => `${SPELLS[c.id].icon} ${SPELLS[c.id].name} (${wcost(c.cost, c.cost)})`).join(', ');
    const rec = (RECRUITS[p.cur] || []).map(r => `${r.emoji ?? KINDS[r.kind].emoji} ${r.name} (${wcost(r.cost, r.cost)})`).join(', ');
    const mats = [...new Set(Object.values(DUNGEONS).filter(d => !d.hidden).flatMap(d => d.res))].map(k => `${RES[k].i} ${RES[k].n}`).join(', ');
    const row = (i: string, n: string, d: string) => `<div class="item"><span style="font-size:26px">${i}</span><span class="grow"><b>${n}</b><small>${d}</small></span></div>`;
    showScreen(`<h1>🏘️ ${f2 ? 'Hautefaille' : 'Le hameau'}</h1><p class="sub">Ce que fait chaque endroit, en quelques mots.</p><div class="list">
      ${row('🌿', 'Points de récolte', `Herbes, champignons, fleurs, eau, bois : touchez-les pour récolter. Ils repoussent en 4 à 8 minutes.`)}
      ${row('⚗️', 'L\'Alchimiste', `Transforme vos récoltes en consommables pour les combats : ${cons}.`)}
      ${f2 ? row('⚔️', 'Le Bureau des recrues', `Recrutez des compagnons avec vos récoltes : ${rec || 'tous recrutés'}. Choisissez l'équipe (3 héros au plus) et leur façon de jouer.`) : row('🧑‍🤝‍🧑', 'Les recrues', `Elles attendent devant les maisons du hameau : touchez-les pour les recruter avec vos récoltes (${rec || 'toutes recrutées'}). L'équipe (3 héros au plus) se choisit en entrant dans un donjon.`)}
      ${row('🔨', "L'Armurerie", `Fabrique et améliore l'équipement avec les matériaux rapportés des donjons : ${mats}.`)}
      ${row('📦', 'Le Coffre', 'Tout ce que vous possédez : récoltes, consommables, matériaux et équipement de réserve.')}
      ${row('🎯', 'Le Mannequin', 'Un combat guidé pour apprendre les bases.')}
      ${row('🕊️', 'Le Pigeonnier', 'Jouer à deux en ligne avec un ami.')}
      ${f2 ? '' : row('🛤️', 'La route', '① Forêt d\'Ombrebois, juste après le village · ② Marais Putride, ouvert après le premier boss de la Forêt · ③ La Faille, ouverte après le premier boss du Marais.')}
      </div><p class="sub" style="font-size:13px">Conseil : recrutez au moins un compagnon avant votre premier donjon. Ce guide reste accessible par le bouton ☰.</p>
      <div class="row"><button class="btn" data-default data-back data-act="ok">C'est parti ▶</button></div>`, () => then());
  }

  /** Menu ☰ : guide, accueil. */
  /** Miroir : changer l'apparence du héros (aventurier ou aventurière, couleurs). */
  private mirror() {
    const p = profile(), hb = C.heroBuild(p);
    const st = { skin: hb.skin && TS[hb.skin] ? hb.skin : 'adv_m', look: { ...NO_LOOK, ...(hb.look || {}) } };
    const draw = () => showScreen(`<h1>🪞 Miroir</h1><p class="sub">Ton reflet, tel que tu veux le voir.</p>${lookHtml(this, st.skin, st.look)}
      <div class="row"><button class="btn alt" data-back data-act="back">↩ Annuler</button><button class="btn" data-default data-act="ok">✔ Garder</button></div>`,
    act => {
      if (lookAct(act, st)) { draw(); return; }
      if (act === 'ok' && TS[st.skin]) { hb.skin = st.skin; hb.look = st.look; saveProfile(p); this.scene.restart(); hideScreen(); return; }
      this.menu();
    });
    draw();
  }

  private menu() {
    if (screenOpen()) return;
    showScreen(`<h1>☰ Menu</h1><div class="menu"><button class="btn" data-act="team">👥 Équipe et compagnons</button><button class="btn" data-act="mirror">🪞 Miroir : apparence</button><button class="btn" data-act="guide">📖 Guide du hameau</button><button class="btn alt" data-act="title">🏠 Accueil et paramètres</button><button class="btn alt" data-default data-back data-act="back">↩ Fermer</button></div>`,
      act => { if (act === 'mirror') this.mirror(); else if (act === 'team') this.team(); else if (act === 'guide') this.guide(); else if (act === 'title') this.scene.start('Title'); else this.close(); });
  }

  /** Toute l'équipe : statistiques (classe, niveaux, équipement), passif, équipement et sorts. */
  private team() {
    const p = profile(), f = C.newFactory(), inTeam = new Set(['hero', ...p.team]);
    const builds = [...p.roster].sort((a, b) => +inTeam.has(b.rid) - +inTeam.has(a.rid));
    const heroes = builds.map(b => C.heroFromBuild(f, b));
    showScreen(`<h1>👥 Équipe et compagnons</h1><p class="sub">Touchez un personnage pour ouvrir ou fermer sa fiche. « Classe » : ce que la classe donne au départ ; puis ce qu'apportent les niveaux, l'équipement et les effets.</p>${teamHtml(heroes, h => inTeam.has(h.rid!) ? '✔ équipe ·' : '')}<div class="row"><button class="btn" data-default data-back data-act="back">↩ Retour</button></div>`,
      () => this.menu());
  }

  private interact(o: WorldObj) {
    const p = profile();
    switch (o.type) {
      case 'node': {
        const got = C.harvest(p, o.id!, o.kind!, this.rng, Date.now());
        if (!got) { this.float(o.x, o.y, `⏳ ${fmtTime(p.nodes[o.id!] - Date.now())}`, '#ffd85a'); return; }
        saveProfile(p); this.refreshNodes(); this.hud();
        this.float(o.x, o.y, `+${got.n} ${WRES[got.res].i}`, '#d6ffb0');
        return;
      }
      case 'alch': this.alch(); return;
      case 'chest': this.stash(); return;
      case 'barracks': this.barracks(); return;
      case 'recruit': this.recruitScreen(o); return;
      case 'smith': this.openSmith(); return;
      case 'board': this.board(); return;
      case 'altar': this.altar(); return;
      case 'house': this.float(o.x, o.y, HOUSE_LINE[o.kind!] ?? '🏠', '#fff3d6'); return;
      case 'portal': {
        const why = this.lockOf(o);
        if (why) { this.float(o.x, o.y, '🔒 Fermé', '#ffd85a'); showScreen(`<h1>🔒 ${esc(DUNGEONS[o.dg!].name)}</h1><p class="sub">${esc(why)}</p><div class="row"><button class="btn" data-default data-back data-act="ok">D'accord</button></div>`, () => this.close()); return; }
        this.bag = C.defaultBag(p); this.portal(o.dg!); return;
      }
      case 'rift':
        if (this.lockOf(o)) { showScreen(`<h1>🔒 La Faille</h1><p class="sub">${esc(this.lockOf(o)!)}</p><div class="row"><button class="btn" data-default data-back data-act="ok">D'accord</button></div>`, () => this.close()); return; }
        if (o.fl === 2) { p.cur = 1; saveProfile(p); this.scene.restart({}); return; }
        if (p.asc[1]) {
          // Ascension déjà franchie : on peut la refaire (pour le plaisir, ou battre son record)
          const rec = p.ascBest ? `<br>🏅 Votre record : ${p.ascBest.t} battements · ${p.ascBest.falls} chute${p.ascBest.falls > 1 ? 's' : ''}` : '';
          showScreen(`<h1>🌀 La Faille</h1><p class="sub">Vous avez déjà franchi l'Ascension.${rec}</p><div class="cards">
            ${p.down[1] ? '<button class="card" data-act="down"><b>⬇️ Étage 2</b><small>Descendre vers les étages inférieurs.</small></button>' : '<button class="card" data-act="warden"><b>🌀 Affronter le Gardien</b><small>La Faille mène directement devant lui.</small></button>'}
            <button class="card" data-act="asc"><b>🔁 Refaire l'Ascension</b><small>Les plateformes, rien que les plateformes. Sans risque.</small></button>
          </div><div class="row"><button class="btn alt" data-back data-act="back">↩ Plus tard</button></div>`, act => {
            if (act === 'down') { p.cur = 2; saveProfile(p); hideScreen(); this.scene.restart({}); return; }
            if (act === 'warden') { this.bag = C.defaultBag(p); this.portal('gardien'); return; }
            if (act === 'asc') { hideScreen(); this.scene.start('Ascent', { replay: true }); return; }
            this.close();
          });
          return;
        }
        this.scene.start('Ascent'); return;
      case 'locked': this.float(o.x, o.y, `🔒 ${o.n} : bientôt`, '#ffd85a'); return;
      case 'dummy': this.scene.start('Expedition', { dungeon: 'tuto' }); return;
      case 'pigeon': startCoop(this, true, () => this.close()); return;
      default: this.float(o.x, o.y, '🔒 Bientôt', '#ffd85a');
    }
  }

  private close() { hideScreen(); this.hud(); }

  private alch() {
    const p = profile();
    const inv = Object.entries(WRES).map(([k, r]) => `<span>${r.i} ${p.res[k] || 0}</span>`).join('');
    const list = WCONS.map(c => {
      const sp = SPELLS[c.id], n = p.cons[c.id] || 0, ok = C.canAfford(p.res, c.cost) && n < STASH_MAX;
      return `<div class="item"><span>${sp.icon}</span><span class="grow"><b>${esc(sp.name)} · ${n}/${STASH_MAX}</b><small>${esc(sp.desc ?? '')} · ${sp.cost} ⚡ en combat</small><small>${wcost(c.cost, p.res)}</small></span><button class="btn" data-act="brew:${c.id}" ${ok ? '' : 'disabled'}>Fabriquer</button></div>`;
    }).join('');
    showScreen(`<h1>⚗️ L'Alchimiste</h1><p class="sub">Les consommables se fabriquent ici, avec ce que vous récoltez dehors. Ils vont au coffre (${STASH_MAX} au plus de chaque).</p><div class="res">${inv}</div><div class="list" style="margin-top:12px">${list}</div><div class="row"><button class="btn" data-default data-back data-act="back">↩ Sortir</button></div>`,
      act => { if (act === 'back') { this.close(); return; } if (C.brew(p, act.slice(5))) saveProfile(p); this.alch(); });
  }

  private stash() {
    const p = profile();
    const chips = (o: [string, string, number][]) => o.map(([i, n, v]) => `<div class="bagc" title="${esc(n)}">${i} ${v}</div>`).join(' ');
    const dres = Object.entries(p.inv).filter(([, n]) => n > 0).map(([k, n]) => [RES[k]?.i ?? k, RES[k]?.n ?? k, n] as [string, string, number]);
    showScreen(`<h1>📦 Le Coffre</h1><p class="sub">Tout ce qui est ici est conservé d'une partie à l'autre.</p><div class="list">
      <h3>Ressources du monde</h3><div>${chips(Object.entries(WRES).map(([k, r]) => [r.i, r.n, p.res[k] || 0]))}</div>
      <h3>Consommables (${STASH_MAX} au plus de chaque)</h3><div>${chips(WCONS.map(c => [SPELLS[c.id].icon ?? '', SPELLS[c.id].name, p.cons[c.id] || 0]))}</div>
      <h3>Matériaux de donjon (pour l'équipement)</h3><div>${dres.length ? chips(dres) : '<p class="sub">Aucun pour l\'instant : ils se gagnent dans les donjons.</p>'}</div>
      <h3>Équipement en réserve</h3><p class="sub" style="text-align:left">${p.armory.chest.length ? p.armory.chest.map(it => `${it.i} ${esc(C.instName(it))}`).join(' · ') : 'Aucun objet en réserve.'}</p>
      </div><div class="row"><button class="btn" data-default data-back data-act="back">↩ Fermer</button></div>`, () => this.close());
  }

  private board() { showCodex(() => this.close()); }

  /** Autel des Échos : 1 éclat pour 3 passifs au hasard ; on en garde un, on garde le sien, ou on relance. */
  private altar() {
    const p = profile(), n = p.inv.eclat || 0, cost = C.ALTAR_COST;
    const tr = (k?: string | null) => k && TRAITS[k] ? `<b>${esc(TRAITS[k].n)}</b><small>${esc(TRAITS[k].d)}</small>` : '<b>Aucun passif</b>';
    const rows = p.roster.map(b => {
      const offer = p.altar?.[b.rid], em = KINDS[b.kind]?.emoji ?? '';
      if (!offer) return `<div class="item"><span>${em}</span><span class="grow"><b>${esc(b.name)}</b> · ${tr(b.trait)}</span><button class="btn" data-act="roll:${b.rid}" ${n >= cost ? '' : 'disabled'}>Tirage · ${cost} ✨</button></div>`;
      return `<div class="altar"><div class="item"><span>${em}</span><span class="grow"><b>${esc(b.name)}</b> · actuel : ${tr(b.trait)}</span></div>
        <div class="cards">${offer.map(t => `<button class="card" data-act="pick:${b.rid}:${t}"><b>✨ ${esc(TRAITS[t].n)}</b><small>${esc(TRAITS[t].d)}</small></button>`).join('')}</div>
        <div class="row" style="margin:6px 0 0"><button class="btn alt" data-act="keep:${b.rid}">Garder ${esc(b.trait && TRAITS[b.trait] ? TRAITS[b.trait].n : 'le sien')}</button><button class="btn alt" data-act="roll:${b.rid}" ${n >= cost ? '' : 'disabled'}>🎲 Relancer · ${cost} ✨</button></div></div>`;
    }).join('');
    showScreen(`<h1>✨ L'Autel des Échos</h1><p class="sub">Les échos des combattants d'autrefois murmurent ici. Pour ${cost} ✨ Éclat d'écho, l'autel propose 3 passifs au hasard : gardez-en un, gardez le vôtre, ou relancez. N'importe quel passif convient à n'importe qui.</p>
      <div class="res"><span>✨ ${n} Éclat${n > 1 ? 's' : ''} d'écho</span></div><p class="sub" style="font-size:12px">On en trouve sur les boss, parfois sur les élites, et dans certains événements.</p>
      <div class="list" style="margin-top:10px">${rows}</div><div class="row"><button class="btn" data-default data-back data-act="back">↩ Sortir</button></div>`,
      act => {
        const [a, rid, t] = act.split(':');
        if (a === 'back') { this.close(); return; }
        if (a === 'roll' && C.altarRoll(p, rid, this.rng)) crumb(`autel : tirage pour ${rid}`);
        if (a === 'pick' && C.altarPick(p, rid, t)) this.float(this.me.x, this.me.y, `✨ ${TRAITS[t].n}`, '#ffe9a8');
        if (a === 'keep') C.altarKeep(p, rid);
        saveProfile(p); this.altar();
      });
  }

  // ------------------------------------------------------------ caserne

  private barracks() {
    const p = profile();
    const card = (b: C.Build) => {
      const K = KINDS[b.kind], inTeam = p.team.includes(b.rid);
      const known = [...K.spells, ...b.picks.filter(x => SPELLS[x])].map(x => SPELLS[x].icon).join('');
      const tr = b.trait ? TRAITS[b.trait] : null, st = STANCES[b.stance || DEFAULT_STANCE[b.kind]];
      return `<div class="item"><span style="font-size:28px">${b.emoji ?? K.emoji}</span><span class="grow"><b>${esc(b.name)} · niv. ${b.lvl}</b><small>${esc(b.title ?? '')} · ${esc(K.name)}</small>${tr ? `<small style="color:#d6ffb0">✦ ${esc(tr.n)} : ${esc(tr.d)}</small>` : ''}<small>${known} · ${b.equip.map(i => i.i).join(' ') || 'sans équipement'}</small></span>
        <span style="display:grid;gap:4px">${b.hero ? '' : `<button class="btn alt" data-act="stn:${b.rid}" title="${esc(st.d)}">${st.i} ${esc(st.n)}</button>`}
        <button class="btn${inTeam ? '' : ' alt'}" data-act="tm:${b.rid}" ${b.hero ? 'disabled' : ''}>${inTeam ? '✔ Dans l\'équipe' : 'Emmener'}</button></span></div>`;
    };
    const offers = C.recruitOffers(p), lv = C.recruitLevel(p);
    const off = offers.map(r => { const K = KINDS[r.kind]; return `<div class="item"><span style="font-size:28px">${r.emoji ?? K.emoji}</span><span class="grow"><b>${esc(r.name)} · arrive niv. ${lv}</b><small>${esc(r.title)} · ${esc(K.name)}</small><small style="color:#d6ffb0">✦ ${esc(TRAITS[r.trait].n)} : ${esc(TRAITS[r.trait].d)}</small><small>${wcost(r.cost, p.res)}</small></span><button class="btn" data-act="rc:${r.rid}" ${C.canAfford(p.res, r.cost) ? '' : 'disabled'}>Recruter</button></div>`; }).join('');
    showScreen(`<h1>⚔️ ${p.cur === 2 ? 'Le Bureau des recrues' : 'La Caserne'}</h1><p class="sub">Choisissez votre équipe d'expédition (${C.TEAM_MAX} héros au plus). Tous gardent leurs niveaux, sorts et équipement.</p>
      <div class="list"><h3>Votre équipe · ${p.team.length}/${C.TEAM_MAX}</h3>${p.roster.map(card).join('')}
      <h3>Recrues de l'étage</h3><div class="res">${Object.entries(WRES).map(([k, r]) => `<span>${r.i} ${p.res[k] || 0}</span>`).join('')}</div>${off || `<p class="sub">Toutes les recrues de cet étage (${(RECRUITS[p.cur] || []).length}) vous ont rejoint.</p>`}</div>
      <div class="row"><button class="btn" data-default data-back data-act="back">↩ Sortir</button></div>`,
    act => {
      if (act === 'back') { this.close(); return; }
      const [a, id] = act.split(':');
      if (a === 'tm') C.toggleTeam(p, id);
      if (a === 'stn') C.cycleStance(p, id);
      if (a === 'rc' && C.recruit(p, id)) { const b = C.rosterGet(p, id)!; this.float(this.me.x, this.me.y, `${b.emoji ?? KINDS[b.kind].emoji} ${b.name} vous rejoint !`, '#d6ffb0'); }
      saveProfile(p); this.barracks();
    });
  }

  /** Une recrue devant sa maison : sa fiche, son prix, et on l'engage (elle rejoint l'équipe si une place est libre). */
  private recruitScreen(o: WorldObj) {
    const p = profile(), r = C.recruitOffers(p).find(x => x.rid === o.rid);
    if (!r) return;
    const K = KINDS[r.kind], tr = TRAITS[r.trait], ok = C.canAfford(p.res, r.cost);
    showScreen(`<h1>${r.emoji ?? K.emoji} ${esc(r.name)}</h1><p class="sub">${esc(r.title)} · ${esc(K.name)} · arrive au niveau ${C.recruitLevel(p)}</p>
      <div class="list"><p class="sub" style="text-align:left">${esc(K.desc ?? '')}</p><p class="sub" style="text-align:left;color:#d6ffb0">✦ ${esc(tr.n)} : ${esc(tr.d)}</p>
      <h3>Pour le convaincre</h3><p class="sub">${wcost(r.cost, p.res)}</p></div>
      <div class="row"><button class="btn" data-default data-act="rc" ${ok ? '' : 'disabled'}>🤝 Recruter</button><button class="btn alt" data-back data-act="back">↩ Plus tard</button></div>`,
    act => {
      if (act === 'rc' && C.recruit(p, r.rid)) {
        saveProfile(p); o.gone = true; const c = this.world.board.grid[o.y][o.x]; if (c.obj === o.idx) c.obj = null;
        this.close(); this.drawAll(); this.hud();
        this.float(o.x, o.y, `${r.emoji ?? K.emoji} ${r.name} vous rejoint !`, '#d6ffb0');
        return;
      }
      this.close();
    });
  }

  // ------------------------------------------------------------ forgeron du hameau

  private smithView(): ForgeView {
    const p = profile();
    return { forge: new C.Forge(p.armory, p.inv), party: this.smithParty, title: '🔨 L\'Armurerie', sub: 'Fabriquez et améliorez l\'équipement avec les matériaux rapportés des donjons.', back: { act: 'back', label: '↩ Sortir' } };
  }
  private openSmith() {
    const p = profile();
    this.smithParty = p.roster.map(b => C.heroFromBuild(C.newFactory(), b));
    this.forgeUi.reset();
    this.renderSmith();
  }
  private renderSmith() {
    const v = this.smithView();
    showScreen(this.forgeUi.html(v), act => {
      const p = profile();
      if (act === 'back') { C.writeBuilds(p, this.smithParty); saveProfile(p); this.close(); return; }
      this.forgeUi.handle(v, act);
      C.writeBuilds(p, this.smithParty); saveProfile(p);
      this.renderSmith();
    });
  }

  // ------------------------------------------------------------ portail

  private portal(dg: string) {
    const p = profile(), d = DUNGEONS[dg];
    const team = C.teamOf(p, C.newFactory());
    const bag = WCONS.map(c => { const n = this.bag[c.id] || 0, have = p.cons[c.id] || 0; return `<div class="bagc" title="${esc(SPELLS[c.id].name)}">${SPELLS[c.id].icon}<button data-act="bm:${c.id}" ${n <= 0 ? 'disabled' : ''}>−</button><b>${n}</b><button data-act="bp:${c.id}" ${n >= BAG_MAX || n >= have ? 'disabled' : ''}>+</button><small>/ ${have}</small></div>`; }).join(' ');
    showScreen(`<h1>${d.icon} ${esc(d.name)}</h1><p class="sub">${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)} · ${d.rooms ?? 10} salles<br>${esc(d.desc)}<br><span style="color:#ffcf70">${d.rule}</span><br>👑 ${esc(d.boss)}</p>
      <div class="list"><h3>Équipe · ${p.team.length}/${C.TEAM_MAX}</h3>${p.roster.map(b => {
        const K = KINDS[b.kind], inT = p.team.includes(b.rid), st = STANCES[b.stance || DEFAULT_STANCE[b.kind]];
        const sm = 'style="padding:6px 9px;font-size:13px;white-space:nowrap;min-width:0"';
        return `<div class="item" style="flex-wrap:nowrap;gap:6px"><span style="font-size:24px">${b.emoji ?? K.emoji}</span><span class="grow" style="min-width:0"><b>${esc(b.name)} · niv. ${b.lvl}</b><small>${esc(K.name)}${b.hero ? ' · votre héros' : ''}</small></span>
          ${b.hero ? '' : `<button class="btn alt" ${sm} data-act="stn:${b.rid}" title="${esc(st.d)}">${st.i} ${esc(st.n)}</button>`}
          <button class="btn${inT ? '' : ' alt'}" ${sm} data-act="tm:${b.rid}" ${b.hero ? 'disabled' : ''}>${inT ? '✔ Équipe' : '➕ Emmener'}</button></div>`;
      }).join('')}<p class="sub" style="text-align:left;font-size:12px">Posture : la façon de jouer de l'IA pour ce compagnon (touchez pour la changer).</p>${team.length < 2 ? '<p class="sub" style="color:#ffcf70">⚠️ Vous partez seul. Recrutez d\'abord un compagnon à la Caserne ⚔️ : les donjons sont pensés pour une équipe.</p>' : ''}
      <h3>Sac d'expédition · ${BAG_MAX} au plus de chaque</h3><div>${bag}</div></div>
      <div class="row"><button class="btn" data-default data-act="go">⚔️ Entrer</button>${dg === 'gardien' ? '' : '<button class="btn alt" data-act="local">🤝 À deux (même écran)</button><button class="btn alt" data-act="online">🌐 À deux (en ligne)</button>'}<button class="btn alt" data-back data-act="back">↩ Plus tard</button></div>`,
    act => {
      const [a, id] = act.split(':');
      if (a === 'back') { this.close(); return; }
      if (a === 'local' || a === 'online') { startCoop(this, a === 'online', () => this.portal(dg), dg); return; }
      if (a === 'tm') { C.toggleTeam(p, id); saveProfile(p); }
      if (a === 'stn') { C.cycleStance(p, id); saveProfile(p); }
      if (a === 'bm') this.bag[id] = Math.max(0, (this.bag[id] || 0) - 1);
      if (a === 'bp') this.bag[id] = Math.min(BAG_MAX, p.cons[id] || 0, (this.bag[id] || 0) + 1);
      if (a === 'go') {
        const bag = C.packBag(p, this.bag);
        saveProfile(p); hideScreen();
        this.scene.start('Expedition', { dungeon: dg, persistent: true, bag });
        return;
      }
      this.portal(dg);
    });
  }
}
