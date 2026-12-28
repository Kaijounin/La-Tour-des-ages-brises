// Scène principale : une expédition complète dans un donjon.
// Le moteur (src/core) calcule tout et émet des événements ; la scène les rejoue un à un,
// puis affiche l'écran de la phase en cours (niveau, portes, feu de camp, événement, forge…).
import { drawArena } from '../arenaArt';
import { TileLayer } from '../tiles';
import { PROJ_SHEETS, SPELL_FX, TS, UNITS } from '../sprites';
import { spriteFor } from '../looks';
import { kindOf, setAmbiance } from '../ambiance';
import { Scene, type GameObjects } from 'phaser';
import * as C from '../../core';
import { CONS, DEFAULT_STANCE, DUNGEONS, EVENTS, FLOOR2_VOICE, KINDS, RES, RULES, SPELLS, STANCES } from '../../data';
const RULES_LIMITS = RULES.limits;
import type { Battle, BattleEvent, Entity } from '../../core';
import { depthOf, TH, TW, toCell, toScreen, type IsoView, PROJ } from '../iso';
import { attachGestures } from '../gestures';
import { esc, hideScreen, playVoice, screenOpen, setMenuButton, showScreen } from '../ui';
import { teamHtml } from '../teamUi';
import { crumb, setReportContext } from '../bugReport';
import { addRecord, profile, saveProfile, settings, submitScore } from '../save';
import { diamond, diamondPath, drawObstacle, drawSkirt, drawTile } from '../draw';
import { TUTO_RECAP, TUTO_STEPS, type TutoState } from '../../data/tutorial';
import { cellHtml, cellTitle, entityHtml, statusIcons, tipHtml, type InfoCtx } from '../combatInfo';
import { applyForge, ForgeUI, type ForgeAction, type ForgeView } from '../forgeUi';
import { hashString, net } from '../net';
import type { CoopStart } from '../coopScreens';

/** État affiché d'un combattant (peut être en retard sur le moteur pendant les animations). */
interface Disp { x: number; y: number; hp: number; alive: boolean; alpha: number; emoji: GameObjects.Text; intent: GameObjects.Text; st: GameObjects.Text;
  /** Sprite pixel art (absent : on garde l'émoji) et dernière position dessinée (pour savoir s'il marche). */
  spr?: GameObjects.Sprite; sk?: string; lx?: number; ly?: number; walkT?: number;
  /** Construction (barricade) : une simple image posée au sol. */ img?: GameObjects.Image;
  /** En marche : progression (en cases), sens à l'écran (gauche ? de dos ?). */
  step?: number; left?: boolean; back?: boolean;
  /** Pose en cours (attaque, coup reçu) jusqu'à `poseT`, et petit élan vers la cible. */
  pose?: 'attack' | 'hurt'; poseT?: number; lunge?: { x: number; y: number; t0: number; dur: number } }
/** Action de jeu : tout ce qu'un joueur fait passe par là (solo, coop locale, coop en ligne). */
type GameAct = ({ t: 'move'; x: number; y: number } | { t: 'cast'; sid: string; x: number; y: number } | { t: 'end' } | { t: 'lv' | 'door' | 'fire' | 'evt'; i: number; k?: number }
  | { t: 'leave' | 'endless' | 'finish' | 'abandon' } | ForgeAction) & { pid?: number };
/** Fenêtre d'information (clic droit), déplaçable, 4 au plus. */
interface InfoWin { el: HTMLDivElement; kind: 'ent' | 'cell'; id?: number; x?: number; y?: number }

const INTENT_ICON: Record<string, string> = { attack: '⚔️', heal: '💚', summon: '🦟', move: '👣', wait: '💤' };
const INTENT_BG: Record<string, string> = { attack: '#a3201ce8', heal: '#1f7a3ae8', summon: '#6a2a9ae8', move: '#2a4f8ae8', wait: '#3a3f4ee8' };
const STATUS_TXT: Record<string, string> = {
  taunt: 'Provoqué !', root: '🌿 Immobilisé', dot: '☠️ Empoisonné', mark: '🎯 Marqué', riposte: '🔁 En garde', rage: '💢 Rage',
  hot: '⏳ Soin continu', guard: '🤝 Protégé', cleanse: '🧴 Purifié', bleed: '🩸 Saigne', energy: '+3 ⚡',
  shell: '🐢 Carapace reformée', farsight: '🦅 +2 portée', sap: '🔋 Surcharge : −3 ⚡', stun: '📡 Court-circuité'
};
const resIcon = (k: string) => RES[k]?.i ?? k;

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
  /** Barres de vie, au-dessus des sprites. */
  private gBars!: GameObjects.Graphics;
  private tilesL!: TileLayer;
  private tileImgs = false;
  private infoWins: InfoWin[] = [];
  /** Visée automatique : cibles valables du sort choisi, la meilleure d'abord, et celle visée. */
  private aims: { x: number; y: number }[] = [];
  private aimIdx = 0;
  /** Au doigt : case touchée une première fois (un second toucher confirme). */
  private pendingTap: { x: number; y: number } | null = null;
  /** Le zoom a été réglé à la main (sinon il s'adapte à l'écran). */
  private userZoom = false;
  private infoZ = 100;
  /** Coût en ⚡ prévisualisé (chemin survolé ou sort choisi). */
  private preview = 0;
  /** Écran secondaire ouvert par-dessus la phase (équipement depuis les portes). */
  private sub: 'equip' | null = null;
  private forgeUi = new ForgeUI();
  /** Expédition du profil sauvegardé (false : accès direct, héros temporaire). */
  private persistent = false;
  private startBag: Record<string, number> | null = null;
  private ended = false;
  /** Partie enregistrée (statistiques), abandonnée, meilleur score. */
  private recorded = false; private abandoned = false; private best = 0;
  private rec: C.Recorder | null = null;
  /** Accès direct : classe du héros seul, ou 'team' pour l'équipe de démonstration. */
  private solo = 'team';
  /** Coopération : équipe répartie entre deux joueurs, graine commune, sacs de chacun. */
  private coop: CoopStart['coop'] | null = null;
  /** Propriétaire de chaque consommable du sac (pour rendre à chacun ce qui reste). */
  private bagOwn: Record<string, number[]> = {};
  private seq = 0;
  /** Pour les rapports de bug : graine, état de départ et actions jouées (de quoi rejouer la partie). */
  private seed = 0;
  private startSnap: unknown = null;
  private actLog: unknown[] = [];
  /** Tutoriel en cours : étape et actions déjà faites. */
  private tuto: { i: number; f: Record<string, boolean> } | null = null;
  private tutoMark: GameObjects.Text | null = null;
  private endNote = '';

  constructor() { super('Expedition'); }

  init(data: { dungeon?: string; persistent?: boolean; bag?: Record<string, number>; solo?: string; coop?: CoopStart['coop'] }) {
    this.dungeon = data.dungeon ?? 'foret';
    this.persistent = !!data.persistent;
    this.startBag = data.bag ?? null;
    this.solo = data.solo ?? 'team';
    this.coop = data.coop ?? null;
    this.seq = 0;
    this.tuto = this.dungeon === 'tuto' ? { i: 0, f: {} } : null;
    this.fast = settings.fast;
    this.tutoMark = null;
    this.queue = []; this.playing = false; this.paused = false; this.disp.clear(); this.battle = null; this.infoWins = [];
    this.selected = null; this.hover = null; this.sub = null; this.view.rot = 0; this.view.z = 1;
  }

  create() {
    this.gGround = this.add.graphics();
    this.gFx = this.add.graphics().setDepth(1);
    this.gEnts = this.add.graphics().setDepth(2);
    this.gBars = this.add.graphics().setDepth(2900);
    this.tilesL = new TileLayer(this);
    const hud = document.getElementById('hud')!;
    hud.innerHTML = `<div class="chips" id="xTop"></div><div id="xTl" class="tl"></div><div id="xKeys">Clic droit / appui long : fiche · Glisser : déplacer · Molette / + − : zoom · R / T : rotation · P : IA du héros qui joue · V : vitesse · Échap : pause</div><div id="xTip"></div><div id="xBot"><div id="xLine"></div><div id="xBar"></div></div>`;
    hud.classList.add('combat');
    this.wireQueue();
    const cellAt = (wx: number, wy: number) => toCell(this.view, wx, wy);
    attachGestures(this, {
      hover: (wx, wy) => { this.hover = cellAt(wx, wy); this.refreshTip(); },
      tap: (wx, wy, touch) => this.tapAt(wx, wy, touch),
      info: (wx, wy, cx, cy) => { const c = cellAt(wx, wy); if (this.selected) this.selectSpell(null); else if (c) this.openInfo(c.x, c.y, cx, cy); },
      zoom: st => { this.userZoom = true; this.zoom(st * 0.1); },
      panned: () => { this.camGoal = null; this.camFollow = null; this.userPanned = true; }     // le joueur regarde ailleurs : la caméra le laisse faire
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev.key));
    this.events.once('shutdown', () => { setMenuButton(null); setReportContext(null); if (this.coop?.online) net.reset(); hud.innerHTML = ''; hud.classList.remove('combat'); for (const w of this.infoWins) w.el.remove(); this.infoWins = []; });
    this.setFast(this.fast, true);
    setMenuButton('⏸', 'Pause et réglages', () => this.pause());
    setReportContext(() => this.reportContext(), () => { if (this.exp.phase === 'battle') hideScreen(); else this.renderPhase(); });
    if (import.meta.env.DEV) Object.assign(window, { scene: this, __EV: (id: string) => EVENTS.find(e => e.id === id) });
    this.newExpedition();
  }

  // ------------------------------------------------------------ expédition

  /** Expédition sauvegardée : l'équipe de la Caserne. Accès direct : une équipe temporaire. */
  private makeParty() {
    if (this.coop) {
      return this.coop.team.map(([k, o]) => {
        const h = C.makeEntity(this.factory, k, 0, 0, 'hero');
        h.owner = o; h.controller = 'human';
        if (this.dungeon === 'gardien') C.soulEcho(h);
        return h;
      });
    }
    if (this.tuto) {
      const h = C.makeEntity(this.factory, 'lame', 0, 0, 'hero');
      const p = profile(); h.name = p.started ? C.heroBuild(p).name : 'Vous';
      return [h];
    }
    if (this.persistent) {
      const team = C.teamOf(profile(), this.factory);
      this.applyAuto(team);
      return team;
    }
    if (this.solo !== 'team') {
      const h = C.makeEntity(this.factory, this.solo, 0, 0, 'hero');
      h.trait = 'tenace';
      if (this.dungeon === 'gardien') C.soulEcho(h);
      this.applyAuto([h]);
      return [h];
    }
    const mk = (kind: string, name: string, ai: boolean, stance?: string, trait?: string) => {
      const h = C.makeEntity(this.factory, kind, 0, 0, 'hero');
      h.name = name; h.trait = trait ?? null;
      if (ai && stance) { h.controller = 'ai'; h.stance = stance; h.ai = STANCES[stance].ai; }
      return h;
    };
    const hero = mk('lame', 'Kael', false, undefined, 'tenace');
    const demo = [hero, mk('tank', 'Brann', true, 'protecteur', 'rempart'), mk('prie', 'Frère Ilya', true, 'soutien', 'priere')];
    this.applyAuto(demo);
    return demo;
  }

  /** Animations accélérées ×2,5 (touche V), retenu d'une partie à l'autre. */
  private fast = settings.fast;
  private setFast(on: boolean, quiet = false) {
    this.fast = on;
    this.time.timeScale = this.tweens.timeScale = on ? 2.5 : 1;
    settings.fast = on;
    if (!quiet) this.float(512, 90, on ? '⏩ Vitesse ×2,5' : '▶ Vitesse normale', '#ffe9a8', 20);
  }

  /** Applique le réglage d'IA d'un héros (non / combat / combat + améliorations). */
  private setIa(h: Entity, mode: 'non' | 'combat' | 'tout') {
    h.ia = mode;
    if (mode === 'non') h.controller = 'human';
    else { const st = h.stance || DEFAULT_STANCE[h.kind] || 'agressif'; h.controller = 'ai'; h.stance = st; h.ai = STANCES[st].ai; }
  }
  /** Prépare l'équipe (solo) : chaque héros garde son réglage d'IA ; tous sont « surveillés » : le combat s'arrête
   *  avant chacun de leurs tours, pour qu'un changement de réglage prenne effet aussitôt. */
  private applyAuto(team: Entity[]) {
    team.forEach((h, i) => { h.watch = true; this.setIa(h, h.ia ?? (h.controller === 'ai' ? 'tout' : i === 0 ? 'non' : 'tout')); });
  }
  static readonly IA_TIP = { non: 'Vous jouez ce héros', combat: 'L\'IA joue ses tours ; vous choisissez ses améliorations', tout: 'L\'IA joue ses tours et choisit ses améliorations (selon sa posture)' } as const;
  /** Le bouton 🤖 est proposé pendant les combats (hors coop). */
  private iaBtn() {
    if (this.exp.phase !== 'battle' || this.coop || !this.battle) return '';
    return `<button class="cb ai" data-ai title="Régler l'IA de chaque héros (le combat se met en pause) · touche P">🤖 IA</button>`;
  }

  /** Bouton 🤖 : met le combat en pause et affiche tous les héros, chacun avec ses trois réglages. */
  private toggleAuto() {
    if (this.coop) { this.notice('En coop, chacun joue ses héros.'); return; }
    if (!this.iaBtn()) return;
    this.paused = true;
    this.renderIa();
  }
  private renderIa() {
    const T = { non: '🎮 Non', combat: '🤖 Combat', tout: '🤖 Combat + niv.' }, order = ['non', 'combat', 'tout'] as const;
    const rows = this.exp.party.map((h, i) => {
      const m = h.ia ?? 'non', cur = this.battle?.cur === h ? ' · <i>son tour</i>' : '';
      return `<div class="item" style="flex-wrap:wrap"><span>${h.emoji}</span><span class="grow"><b>${esc(h.name)}</b>${h.alive ? '' : ' 💀'}${cur}<small>${ExpeditionScene.IA_TIP[m]}</small></span>
        <div class="tabs" style="flex-basis:100%;margin:4px 0 0;flex-wrap:nowrap">${order.map(o => `<button class="${o === m ? 'on' : ''}" data-act="ia:${i}:${o}">${T[o]}</button>`).join('')}</div></div>`;
    }).join('');
    showScreen(`<h1>🤖 IA des héros</h1><p class="sub">Le combat est en pause. Choisissez qui joue chaque héros ; le réglage est retenu pour la suite.</p><div class="list">${rows}</div>
      <div class="row"><button class="btn alt" data-act="team">👥 Équipe</button></div>
      <div class="row"><button class="btn" data-default data-back data-act="resume">▶ Reprendre</button></div>`, act => {
      const [a, i, mode] = act.split(':');
      if (a === 'ia') {
        const h = this.exp.party[+i]; if (!h) return;
        const m = mode as 'non' | 'combat' | 'tout';
        this.setIa(h, m);
        if (this.persistent && h.rid) { const p = profile(); C.setIa(p, h.rid, m); saveProfile(p); }
        if (m !== 'non' && this.battle?.cur === h) this.selectSpell(null);
        this.actLog.push({ t: 'ia-heros', on: m, w: this.exp.wave, tour: h.name });
        this.renderIa(); return;
      }
      this.resumeCombat();
    });
  }
  /** Fin d'une pause : on relâche les animations, puis le moteur (via afterAnimations). */
  private resumeCombat() {
    this.paused = false;
    hideScreen(); this.refreshBar();
    this.play();
  }

  /**
   * Relance le moteur s'il attendait un héros qui vient de passer à l'IA
   * (le moteur ne joue lui-même que les tours de l'IA).
   */
  private kick() {
    const b = this.battle;
    if (this.paused || this.online || !b || this.exp.phase !== 'battle' || b.result !== 'play' || b.waitingHuman()) return;
    b.advance(); this.exp.afterBattleStep(); this.play();
  }

  private newExpedition() {
    hideScreen(); this.sub = null; this.ended = false; this.endNote = ''; this.recorded = false; this.abandoned = false; this.best = 0;
    this.factory = C.newFactory();
    this.seed = this.coop ? this.coop.seed : (Math.random() * 4294967296) >>> 0;
    this.rng = new C.Rng(this.seed);
    this.actLog = [];
    const p = profile();
    let bag = this.tuto ? { potion: 1 } : this.startBag ?? { potion: 1, bomb: 1 };
    this.bagOwn = {};
    if (this.coop) {
      bag = {};
      for (const pid of Object.keys(this.coop.bags).sort()) for (const [k, n] of Object.entries(this.coop.bags[+pid] || {})) {
        bag[k as 'potion'] = (bag[k as 'potion'] || 0) + n; (this.bagOwn[k] ??= []).push(...Array(n).fill(+pid));
      }
    }
    this.exp = new C.Expedition({
      rng: this.rng, factory: this.factory, dungeon: this.dungeon, party: this.makeParty(),
      bag,
      ...(this.persistent ? { inv: { ...p.inv }, armory: structuredClone(p.armory) } : {}),
      emit: ev => { this.rec?.on(ev, this.exp.wave); this.trackBag(ev); this.queue.push(ev); }, onRoom: b => this.setupRoom(b),
      scaleToParty: this.persistent,
      knownTraits: p.started ? Object.keys(C.codexOf(p).traits) : []
    });
    const mine = this.exp.party.find(h => h.owner === this.localPid) ?? this.exp.party[0];
    this.rec = this.tuto ? null : new C.Recorder(mine, this.dungeon, this.coop ? (this.coop.online ? 'coop en ligne' : 'coop locale') : this.persistent ? 'aventure' : this.solo === 'team' ? 'équipe' : 'solo');
    if (this.coop?.online) this.wireNet();
    this.startSnap = structuredClone({
      dungeon: this.dungeon, mode: this.tuto ? 'tuto' : this.coop ? (this.coop.online ? 'coop en ligne' : 'coop locale') : this.persistent ? 'aventure' : `accès direct (${this.solo})`,
      ia: this.exp.party.map(h => `${h.name}:${h.ia ?? h.controller}`).join(' '), bag: this.exp.bag, team: this.coop?.team,
      party: this.exp.party.map(h => ({ kind: h.kind, name: h.name, lvl: h.lvl, xp: h.xp, pend: h.pend, picks: h.picks, trait: h.trait, controller: h.controller, stance: h.stance, ai: h.ai, owner: h.owner, equip: Object.values(h.equip).filter(Boolean) })),
      armory: this.exp.armory, scale: this.persistent,
      inv: this.exp.inv
    });
    crumb(`expédition : ${this.dungeon} (graine ${this.seed})`);
    this.exp.start();
    if (this.tuto) { this.tuto = { i: 0, f: {} }; this.tutoRender(); }
    this.play();
  }

  /** Nouvelle salle : affichage des combattants à leur position de départ. */
  private setupRoom(b: Battle) {
    for (const d of this.disp.values()) { d.emoji.destroy(); d.intent.destroy(); d.st.destroy(); d.spr?.destroy(); d.img?.destroy(); }
    this.disp.clear();
    this.battle = b;
    this.view.n = b.board.cols;
    this.cameras.main.setScroll(0, 0);
    this.layout();
    { const th = DUNGEONS[this.exp.dungeon].theme; setAmbiance(kindOf(th), th); }
    this.selectSpell(null);
    for (const e of b.ents) this.addDisp(e);
    this.drawGround();
  }

  private addDisp(e: Entity) {
    const style = { fontFamily: 'system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif', fontSize: `${Math.round(26 * e.size)}px` };
    const d: Disp = {
      x: e.x, y: e.y, hp: e.hp, alive: e.alive, alpha: 1,
      emoji: this.add.text(0, 0, e.emoji, style).setOrigin(0.5, 1),
      intent: this.add.text(0, 0, '', { fontFamily: style.fontFamily, fontSize: '17px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#8a1c1ce6', stroke: '#000000', strokeThickness: 3, padding: { x: 5, y: 2 } }).setOrigin(0.5, 1),
      st: this.add.text(0, 0, '', { fontFamily: style.fontFamily, fontSize: '13px' }).setOrigin(0.5, 1)
    };
    const sk = spriteFor(this, e.kind, e.skin, e.look);
    if (sk && this.textures.exists(`u_${sk}`)) {
      d.sk = sk; d.spr = this.add.sprite(0, 0, `u_${sk}`, 0).setOrigin(0.5, 1);
      if (sk.startsWith('ts_')) { const id = TS[sk.slice(3)]?.anims.idle; d.spr.play({ key: `a_${sk}_idle`, startFrame: id ? e.id % (id[1] - id[0] + 1) : 0 }); }
      else if (UNITS[sk].mode === 'idle') d.spr.play({ key: `a_${sk}`, startFrame: e.id % UNITS[sk].n });
      d.emoji.setVisible(false);
    } else if (KINDS[e.kind]?.construct && this.textures.exists('ar_p_caisse')) { d.img = this.add.image(0, 0, 'ar_p_caisse').setOrigin(0.5, 1); d.emoji.setVisible(false); }
    this.disp.set(e.id, d);
    return d;
  }

  // ------------------------------------------------------------ rejeu des événements

  private play() {
    if (this.playing || this.paused) return;   // en pause, le combat s'arrête net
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
    this.refreshInfos();
    this.tutoCheck();
    this.kick();
    if (this.humanTurn() && this.battle?.cur) { this.pendingTap = null; this.focusOn(this.battle.cur.x, this.battle.cur.y); }
    if (this.paused) return;               // la pause reste ouverte ; « Reprendre » affichera la suite
    if (this.exp.phase === 'battle') { hideScreen(); return; }
    this.renderPhase();
  }
  /** Animations encore en cours : l'écran ne doit pas montrer la suite avant qu'elles finissent. */
  private get animating() { return this.playing || this.queue.length > 0; }
  private paused = false;

  private apply(ev: BattleEvent): number {
    const D = (e: Entity) => this.disp.get(e.id) ?? this.addDisp(e);
    switch (ev.type) {
      case 'turn': if (this.tuto?.f.endturn && ev.e.team === 'hero') this.tuto.f.turn2 = true; this.refreshHud(ev.e); this.refreshBar(); return ev.e.controller === 'human' ? 0 : 120;
      case 'move': {
        // un seul mouvement continu sur tout le chemin (plus d'arrêt à chaque case),
        // avec la bonne orientation à chaque segment et un léger rebond des pas
        const d = D(ev.e), pts: [number, number][] = [[d.x, d.y], ...ev.path.map(p => [p[0], p[1]] as [number, number])];
        if (!this.userPanned) this.camFollow = d;
        const per = ev.how === 'leap' ? 320 : ev.how === 'walk' ? 190 : 150, segs = pts.length - 1, total = per * segs;
        if (segs <= 0) return 0;
        let seg = -1;
        this.tweens.addCounter({
          from: 0, to: segs, duration: total, ease: segs > 1 ? 'Linear' : 'Sine.easeInOut',
          onUpdate: tw => {
            const v = tw.getValue() ?? 0, i = Math.min(segs - 1, Math.floor(v)), f = v - i, a = pts[i], b = pts[i + 1];
            d.x = a[0] + (b[0] - a[0]) * f; d.y = a[1] + (b[1] - a[1]) * f; d.step = v; d.walkT = this.time.now + 90;
            if (i !== seg) {
              seg = i; const p = toScreen(this.view, a[0], a[1]), q = toScreen(this.view, b[0], b[1]);
              if (Math.abs(q.sx - p.sx) > 0.5) d.left = q.sx < p.sx;
              d.back = q.sy < p.sy - 0.5;
            }
          },
          onComplete: () => { const e = pts[segs]; d.x = e[0]; d.y = e[1]; d.step = undefined; }
        });
        return total + 30;
      }
      case 'cast': {
        if (this.tuto && ev.c.team === 'hero') this.tuto.f[ev.sid] = true;
        const d = this.disp.get(ev.c.id);
        if (d && (ev.tx !== Math.round(d.x) || ev.ty !== Math.round(d.y))) {
          const dx = ev.tx - d.x, dy = ev.ty - d.y, l = Math.hypot(dx, dy) || 1;
          d.pose = 'attack'; d.poseT = this.time.now + 330;
          d.lunge = { x: dx / l * 0.22, y: dy / l * 0.22, t0: this.time.now, dur: 260 };
          const p = toScreen(this.view, d.x, d.y), q = toScreen(this.view, ev.tx, ev.ty);
          if (Math.abs(q.sx - p.sx) > 0.5) d.left = q.sx < p.sx;
          d.walkT = 0;
        }
        return this.castFx(ev.c, ev.sid, ev.tx, ev.ty);
      }
      case 'hit': { const d = D(ev.tgt); d.hp = Math.max(0, d.hp - ev.dmg); d.pose = 'hurt'; d.poseT = this.time.now + 260; { const q = toScreen(this.view, d.x, d.y); this.burst(q.sx, q.sy - 16 * this.view.z, ev.crit ? 14 : 7, ev.crit ? [0xffe040, 0xffffff] : [0xff6a5a, 0xffd0c0], 120); } this.floatOn(ev.tgt, `-${ev.dmg}`, ev.crit ? '#ffe040' : '#ff6a5a', ev.crit ? 26 : 20); this.cameras.main.shake(ev.crit ? 160 : 80, ev.crit ? 0.006 : 0.003); return 200; }
      case 'heal': { if (ev.amount <= 0) return 0; const d = D(ev.e); d.hp = Math.min(ev.e.maxHp, d.hp + ev.amount); this.floatOn(ev.e, `+${ev.amount}`, '#6bff7a', 17); return 140; }
      case 'shield': this.floatOn(ev.tgt, ev.absorbed ? `🛡️ -${ev.absorbed}` : '🔥 Carapace brisée !', ev.absorbed ? '#8fd8ff' : '#ffb347', ev.absorbed ? 15 : 17); return ev.absorbed ? 120 : 260;
      case 'guard': this.floatOn(ev.tgt, `🤝 ${ev.amount}`, '#8fd8ff', 14); return 80;
      case 'energy': this.floatOn(ev.e, `+${ev.amount} ⚡`, '#ffe27a', 15); return 80;
      case 'tenace': { D(ev.e).hp = 1; this.floatOn(ev.e, '👻 Âme accrochée !', '#d9c8ff', 16); return 300; }
      case 'riposte': this.floatOn(ev.src, 'RIPOSTE !', '#ffd85a', 16); return 150;
      case 'status': this.floatOn(ev.e, STATUS_TXT[ev.what] ?? '', '#ffcf70', 14); return STATUS_TXT[ev.what] ? 90 : 0;
      case 'poison': this.floatOn(ev.e, '☠️ Poison', '#9be36a', 14); return 120;
      case 'explode': { const { sx, sy } = toScreen(this.view, ev.e.x, ev.e.y); this.flash(sx, sy, 0x9be36a, 2); this.burst(sx, sy - 14, 24, [0x9be36a, 0x5f8f3a, 0xd6ff9a], 160); this.cameras.main.shake(200, 0.01); return 200; }
      case 'kill': { const d = D(ev.e), { sx, sy } = toScreen(this.view, d.x, d.y); d.alive = false; this.tweens.add({ targets: d, alpha: 0, duration: 260 }); this.burst(sx, sy - 14, 14, ev.e.team === 'hero' ? [0x8fd8ff, 0xffffff] : [0xff6a5a, 0x5a2a2a, 0xffd0c0], 130); return 280; }
      case 'summon': case 'regrow': {
        const e = ev.e, d = D(e); d.x = e.x; d.y = e.y; d.alive = true; d.alpha = 1; d.hp = ev.type === 'regrow' ? Math.round(e.maxHp * 0.6) : e.maxHp;
        this.floatOn(e, ev.type === 'regrow' ? (e.kind === 'hydra' ? '🐍 Repousse !' : '💀 Se relève !') : e.emoji, '#9be36a', 15); return 220;
      }
      case 'revive': { const e = ev.e, d = D(e); d.alive = true; d.alpha = 1; d.hp = e.hp; this.floatOn(e, '❤️‍🩹 Réanimé !', '#6bff7a', 18); return 400; }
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

  /** Éclats qui s'envolent et retombent. */
  private burst(x: number, y: number, n: number, colors: number[], speed = 150) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7), life = 350 + Math.random() * 400;
      const c = this.add.circle(x, y, 1.5 + Math.random() * 2.5, colors[i % colors.length], 1).setDepth(3500);
      this.tweens.add({ targets: c, x: x + Math.cos(a) * v * life / 1000, y: y + Math.sin(a) * v * life / 1000 + 60 * (life / 1000) ** 2 * 3, alpha: 0, duration: life, ease: 'Quad.easeOut', onComplete: () => c.destroy() });
    }
  }

  /** Animation d'un sort : projectile ou entaille, puis impact. Renvoie sa durée (ms). */
  private castFx(c: Entity, sid: string, tx: number, ty: number): number {
    const sp = SPELLS[sid], dc = this.disp.get(c.id), z = this.view.z;
    const from = toScreen(this.view, dc?.x ?? c.x, dc?.y ?? c.y), to = toScreen(this.view, tx, ty);
    const fx = from.sx, fy = from.sy - 18 * z, ex = to.sx, ey = to.sy - 16 * z;
    this.float(fx, fy - 30 * z, `${sp.icon ?? '✦'} ${sp.name}`, '#ffffff', 14);
    const impact = () => {
      if (sp.fx === 'fire') { this.burst(ex, ey, 22, [0xffdd55, 0xff8a1f, 0xff4d1f, 0xfff2b0], 200); this.flash(to.sx, to.sy, 0xffb347, 1.1); this.cameras.main.shake(120, 0.005); }
      else if (sp.fx === 'venom') this.burst(ex, ey, 14, [0x9be36a, 0x5f8f3a, 0xd6ff9a], 130);
      else if (sp.heal || sp.shield) { this.burst(ex, ey, 12, sp.heal ? [0x9bffb0, 0xffffff] : [0x8fd8ff, 0xffffff], 90); this.flash(to.sx, to.sy, sp.heal ? 0x9bffb0 : 0x8fd8ff); }
      else this.flash(to.sx, to.sy, 0xffe9a8, sp.area ? 1 + sp.area.r * 0.6 : 0.8);
    };
    const pf = SPELL_FX[sid], ps = pf && PROJ_SHEETS[pf.p];
    if (pf && ps && this.textures.exists(`p_${pf.p}`)) {
      // projectile dessiné : rotation vers la cible (harpon), toupie (os), cloche (bombe, os), explosion à l'arrivée
      const d = Math.hypot(ex - fx, ey - fy), dur = Math.max(220, Math.min(620, d / (pf.arc ? 0.8 : 1.1)));
      const ang = Math.atan2(ey - fy, ex - fx), k = ps.scale * z;
      const p = this.add.sprite(fx, fy, `p_${pf.p}`, 0).setScale(k).setDepth(3600);
      if (ps.n > 1) p.play(`a_p_${pf.p}`);
      if (pf.rot != null) p.setRotation(ang - (pf.rot * Math.PI) / 180);
      const h = pf.arc ? Math.min(90, d * 0.35) : 0;
      this.tweens.addCounter({ from: 0, to: 1, duration: dur, ease: pf.arc ? 'Linear' : 'Sine.easeIn',
        onUpdate: tw => {
          const t = tw.getValue() ?? 0, nx = fx + (ex - fx) * t, ny = fy + (ey - fy) * t - h * 4 * t * (1 - t);
          // une flèche en cloche suit sa trajectoire (pointe vers l'avant)
          if (pf.rot != null && pf.arc && (nx !== p.x || ny !== p.y)) p.setRotation(Math.atan2(ny - p.y, nx - p.x) - (pf.rot * Math.PI) / 180);
          p.setPosition(nx, ny);
        },
        onComplete: () => {
          p.destroy(); impact();
          if (sid === 'arrow') { this.burst(ex, ey, 16, [0xffdd55, 0xff8a1f, 0x5a4a3a], 150); this.cameras.main.shake(90, 0.004); }
          if (pf.boom && this.textures.exists(`p_${pf.boom}`)) {
            const bs = PROJ_SHEETS[pf.boom], bm = this.add.sprite(ex, ey, `p_${pf.boom}`, 0).setScale(bs.scale * z).setDepth(3601);
            bm.play(`a_p_${pf.boom}`); bm.once('animationcomplete', () => bm.destroy());
          }
        } });
      return dur + 200;
    }
    if (sp.fx === 'fire' || sp.fx === 'arrow' || sp.fx === 'venom') {
      const d = Math.hypot(ex - fx, ey - fy), dur = Math.max(160, Math.min(520, d / (sp.fx === 'fire' ? 0.75 : 1.1)));
      const col = sp.fx === 'fire' ? 0xff8a1f : sp.fx === 'venom' ? 0x9be36a : 0xe8d8b0;
      const p = this.add.circle(fx, fy, sp.fx === 'fire' ? 7 : 4, col, 1).setDepth(3600);
      if (sp.fx === 'fire') p.setStrokeStyle(3, 0xffdd55, 0.7);
      this.tweens.add({ targets: p, x: ex, y: ey, duration: dur, ease: 'Sine.easeIn', onComplete: () => { p.destroy(); impact(); } });
      return dur + 180;
    }
    if (sp.fx === 'slash') {
      const g = this.add.graphics().setDepth(3600), ang = Math.atan2(ey - fy, ex - fx);
      g.lineStyle(4, c.team === 'hero' ? 0xe8f6ff : 0xffd0c0, 1);
      g.beginPath(); g.arc(ex, ey, 18 * z, ang - 1.1, ang + 1.1); g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 280, onComplete: () => g.destroy() });
      if (dc) this.tweens.add({ targets: dc, x: dc.x + (tx - dc.x) * 0.25, y: dc.y + (ty - dc.y) * 0.25, duration: 90, yoyo: true });
      impact();
      return 260;
    }
    impact();
    return 240;
  }

  // ------------------------------------------------------------ combat : actions du joueur

  private get online() { return !!this.coop?.online; }
  private get localPid() { return this.online ? net.localPid : 0; }
  /** Ce héros est-il joué depuis cet ordinateur ? (en ligne : seulement les siens) */
  private mine(e: Entity) { return !this.online || e.owner === net.localPid; }
  private humanTurn() { const b = this.battle; return this.exp.phase === 'battle' && !!b?.waitingHuman() && this.mine(b.cur!) && !this.playing && this.queue.length === 0; }

  private act(x: number, y: number) {
    if (!this.humanTurn() || screenOpen()) return;
    this.pendingTap = null;
    if (this.selected) { const sid = this.selected; this.selectSpell(null); this.dispatch({ t: 'cast', sid, x, y }); }
    else this.dispatch({ t: 'move', x, y });
  }

  /**
   * Clic ou toucher sur le plateau. Le point est « aimanté » vers la case valable la plus proche
   * (cible du sort choisi, ou case atteignable). À la souris, on agit tout de suite ;
   * au doigt, le premier toucher vise (chemin ou zone affichés), le second confirme.
   */
  private tapAt(wx: number, wy: number, touch: boolean) {
    if (!this.humanTurn() || screenOpen()) {
      // trace pour les rapports de bug : pourquoi un toucher n'a rien fait
      if (this.exp.phase === 'battle') crumb(`toucher ignoré (${screenOpen() ? 'écran ouvert' : this.animating ? 'animations' : 'pas votre tour'})`);
      return;
    }
    // second toucher : il confirme la case en attente s'il tombe à peu près dessus (les doigts sont moins précis que les cases)
    const pt = this.pendingTap;
    if (touch && pt) {
      const q = toScreen(this.view, pt.x, pt.y);
      if (Math.hypot((q.sx - wx) / (TW / 2), (q.sy - wy) / (TH / 2)) / this.view.z <= 1.15) { this.act(pt.x, pt.y); return; }
    }
    const c = this.snap(wx, wy);
    if (!c) { this.pendingTap = null; crumb('toucher hors des cases possibles'); this.refreshBar(); return; }
    if (!touch) { this.act(c.x, c.y); return; }
    this.pendingTap = c; this.hover = c;
    if (this.selected) { const i = this.aims.findIndex(a => a.x === c.x && a.y === c.y); if (i >= 0) this.aimIdx = i; }
    this.refreshTip(); this.refreshBar();
  }

  /** Case valable la plus proche du point touché (à moins d'une case et demie), ou null. */
  private snap(wx: number, wy: number): { x: number; y: number } | null {
    const b = this.battle, h = b?.cur; if (!b || !h) return null;
    const cands: { x: number; y: number }[] = [];
    if (this.selected) cands.push(...this.validCells(this.selected));
    else { const r = C.reachOf(b.board, h), n = b.board.cols; for (const k of r.dist.keys()) cands.push({ x: k % n, y: (k / n) | 0 }); }
    const z = this.view.z, dist = (sx: number, sy: number) => Math.hypot((sx - wx) / (TW / 2), (sy - wy) / (TH / 2)) / z;
    let best: { x: number; y: number } | null = null, bd = Infinity;
    for (const c of cands) {
      const q = toScreen(this.view, c.x, c.y), e = C.entAt(b.board, c.x, c.y);
      // un combattant se touche aussi sur son corps, dessiné au-dessus de sa case, et attire un peu plus
      const d = e ? Math.min(dist(q.sx, q.sy), dist(q.sx, q.sy - 20 * e.size * z)) - 0.35 : dist(q.sx, q.sy);
      if (d < bd) { bd = d; best = c; }
    }
    return bd <= 1.5 ? best : null;
  }

  /** Toutes les cases où le sort peut être lancé. */
  private validCells(sid: string) {
    const b = this.battle!, h = b.cur!, sp = SPELLS[sid], n = b.board.cols, out: { x: number; y: number }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (C.canCast(b.board, h, sid, sp, x, y, h.x, h.y, b.bag)) out.push({ x, y });
    return out;
  }

  /**
   * Visée automatique : classe les cibles valables du sort.
   * Dégâts : le plus d'ennemis touchés, puis le plus proche, puis le plus affaibli.
   * Soin ou bouclier : l'allié qui en a le plus besoin. Sur soi : sa propre case.
   */
  private computeAims(sid: string) {
    const b = this.battle!, h = b.cur!, sp = SPELLS[sid];
    const cells = this.validCells(sid);
    const support = !!(sp.heal || sp.shield) || sp.target === 'ally';
    const score = (c: { x: number; y: number }) => {
      const area = sp.area ? C.areaCells(b.board, sp, c.x, c.y, h.x, h.y) : [[c.x, c.y]];
      let s = 0;
      for (const [x, y] of area) {
        const e = C.entAt(b.board, x, y); if (!e || !e.alive) continue;
        const foe = e.team !== h.team;
        if (support) s += foe ? 0 : 10 + (1 - e.hp / e.maxHp) * 100 - e.shield * 0.5;
        else s += foe ? 100 + (1 - e.hp / e.maxHp) * 20 + (e.boss ? 5 : 0) : (sp.area ? -60 : 0);
      }
      if (sp.target === 'self' || (sp.minR === 0 && sp.maxR === 0)) s += 1;
      return s - C.manh(h.x, h.y, c.x, c.y) * 0.8;
    };
    const ranked = cells.map(c => ({ c, s: score(c) })).filter(o => o.s > 0 || sp.target === 'self' || (sp.minR === 0 && sp.maxR === 0)).sort((a, z) => z.s - a.s);
    this.aims = ranked.map(o => o.c);
    this.aimIdx = 0;
  }
  private get aim() { return this.selected && this.aims.length ? this.aims[this.aimIdx % this.aims.length] : null; }
  private castAim() { const a = this.aim; if (a) this.act(a.x, a.y); }
  private nextAim() { if (this.aims.length > 1) { this.aimIdx = (this.aimIdx + 1) % this.aims.length; this.pendingTap = null; this.refreshBar(); this.focusOn(this.aim!.x, this.aim!.y); } }

  private endTurn() {
    if (!this.humanTurn()) return;
    this.selectSpell(null);
    this.dispatch({ t: 'end' });
  }

  private selectSpell(sid: string | null) {
    this.selected = sid && this.selected !== sid ? sid : null;
    this.preview = this.selected ? SPELLS[this.selected].cost : 0;
    this.pendingTap = null;
    if (this.selected && this.battle?.cur) { this.computeAims(this.selected); const a = this.aim; if (a) this.focusOn(a.x, a.y); } else this.aims = [];
    this.refreshBar();
  }

  private zoom(d: number) { this.view.z = Math.max(0.45, Math.min(2, +(this.view.z + d).toFixed(2))); this.drawGround(); }

  // ------------------------------------------------------------ cadrage

  /** Zone libre pour le plateau, entre le haut de l'interface et la barre du bas. */
  private playArea() {
    const W = this.scale.width, H = this.scale.height;
    const top = this.portrait ? 104 : window.innerWidth < 700 ? 92 : 100;
    // on garde la plus grande hauteur de barre vue : le plateau ne change pas de taille à chaque tour
    const bot = Math.max(this.maxBot, (document.getElementById('xBot')?.offsetHeight ?? 110) + 14);
    this.maxBot = bot;
    return { W, H, top, bot, cx: W / 2, cy: top + Math.max(80, H - top - bot) / 2 };
  }
  private get portrait() { return this.scale.height > this.scale.width * 1.15; }
  private get coarse() { return window.matchMedia?.('(pointer: coarse)').matches ?? false; }

  /** Place et dimensionne le plateau selon l'écran (zoom automatique, sauf s'il a été réglé à la main). */
  private layout() {
    const a = this.playArea(), n = this.view.n;
    this.lastBot = a.bot;
    // arène du Musée : le mur du fond (2 cases au-dessus du plateau) doit aussi tenir à l'écran
    const bd = this.battle?.board, wall = PROJ === 'top' && bd?.arena ? 1.7 : 0;
    // salle étroite (couloir) : on cadre seulement les cases utilisées
    const ub = wall && bd ? C.usedBounds(bd) : { x0: 0, x1: n - 1, y0: 0, y1: n - 1 }, side = (this.view.rot & 1) === 1;
    const bw = side ? ub.y1 - ub.y0 + 1 : ub.x1 - ub.x0 + 1, bh = side ? ub.x1 - ub.x0 + 1 : ub.y1 - ub.y0 + 1;
    const fitW = (a.W - 16) / (bw * TW), fitH = (a.H - a.top - a.bot - 30) / ((bh + wall) * TH);
    // en portrait, le plateau (deux fois plus large que haut) serait minuscule s'il tenait en largeur :
    // on le grossit et la caméra suit le personnage actif (glisser pour regarder ailleurs, « Ajuster » pour tout voir)
    // vue de dessus : le plateau carré tient en entier (12 cases ≈ la largeur d'un téléphone)
    const top = PROJ === 'top';
    const fit = top ? Math.min(fitW, fitH) : this.portrait ? Math.min(fitH, fitW * 1.9) : Math.min(fitW, fitH);
    const floor = top ? 0.3 : this.coarse ? 0.72 : 0.5;
    if (!this.userZoom) this.view.z = Math.floor(Math.max(top ? 0.3 : 0.45, Math.min(top ? 1.2 : 1.5, Math.max(fit, floor))) * 100) / 100;
    this.view.ox = a.cx; this.view.oy = a.cy + (top ? (wall * TH * this.view.z) / 2 : 10 * this.view.z);
    if (wall) {   // recentre sur les cases utilisées
      const m = toScreen({ ...this.view, ox: 0, oy: 0 }, (ub.x0 + ub.x1) / 2, (ub.y0 + ub.y1) / 2);
      this.view.ox -= m.sx; this.view.oy -= m.sy;
    }
    this.drawGround();
    // le plateau tient maintenant à l'écran : la caméra revient au centre ; sinon elle reste sur le héros actif
    if (this.boardFits()) { this.camFollow = null; this.camGoal = { x: 0, y: 0 }; }
    else if (this.battle?.cur) this.focusOn(this.battle.cur.x, this.battle.cur.y);
  }
  private onResize() { this.maxBot = 0; this.cameras.resize(this.scale.width, this.scale.height); this.layout(); this.refreshBar(); }

  /** Le plateau dépasse-t-il de l'écran ? Alors on centre la vue sur ce qui compte. */
  /** Cible de la caméra : elle y glisse en douceur (voir update), sans à-coup. */
  private camGoal: { x: number; y: number } | null = null;
  /** Combattant que la caméra suit pendant qu'il se déplace (si le plateau ne tient pas à l'écran). */
  private camFollow: Disp | null = null;
  private boardFits() {
    const a = this.playArea(), n = this.view.n, bd = this.battle?.board;
    // arène : seules les cases utilisées (et le mur du fond) doivent tenir
    if (PROJ === 'top' && bd?.arena) {
      const ub = C.usedBounds(bd), side = (this.view.rot & 1) === 1;
      const bw = side ? ub.y1 - ub.y0 + 1 : ub.x1 - ub.x0 + 1, bh = side ? ub.x1 - ub.x0 + 1 : ub.y1 - ub.y0 + 1;
      return bw * TW * this.view.z <= a.W - 16 + 1 && (bh + 1.7) * TH * this.view.z <= a.H - a.top - a.bot - 30 + 1;
    }
    return n * TW * this.view.z <= a.W - 16 && n * TH * this.view.z <= a.H - a.top - a.bot - 30;
  }
  private userPanned = false;
  private focusOn(x: number, y: number) {
    this.camFollow = null; this.userPanned = false;
    if (this.boardFits()) { this.camGoal = { x: 0, y: 0 }; return; }
    const a = this.playArea(), q = toScreen(this.view, x, y);
    this.camGoal = { x: q.sx - a.cx, y: q.sy - a.cy };
  }
  /** Glissement de la caméra vers sa cible (amorti, indépendant de la fréquence d'affichage). */
  private moveCamera(dt: number) {
    const cam = this.cameras.main;
    if (this.camFollow && !this.boardFits()) {
      const a = this.playArea(), q = toScreen(this.view, this.camFollow.x, this.camFollow.y);
      this.camGoal = { x: q.sx - a.cx, y: q.sy - a.cy };
    }
    const g = this.camGoal;
    if (!g) return;
    const k = 1 - Math.exp(-dt / 140);
    cam.scrollX += (g.x - cam.scrollX) * k; cam.scrollY += (g.y - cam.scrollY) * k;
    if (Math.abs(g.x - cam.scrollX) < 0.5 && Math.abs(g.y - cam.scrollY) < 0.5) { cam.scrollX = g.x; cam.scrollY = g.y; if (!this.camFollow) this.camGoal = null; }
  }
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
    if (k === 'Escape') { if (this.selected) this.selectSpell(null); else if (this.pendingTap) { this.pendingTap = null; this.refreshBar(); } else this.pause(); return; }
    if (k === 'e' || k === 'E' || k === ' ') { this.endTurn(); return; }
    if (k === 'Enter' && this.selected) { this.castAim(); return; }
    if (k === 'Tab' && this.selected) { this.nextAim(); return; }
    const n = parseInt(k, 10), h = this.battle?.cur;
    if (n >= 1 && h && this.humanTurn() && h.spells[n - 1]) this.selectSpell(h.spells[n - 1]);
  }

  private infoCtx(): InfoCtx {
    const me = this.exp.party.find(h => h.controller === 'human' && h.alive) ?? this.exp.party[0];
    return { battle: this.battle!, hero: me, wave: this.exp.wave, marsh: this.exp.dungeon === 'marais', multi: this.exp.party.length > 1 };
  }

  private refreshHud(cur?: Entity) {
    const x = this.exp, top = document.getElementById('xTop'), tl = document.getElementById('xTl');
    if (!top || !tl) return;
    const inv = Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `<i class="opt">${resIcon(k)} ${n}</i>`).join('');
    const bag = Object.entries(x.bag).filter(([, n]) => n > 0).map(([k, n]) => `<i class="opt">${SPELLS[k]?.icon ?? k} ${n}</i>`).join('');
    top.innerHTML = `<i>${DUNGEONS[x.dungeon].icon} ${esc(DUNGEONS[x.dungeon].name)} · salle ${x.endless ? `${x.wave} ♾️` : `${x.wave}/${x.rooms}`}</i>${this.rec ? `<i class="opt">⭐ ${this.rec.score.toLocaleString('fr-FR')}</i>` : ''}${this.online ? `<i style="${net.connected && !net.desync ? '' : 'background:#7a1a1a'}">🌐 ${net.code} · ${net.role === 'host' ? 'hôte (J1)' : 'invité (J2)'}${net.desync ? ' · ⚠️ désynchronisé' : ''}${net.peerGone ? ' · déconnecté' : ''}</i>` : this.coop ? '<i>🤝 Coop locale</i>' : ''}${inv}${bag ? `<i class="opt" style="opacity:.5">🎒</i>${bag}` : ''}`;
    const b = this.battle, who = cur ?? b?.cur;
    if (!b || (x.phase !== 'battle' && !this.playing && !this.queue.length)) { tl.innerHTML = ''; return; }
    // pendant le rejeu, on montre l'état affiché (le moteur peut avoir déjà fini le combat)
    const shown = b.order.map(e => ({ e, d: this.disp.get(e.id) })).filter(o => (o.d ? o.d.alive : o.e.alive));
    if (who && who.id !== this.pinTurn) { this.pinTurn = who.id; this.pinId = null; }   // l'épingle dure le temps d'un tour
    tl.innerHTML = shown.map(({ e, d }) => `<div class="tli ${e.team}${e === who ? ' cur' : ''}${e.id === this.pinId ? ' pin' : ''}" data-eid="${e.id}" title="${esc(e.name)} · initiative ${C.iniOf(e)}">${e.emoji}${this.coop && e.team === 'hero' ? `<span class="own o${e.owner}">J${e.owner + 1}</span>` : ''}<i><b style="width:${Math.max(0, (d?.hp ?? e.hp) / e.maxHp * 100)}%"></b></i></div>`).join('');
    const curEl = tl.querySelector<HTMLElement>('.tli.cur');
    if (curEl && tl.scrollWidth > tl.clientWidth) tl.scrollTo({ left: curEl.offsetLeft - tl.clientWidth / 2 + curEl.offsetWidth / 2, behavior: 'smooth' });
  }

  /** Combattant épinglé depuis la file d'initiative (repéré sur le plateau jusqu'à la fin du tour). */
  private pinId: number | null = null;
  private pinTurn = -1;
  /** File d'initiative : toucher = repérer le combattant (et l'épingler pour ce tour), appui long ou clic droit = sa fiche. */
  private wireQueue() {
    const tl = document.getElementById('xTl'); if (!tl) return;
    let timer = 0, long = false;
    const entOf = (t: EventTarget | null) => { const el = (t as HTMLElement)?.closest?.<HTMLElement>('.tli'); const id = el ? +el.dataset.eid! : NaN; return { el, e: this.battle?.ents.find(o => o.id === id) }; };
    const info = (el: HTMLElement, e: Entity) => { const r = el.getBoundingClientRect(); this.openInfo(e.x, e.y, r.left, r.bottom + 130); };
    tl.addEventListener('pointerdown', ev => {
      const { el, e } = entOf(ev.target); if (!el || !e) return;
      long = false; clearTimeout(timer);
      timer = window.setTimeout(() => { long = true; info(el, e); }, 480);
    });
    const cancel = () => clearTimeout(timer);
    tl.addEventListener('pointerleave', cancel); tl.addEventListener('pointercancel', cancel);
    tl.addEventListener('pointerup', ev => {
      clearTimeout(timer); if (long) return;
      const { e } = entOf(ev.target); if (!e) return;
      this.pinId = this.pinId === e.id ? null : e.id;
      if (this.pinId != null) this.focusOn(e.x, e.y);
      this.refreshHud();
    });
    tl.addEventListener('contextmenu', ev => { ev.preventDefault(); clearTimeout(timer); const { el, e } = entOf(ev.target); if (el && e) info(el, e); });
  }

  /** Barre du héros dont c'est le tour : énergie, sorts, fin du tour. */
  /** Hauteur de la barre du bas au dernier cadrage : si elle change (sorts, visée), on recadre le plateau. */
  private lastBot = -1;
  private maxBot = 0;
  private checkBarHeight() {
    requestAnimationFrame(() => {
      const bot = this.playArea().bot;
      if (Math.abs(bot - this.lastBot) > 4 && this.battle) { this.lastBot = bot; this.layout(); }
    });
  }
  private refreshBar() {
    this.checkBarHeight();
    const line = document.getElementById('xLine'), bar = document.getElementById('xBar');
    if (!line || !bar) return;
    const b = this.battle, h = b?.cur;
    if (!b || !h || !this.humanTurn()) {
      bar.innerHTML = this.iaBtn();
      const c = b?.cur;
      line.textContent = this.exp.phase !== 'battle' || b?.result !== 'play' ? ''
        : c && this.coop && c.team === 'hero' && c.controller === 'human' && !this.playing && !this.queue.length ? (this.online ? `🎮 Votre ami joue ${c.emoji} ${c.name}…` : `🎮 Joueur ${c.owner + 1}`) : 'Les autres jouent…';
      bar.querySelector('[data-ai]')?.addEventListener('click', () => this.toggleAuto());
      return;
    }
    const tot = Math.max(h.maxEn + (h.carry || 0), h.en);
    let pips = '';
    for (let i = 0; i < tot; i++) { const on = i < h.en, use = on && i >= h.en - this.preview, res = on && i >= h.maxEn; pips += `<i class="${on ? (res ? 'res' : 'on') : ''}${use ? ' use' : ''}"></i>`; }
    const spells = h.spells.map((sid, i) => {
      const sp = SPELLS[sid], cd = h.cd[sid] || 0, item = !!b.bag && sid in b.bag;
      const ok = C.apOf(h) >= sp.cost && !cd && !(sp.perTurn && RULES_LIMITS && (h.casts[sid] || 0) >= sp.perTurn) && (!item || (b.bag[sid] || 0) > 0);
      return `<button class="cb${this.selected === sid ? ' sel' : ''}" data-sid="${sid}" ${ok ? '' : 'disabled'} title="${esc((sp.desc ?? '') + (sp.boost ? ' · 🎯 Portée modifiable.' : ''))}"><small>${i + 1}</small>${sp.icon ?? '✦'}<span>${esc(sp.name)}</span><em>${sp.cost}⚡${sp.boost ? ' 🎯' : ''}${cd ? ` · ⏳${cd}` : ''}${item ? ` · ×${b.bag[sid] || 0}` : ''}</em></button>`;
    }).join('');
    const cons = CONS.map(c => c.id).filter(id => (b.bag[id] || 0) > 0).map(sid => {
      const sp = SPELLS[sid], ok = C.apOf(h) >= sp.cost;
      return `<button class="cb cons${this.selected === sid ? ' sel' : ''}" data-sid="${sid}" ${ok ? '' : 'disabled'} title="${esc(sp.desc ?? '')}">${sp.icon ?? '✦'}<span>${esc(sp.name)}</span><em>${sp.cost}⚡ · ×${b.bag[sid]}</em></button>`;
    }).join('');
    // visée : lancer sur la cible proposée, ou passer à la suivante
    const aim = this.aim, aimE = aim ? C.entAt(b.board, aim.x, aim.y) : null;
    const pt = this.pendingTap, ptE = pt && !this.selected ? C.entAt(b.board, pt.x, pt.y) : null;
    const goBtns = pt && !this.selected && !ptE
      ? `<div class="aimbox"><button class="cb fire" data-go>👣 Aller ici<span>ou touchez encore la case</span></button><button class="cb next" data-nogo title="Annuler (Échap)">✕<span>Annuler</span></button></div>` : '';
    const aimBtns = !this.selected ? goBtns : (aim
      ? `<div class="aimbox"><button class="cb fire" data-fire>🎯 Lancer<span>${aimE ? `${aimE.emoji} ${esc(aimE.name)}` : `case ${aim.x},${aim.y}`}</span></button>${this.aims.length > 1 ? `<button class="cb next" data-next title="Cible suivante (Tab)">⟳<span>${this.aimIdx % this.aims.length + 1}/${this.aims.length}</span></button>` : ''}<button class="cb next" data-cancel title="Annuler (Échap)">✕<span>Annuler</span></button></div>`
      : `<div class="aimbox"><button class="cb next" data-cancel>✕<span>Annuler</span></button></div>`);
    bar.innerHTML = `${aimBtns}<div class="pips" title="Énergie ⚡ : jaune = ce tour, bleu = réserve">${pips}<b>${h.en}</b></div>${spells}${cons}${this.iaBtn()}<button class="cb end" data-end>Fin du tour<small>E</small></button>`;
    bar.querySelectorAll<HTMLElement>('[data-sid]').forEach(el => el.addEventListener('click', () => this.selectSpell(el.dataset.sid!)));
    bar.querySelector('[data-end]')!.addEventListener('click', () => this.endTurn());
    bar.querySelector('[data-fire]')?.addEventListener('click', () => this.castAim());
    bar.querySelector('[data-next]')?.addEventListener('click', () => this.nextAim());
    bar.querySelector('[data-cancel]')?.addEventListener('click', () => this.selectSpell(null));
    bar.querySelector('[data-go]')?.addEventListener('click', () => { const p = this.pendingTap; if (p) this.act(p.x, p.y); });
    bar.querySelector('[data-nogo]')?.addEventListener('click', () => { this.pendingTap = null; this.hover = null; this.refreshTip(); this.refreshBar(); });
    bar.querySelector('[data-ai]')?.addEventListener('click', () => this.toggleAuto());
    this.tutoHl();
    const sp = this.selected ? SPELLS[this.selected] : null, th = b.threatBy[h.id];
    line.innerHTML = `${this.coop ? `<span class="own o${h.owner}">J${h.owner + 1}</span> ` : ''}${h.emoji} <b>${esc(h.name)}</b> · ❤️ ${h.hp}/${h.maxHp}${h.shield ? ` · 🛡️ ${h.shield}` : ''}${th && th.max > 0 ? ` · <span style="color:#ff8a7a">⚠️ menace ${th.min}–${th.max}</span>` : ''} — ` +
      (this.pendingTap ? '<b style="color:#ffe27a">Touchez encore la case, ou « Aller ici ».</b>'
        : sp ? `${sp.boost ? `<span style="color:#7fd0ff">🎯 Portée modifiable : ${sp.minR}–${C.spellRange(h, sp)}${C.spellRange(h, sp) > sp.maxR ? ` (+${C.spellRange(h, sp) - sp.maxR})` : ''}.</span> ` : ''}${esc(sp.desc ?? '')}${this.aim ? ' <span style="opacity:.7">— 🎯 cible proposée : « Lancer », ou touchez une autre cible.</span>' : ''}`
        : this.coarse ? 'touchez une case éclairée pour vous déplacer, ou choisissez un sort.' : 'cliquez une case éclairée pour vous déplacer, ou choisissez un sort (1–9).');
  }

  private refreshTip() {
    const tip = document.getElementById('xTip'); if (!tip) return;
    const b = this.battle, e = b && this.hover && this.exp.phase === 'battle' && !screenOpen() ? C.entAt(b.board, this.hover.x, this.hover.y) : null;
    if (e?.kind === 'bouf' && this.tuto && !this.tuto.f.hoverBouf) { this.tuto.f.hoverBouf = true; this.tutoCheck(); }
    if (!e) { tip.style.display = 'none'; }
    else { tip.style.display = 'block'; tip.innerHTML = tipHtml(e, this.infoCtx()); }
    // coût du chemin survolé
    const h = b?.cur, prev = this.preview;
    this.preview = 0;
    if (b && h && this.humanTurn()) {
      if (this.selected) this.preview = SPELLS[this.selected].cost;
      else if (this.hover) { const p = C.pathTo(b.board, C.reachOf(b.board, h), this.hover.x, this.hover.y); if (p) this.preview = h.trait === 'leger' && !h.legerUsed ? 0 : C.pathCost(b.board, h, p); }
    }
    if (prev !== this.preview) this.refreshBar();
  }

  // ------------------------------------------------------------ fiches (clic droit)

  private openInfo(x: number, y: number, px: number, py: number) {
    const b = this.battle; if (!b || screenOpen()) return;
    const e = C.entAt(b.board, x, y) ?? b.ents.find(o => !o.alive && o.regrow > 0 && o.x === x && o.y === y) ?? null;
    const same = this.infoWins.find(w => (e ? w.kind === 'ent' && w.id === e.id : w.kind === 'cell' && w.x === x && w.y === y));
    if (same) { same.el.style.zIndex = String(++this.infoZ); same.el.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], 200); return; }
    if (this.infoWins.length >= 4) { this.infoWins[0].el.remove(); this.infoWins.shift(); }
    const el = document.createElement('div');
    el.className = 'infowin';
    el.innerHTML = `<div class="ihead"><span class="ititle"></span><button class="iclose" title="Fermer">✕</button></div><div class="ibody"></div>`;
    document.body.appendChild(el);
    const w: InfoWin = e ? { el, kind: 'ent', id: e.id } : { el, kind: 'cell', x, y };
    this.infoWins.push(w);
    el.style.setProperty('--ih', String([48, 200, 280, 140][this.infoWins.length % 4]));
    const W = window.innerWidth, H = window.innerHeight, ww = Math.min(300, W - 16);
    el.style.width = `${ww}px`;
    el.style.left = `${Math.max(8, Math.min(W - ww - 8, px + 24))}px`;
    el.style.top = `${Math.max(60, Math.min(H - 360, py - 120))}px`;
    el.style.zIndex = String(++this.infoZ);
    el.addEventListener('pointerdown', () => { el.style.zIndex = String(++this.infoZ); });
    el.querySelector('.iclose')!.addEventListener('click', () => { el.remove(); this.infoWins = this.infoWins.filter(o => o !== w); });
    const head = el.querySelector<HTMLElement>('.ihead')!;
    head.addEventListener('pointerdown', ev => {
      if ((ev.target as HTMLElement).closest('.iclose')) return;
      ev.preventDefault(); head.setPointerCapture(ev.pointerId);
      const ox = ev.clientX - el.offsetLeft, oy = ev.clientY - el.offsetTop;
      const mv = (e2: PointerEvent) => { el.style.left = `${Math.max(0, Math.min(window.innerWidth - 60, e2.clientX - ox))}px`; el.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, e2.clientY - oy))}px`; };
      const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); };
      head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
    });
    el.addEventListener('click', ev => {
      const a = (ev.target as HTMLElement).closest<HTMLElement>('[data-open]'); if (!a) return;
      ev.preventDefault(); const o = b.ents.find(z => z.id === +a.dataset.open!); if (o) this.openInfo(o.x, o.y, px + 30, py + 20);
    });
    this.refreshInfo(w);
  }

  private refreshInfo(w: InfoWin) {
    const b = this.battle; if (!b) return;
    const ctx = this.infoCtx(), t = w.el.querySelector('.ititle')!, body = w.el.querySelector('.ibody')!;
    if (w.kind === 'ent') {
      const e = b.ents.find(o => o.id === w.id);
      t.textContent = e ? `${e.emoji} ${e.name}` : 'Combattant';
      body.innerHTML = e ? entityHtml(e, ctx) : '<p>Ce combattant n\'est plus là.</p>';
    } else { t.textContent = cellTitle(w.x!, w.y!, ctx); body.innerHTML = cellHtml(w.x!, w.y!, ctx); }
  }
  private refreshInfos() { for (const w of this.infoWins) this.refreshInfo(w); }
  private closeInfos() { for (const w of this.infoWins) w.el.remove(); this.infoWins = []; }

  // ------------------------------------------------------------ tutoriel

  private tutoState(): TutoState {
    const b = this.battle, h = this.exp.party[0];
    const alive: Record<string, boolean> = {};
    for (const e of b?.ents ?? []) if (e.team === 'mob') alive[e.kind] = alive[e.kind] || e.alive;
    return { hero: { x: h.x, y: h.y }, alive, f: this.tuto!.f };
  }

  private tutoRender() {
    if (!this.tuto) return;
    const hud = document.getElementById('hud'); if (!hud) return;
    let el = document.getElementById('xTuto');
    if (!el) { el = document.createElement('div'); el.id = 'xTuto'; hud.appendChild(el); }
    const st = TUTO_STEPS[this.tuto.i];
    el.innerHTML = `<div class="tt-head"><span>🎓 Étape ${this.tuto.i + 1} / ${TUTO_STEPS.length}</span><button data-q>Quitter le tutoriel ✕</button></div><div>${st.t}</div>${st.next ? '<div class="tt-btns"><button data-n>Suivant ▶</button></div>' : ''}`;
    el.querySelector('[data-q]')!.addEventListener('click', () => { hideScreen(); this.scene.start(profile().started ? 'World' : 'Title'); });
    el.querySelector('[data-n]')?.addEventListener('click', () => this.tutoAdvance());
    this.tutoHl();
  }
  private tutoHl() {
    document.querySelectorAll('.tuto-hl').forEach(x => x.classList.remove('tuto-hl'));
    const st = this.tuto ? TUTO_STEPS[this.tuto.i] : null;
    if (st?.hl) document.querySelectorAll(st.hl).forEach(x => x.classList.add('tuto-hl'));
  }
  private tutoAdvance() { if (!this.tuto) return; this.tuto.i = Math.min(TUTO_STEPS.length - 1, this.tuto.i + 1); this.tutoRender(); }
  private tutoCheck() {
    if (!this.tuto || this.exp.phase !== 'battle') return;
    // plusieurs étapes peuvent être accomplies d'un coup (fin du tour, puis tour des monstres)
    while (this.tuto.i < TUTO_STEPS.length - 1 && TUTO_STEPS[this.tuto.i].done?.(this.tutoState())) this.tutoAdvance();
  }
  private tutoEnd(won: boolean) {
    document.getElementById('xTuto')?.remove();
    if (!won) { showScreen(`<h1>💀 Raté !</h1><p class="sub">Les monstres ont eu le dessus cette fois.</p><div class="row"><button class="btn" data-default data-act="tutoAgain">🔁 Recommencer le tutoriel</button><button class="btn alt" data-act="tutoOut">↩ Sortir</button></div>`, a => this.onAct(a)); return; }
    try { localStorage.setItem('tour_tuto_done', '1'); } catch { /* stockage indisponible */ }
    showScreen(`<h1>🎓 Tutoriel terminé !</h1><p class="sub">Vous connaissez les bases. Voici ce qui vous attend :</p><div class="list">${TUTO_RECAP.map(([t, d]) => `<div class="item"><span class="grow"><b>${t}</b><small>${d}</small></span></div>`).join('')}</div><div class="row"><button class="btn" data-default data-act="tutoOut">▶ Jouer</button></div>`, a => this.onAct(a));
  }

  // ------------------------------------------------------------ pause

  /** Pause et réglages (touche Échap ou bouton ⏸), à tout moment de l'expédition. */
  private pause(again = false) {
    const x = this.exp;
    if ((screenOpen() && !again && x.phase === 'battle') || x.phase === 'won' || x.phase === 'lost') return;
    this.paused = true;
    const row = (id: string, on: boolean, n: string, d: string) => `<div class="toggle${on ? ' on' : ''}" data-act="${id}"><span><b>${n}</b><br><small style="opacity:.75">${d}</small></span><span class="sw"></span></div>`;
    showScreen(`<h1>⏸️ Pause</h1><p class="sub">${DUNGEONS[x.dungeon].icon} ${esc(DUNGEONS[x.dungeon].name)} · salle ${x.wave} sur ${x.rooms}</p>
      <div class="list">
      ${row('fast', this.fast, '⏩ Animations ×2,5', 'Touche V.')}
      ${this.coop ? '' : row('rooms', settings.autoRooms, '🚪 Choix automatiques entre les salles', 'Quand l\'IA joue toute l\'équipe.')}
      <h3>Vue</h3>
      <div class="row" style="margin:0"><button class="btn alt" data-act="zin">🔍 Zoom +</button><button class="btn alt" data-act="zout">🔍 Zoom −</button><button class="btn alt" data-act="zfit">↺ Ajuster</button><button class="btn alt" data-act="rl">⟲</button><button class="btn alt" data-act="rr">⟳</button></div>
      </div>
      <div class="row"><button class="btn" data-default data-back data-act="resume">▶ Reprendre</button><button class="btn alt" data-act="quit">${this.persistent ? '🏳️ Abandonner (progression gardée)' : '🏳️ Abandonner'}</button></div>`,
    act => {
      const again = () => this.pause(true);
      switch (act) {
        case 'resume':
          this.paused = false;
          if (x.phase === 'battle' || this.animating) this.resumeCombat();
          else this.renderPhase();
          return;
        case 'fast': this.setFast(!this.fast, true); again(); return;
        case 'rooms': settings.autoRooms = !settings.autoRooms; again(); return;
        case 'zin': this.userZoom = true; this.zoom(0.1); return;
        case 'zout': this.userZoom = true; this.zoom(-0.1); return;
        case 'zfit': this.userZoom = false; this.cameras.main.setScroll(0, 0); this.layout(); return;
        case 'rl': this.rotate(-1); return;
        case 'rr': this.rotate(1); return;
        case 'quit': this.paused = false; this.dispatch({ t: 'abandon' }); return;
        case 'team': showScreen(`<h1>👥 Équipe</h1>${teamHtml(x.party, h => h.alive ? '' : '💀')}<div class="row"><button class="btn" data-default data-back data-act="back">↩ Retour</button></div>`, () => this.pause(true)); return;
      }
    });
    this.refreshTip();
  }

  // ------------------------------------------------------------ écrans entre les combats

  /** Vie de l'équipe (feu de camp, portes) : pour savoir si un soin vaut le coup. */
  /** Carte du donjon (façon Slay the Spire) : salles passées, salle occupée, salles accessibles ; le boss en haut. */
  private mapSel = -1;
  /** Choix d'évènement en attente : on désigne d'abord un héros ou un objet. */
  private evtPick = -1;
  private mapHtml() {
    const x = this.exp, map = x.map, ROW = 62, W = 340, n = map.length, H = n * ROW + 30;
    if (!n) return '';
    const px = (r: number, k: number) => { const m = map[r].length; return m === 1 ? W / 2 : 40 + (k * (W - 80)) / (m - 1); };
    const py = (r: number) => H - 30 - r * ROW;
    const cur = x.wave - 1, here = x.pos, reach = new Set(x.doorIdx), sel = x.doorIdx[this.mapSel] ?? -1;
    let lines = '';
    for (let r = 0; r < n - 1; r++) for (let k = 0; k < map[r].length; k++) for (const j of map[r][k].next) {
      const taken = x.path[r] === k && x.path[r + 1] === j, live = r === cur && k === here && reach.has(j);
      lines += `<line x1="${px(r, k)}" y1="${py(r)}" x2="${px(r + 1, j)}" y2="${py(r + 1)}" stroke="${taken ? '#f0d68a' : live ? '#c9b48a' : '#4a5470'}" stroke-width="${taken ? 4 : 3}"${taken || live ? '' : ' stroke-dasharray="6 6"'}/>`;
    }
    const IC: Record<string, string> = { combat: '⚔️', elite: '💀', fire: '🔥', event: '❓', boss: '👑', smith: '🔨' };
    let nodes = '';
    for (let r = 0; r < n; r++) for (let k = 0; k < map[r].length; k++) {
      const t = map[r][k].type, past = r < cur || (r === cur && k !== here), isHere = r === cur && k === here, next = r === cur + 1 && reach.has(k);
      const cls = `mnode t-${t}${past && x.path[r] !== k ? ' off' : ''}${past && x.path[r] === k ? ' done' : ''}${isHere ? ' here' : ''}${next ? ' next' : ''}${next && k === sel ? ' sel' : ''}`;
      const act = next ? ` data-act="msel:${x.doorIdx.indexOf(k)}"` : '';
      nodes += `<button class="${cls}"${act} style="left:${px(r, k)}px;top:${py(r)}px">${IC[t]}${k === 0 || map[r].length === 1 ? `<span class="mn">${r + 1}</span>` : ''}</button>`;
    }
    const D = DUNGEONS[this.dungeon], INFO: Record<string, string> = {
      combat: '⚔️ <b>Combat</b> · des monstres du donjon vous attendent.',
      elite: '💀 <b>Élite</b> · un adversaire redoutable ; un objet ★★ garanti à la clé.',
      fire: '🔥 <b>Feu de camp</b> · se reposer, affûter un objet ou fouiller les environs.',
      event: '❓ <b>Évènement</b> · une rencontre… à vous de voir ce qu\'elle cache.',
      boss: `👑 <b>Boss</b> · ${esc(D.boss)}`, smith: '🔨 <b>Forgeron</b>'
    };
    const panel = this.mapSel >= 0 && x.doors[this.mapSel]
      ? `<div class="mpanel"><span>${INFO[x.doors[this.mapSel].type]}</span><button class="btn" data-default data-act="door:${this.mapSel}">Y aller ▶</button></div>`
      : `<div class="mpanel"><span class="sub">${x.doors.length === 1 ? `Un seul chemin : ${INFO[x.doors[0].type]}` : 'Touchez une salle éclairée pour la choisir.'}</span>${x.doors.length === 1 ? '<button class="btn" data-default data-act="door:0">Y aller ▶</button>' : ''}</div>`;
    return `<div class="dmap"><div class="dmap-in" style="height:${H}px;width:${W}px"><svg width="${W}" height="${H}">${lines}</svg>${nodes}</div></div>${panel}`;
  }

  private partyHp() {
    const rows = this.exp.party.map(h => {
      const p = Math.max(0, Math.min(1, h.hp / h.maxHp)), dead = !h.alive || h.hp <= 0;
      return `<div class="php"><span>${h.emoji} ${esc(h.name)}</span><span class="bar"><i style="width:${Math.round(p * 100)}%"></i></span><b>${dead ? '💀' : `${h.hp}/${h.maxHp}`}</b></div>`;
    }).join('');
    return `<div class="phps">${rows}</div>`;
  }

  private renderPhase() {
    // jamais d'écran entre deux salles pendant que le combat précédent s'anime encore :
    // afterAnimations() l'affichera à la fin
    if (this.animating && this.exp.phase !== 'won' && this.exp.phase !== 'lost') { if (!this.paused) hideScreen(); if (!this.playing) this.play(); return; }
    this.renderPhaseScreen();
    this.refreshTip();
    // Mode test : quand l'IA joue toute l'équipe, elle choisit aussi entre les salles.
    const ph = this.exp.phase;
    if (settings.autoRooms && !this.sub && (!this.online || net.role === 'host') && this.exp.party.every(h => h.controller === 'ai') && ['doors', 'fire', 'event', 'smith'].includes(ph)) {
      const wave = this.exp.wave, res = this.exp.roomResult;
      this.time.delayedCall(1300, () => {
        if (this.exp.phase !== ph || this.exp.wave !== wave || this.exp.roomResult !== res || this.sub) return;
        if (ph === 'doors') { this.onAct(`door:${Math.floor(Math.random() * this.exp.doors.length)}`); return; }
        const doors = document.querySelectorAll<HTMLElement>('#ui .door');
        const pick = doors.length ? doors[Math.floor(Math.random() * doors.length)]
          : document.querySelector<HTMLElement>('#ui [data-act^="fire:"], #ui [data-act^="evtp:"], #ui [data-act^="evt:"]:not([disabled]), #ui [data-default]');
        pick?.click();
      });
    }
  }

  private renderPhaseScreen() {
    if (this.sub === 'equip') { this.renderForge(true); return; }
    const x = this.exp, on = (act: string) => this.onAct(act);
    switch (x.phase) {
      case 'levelup': {
        const c = x.levelChoice()!;
        const cards = c.list.map((o, i) => {
          if ('spell' in o) { const sp = SPELLS[o.spell]; return `<button class="card" data-key data-act="lv:${i}"><div class="ic">${sp.icon}</div><b>${i + 1}. ${esc(sp.name)}</b><small>${sp.cost} ⚡${sp.perTurn ? ` · ${sp.perTurn}/tour` : ''}${sp.boost ? ' · 🎯 portée modifiable' : ''} — ${esc(sp.desc ?? '')}</small></button>`; }
          return `<button class="card" data-key data-act="lv:${i}"><div class="ic">${o.icon}</div><b>${i + 1}. ${esc(o.n)}</b><small>${esc(o.d)}</small></button>`;
        }).join('');
        const spell = c.list[0] && 'spell' in c.list[0];
        const theirs = this.online && c.hero.controller === 'human' && !this.mine(c.hero);
        const who = this.coop ? ` · 🎮 Joueur ${c.hero.owner + 1}` : '';
        showScreen(`<h1>⭐ ${c.hero.emoji} ${esc(c.hero.name)} · niveau ${c.lvl}${who}</h1><p class="sub">${theirs ? 'Votre ami choisit…' : spell ? 'Nouveau sort ! Choisissez celui que vous apprenez.' : 'Choisissez la statistique à améliorer.'}${c.hero.ia === 'tout' || (c.hero.controller === 'ai' && settings.autoRooms) ? ' (choix automatique selon sa posture)' : ''}</p><div class="cards">${theirs ? cards.replace(/data-act=/g, 'disabled data-act=') : cards}</div>`, on);
        const autoPick = c.hero.ia === 'tout' || (c.hero.controller === 'ai' && settings.autoRooms);
        if (autoPick && (!this.online || net.role === 'host')) this.time.delayedCall(900, () => { if (x.phase === 'levelup' && x.levelChoice()?.hero === c.hero) this.onAct(`lv:${C.autoPickIdx(c.hero, c.list)}`); });
        return;
      }
      case 'doors': {
        const loot = Object.entries(x.lastLoot).map(([k, n]) => `${resIcon(k)} +${n}`).join(' · ');
        showScreen(`<h1>🗺️ Salle ${x.wave + 1}/${x.rooms}</h1><p class="sub">${esc(DUNGEONS[this.dungeon].name)} · choisissez votre chemin.${loot ? `<br>Butin de la salle : ${loot}` : ''}</p>${this.partyHp()}${this.mapHtml()}<div class="row"><button class="btn alt" data-act="equip">🎒 Changer d'équipement</button><button class="btn alt" data-act="teamv">👥 Équipe</button></div>`, on);
        requestAnimationFrame(() => document.querySelector('#ui .mnode.here, #ui .mnode.next')?.scrollIntoView({ block: 'center' }));
        return;
      }
      case 'fire': {
        const opts = x.fireOptions();
        if (x.roomResult) { showScreen(`<h1>🔥 Feu de camp</h1><p class="sub">${esc(x.roomResult)}</p>${this.partyHp()}<div class="row"><button class="btn" data-default data-act="leave">Continuer ▶</button></div>`, on); return; }
        showScreen(`<h1>🔥 Feu de camp</h1><p class="sub">Un feu crépite dans une alcôve tranquille. Vous avez le temps pour une seule chose.</p>${this.partyHp()}<div class="list">${opts.map((o, i) => `<button class="item card" style="width:auto" data-key data-act="fire:${i}"><span class="grow"><b>${i + 1}. ${esc(o.label)}</b><small>${esc(o.desc)}</small></span></button>`).join('')}</div>`, on);
        return;
      }
      case 'event': {
        const ev = x.event!;
        if (x.roomResult) { showScreen(`<h1>${ev.i} ${esc(ev.t)}</h1><p class="sub">${esc(x.roomResult)}</p><div class="row"><button class="btn" data-default data-act="leave">Continuer ▶</button></div>`, on); return; }
        if (this.evtPick >= 0 && ev.c[this.evtPick]?.pick) {
          const c = ev.c[this.evtPick], opts = x.pickOptions(this.evtPick);
          const q = c.pick === 'hero' ? 'Quel héros ?' : c.pick === 'worn' ? 'Quel objet porté ?' : 'Quel objet de la réserve ?';
          showScreen(`<h1>${ev.i} ${esc(c.l)}</h1><p class="sub">${esc(c.d)}</p><h3>${q}</h3><div class="list">${opts.map((o, k) => `<button class="item card" style="width:auto" data-key data-act="evtp:${k}"><span class="grow"><b>${esc(o.label)}</b>${o.h && c.pick !== 'chest' ? `<small>❤️ ${o.h.hp}/${o.h.maxHp}</small>` : ''}</span></button>`).join('')}</div><div class="row"><button class="btn alt" data-act="evtback">◀ Retour</button></div>`, on);
          return;
        }
        showScreen(`<h1>${ev.i} ${esc(ev.t)}</h1><p class="sub">${esc(ev.x)}</p><div class="list">${ev.c.map((c, i) => `<button class="item card" style="width:auto" data-key data-act="evt:${i}" ${x.canChoose(i) ? '' : 'disabled'}><span class="grow"><b>${i + 1}. ${esc(c.l)}</b><small>${esc(c.d)}</small></span></button>`).join('')}</div>`, on);
        return;
      }
      case 'smith': this.renderForge(false); return;
      case 'won': case 'lost': {
        if (this.tuto) { this.tutoEnd(x.phase === 'won'); return; }
        const won = x.phase === 'won', boss = x.dungeon === 'gardien', d = DUNGEONS[x.dungeon];
        const party = x.party.map(h => `${h.emoji} niv. ${h.lvl}`).join(' · ');
        const score = this.rec ? `<br>⭐ Score : <b>${this.rec.score.toLocaleString('fr-FR')}</b> · ${this.rec.kills} monstres vaincus` : '';
        // victoire d'un donjon : continuer sans fin, ou terminer
        if (won && !boss && !this.ended && !this.recorded) {
          showScreen(`<h1>🏆 ${d.icon} ${esc(d.name)} vaincu !</h1><p class="sub">Les ${x.rooms} salles sont tombées.${score}<br>${party}</p><div class="row"><button class="btn" data-default data-act="finishWin">✔ Terminer</button><button class="btn alt" data-act="endless">♾️ Continuer sans fin</button></div>`, on);
          return;
        }
        this.finalize(won ? 'victoire' : this.abandoned ? 'abandon' : 'defaite');
        const loot = Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `${resIcon(k)} ${n}`).join(' · ');
        const best = this.best ? `<br>🏆 Meilleur score : ${this.best.toLocaleString('fr-FR')}` : '';
        if (boss && this.persistent) {
          const msg = won ? '<h1>🌀 Le Gardien des Âges est vaincu !</h1><p class="sub">Le passage vers l\'étage suivant est ouvert.' : '<h1>💀 Le Gardien des Âges vous a terrassé</h1><p class="sub">Réaffrontez-le tout de suite, ou redescendez vous équiper.';
          const b2 = won ? '<button class="btn" data-default data-act="floor2">Continuer ▶</button>' : '<button class="btn" data-default data-act="retry">🌀 Réaffronter le Gardien</button><button class="btn alt" data-act="home">🏘️ Retour au hameau</button>';
          showScreen(`${msg}${score}${this.endNote ? `<br>${this.endNote}` : ''}</p><div class="row">${b2}</div>`, on);
          return;
        }
        const head = won ? `<h1>🏆 ${d.icon} ${esc(d.name)} vaincu !</h1><p class="sub">${x.endless ? `Mode sans fin : salle ${x.wave}.` : `Les ${x.rooms} salles sont tombées.`}`
          : this.abandoned ? `<h1>🏳️ Expédition abandonnée</h1><p class="sub">${esc(d.name)}, salle ${x.wave}.`
          : `<h1>💀 ${x.victory ? 'Le mode sans fin s\'arrête ici' : 'Votre équipe est tombée'}</h1><p class="sub">${esc(d.name)}, salle ${x.wave}${x.endless ? '' : ` sur ${x.rooms}`}.`;
        const btns = this.persistent || (this.coop && profile().started)
          ? `<button class="btn" data-default data-act="home">🏘️ Retour au hameau</button>`
          : this.coop ? `<button class="btn" data-default data-act="title">↩ Accueil</button>`
          : `<button class="btn" data-default data-act="new:${x.dungeon}">🔁 Recommencer</button><button class="btn alt" data-act="title">↩ Accueil</button>`;
        showScreen(`${head}${score}${best}<br>Matériaux : ${loot || 'aucun'}<br>${party}${this.endNote ? `<br>${this.endNote}` : ''}</p><div class="row">${btns}</div>`, on);
        return;
      }
    }
  }

  /** Fin de partie : enregistrement pour les statistiques, meilleur score, et sauvegarde du profil. */
  private finalize(result: 'victoire' | 'defaite' | 'abandon') {
    if (this.recorded) return;
    this.recorded = true;
    const x = this.exp;
    if (this.coop) {      // chacun récupère ce qui reste de son propre sac
      const p = profile();
      if (p.started) {
        let back = 0;
        for (const [k, arr] of Object.entries(this.bagOwn)) { const n = arr.filter(o => o === this.localPid).length; if (n && k in p.cons) { p.cons[k] = Math.min(9, p.cons[k] + n); back += n; } }
        saveProfile(p);
        if (back) this.endNote = `🎒 ${back} consommable${back > 1 ? 's' : ''} rangé${back > 1 ? 's' : ''} dans votre coffre.`;
      }
    }
    if (this.rec) {
      const r = this.rec.finish(result, x.wave, x.party, x.victory);
      if (r) addRecord(r);
      this.best = submitScore(this.rec.score);
    }
    this.finish();
  }

  /** Fin d'expédition sauvegardée : niveaux, équipement, matériaux et reste du sac rejoignent le profil. */
  private finish() {
    if (this.ended || !this.persistent) return;
    this.ended = true;
    const x = this.exp, p = profile();
    const { back } = C.endExpedition(p, { party: x.party, inv: x.inv, armory: x.armory, bag: x.bag, dungeon: x.dungeon, wave: x.wave, won: x.victory, found: x.found, casts: x.casts });
    if (x.dungeon === 'gardien' && x.phase === 'won') C.floorComplete(p, p.cur);
    saveProfile(p);
    const h = C.heroBuild(p);
    this.endNote = `⭐ Progression sauvegardée : ${esc(h.name)} niveau ${h.lvl}${back ? ` · 🎒 ${back} consommable${back > 1 ? 's' : ''} rangé${back > 1 ? 's' : ''} au coffre` : ''}.`;
  }

  /** Forgeron itinérant (`camp` = false) ou simple changement d'équipement depuis les portes. */
  private forgeView(camp: boolean): ForgeView {
    return camp
      ? { forge: this.exp, party: this.exp.party, equipOnly: true, title: '🎒 Équipement', sub: 'Échangez les objets que vous portez avant de choisir votre chemin.', back: { act: 'back', label: '↩ Retour aux portes' } }
      : { forge: this.exp, party: this.exp.party, offers: this.exp.offers, title: '🔨 Forgeron itinérant', sub: '« Je voyage léger, alors c\'est 50 % plus cher. Et je n\'ai que ces modèles-là. »', back: { act: 'leave', label: 'Repartir ▶' } };
  }
  private renderForge(camp: boolean) { showScreen(this.forgeUi.html(this.forgeView(camp)), act => this.onAct(act)); }

  private onAct(act: string) {
    const x = this.exp, [a, b] = act.split(':');
    if (x.phase === 'smith' || this.sub === 'equip') {
      if (this.forgeUi.handle(this.forgeView(this.sub === 'equip'), act, f => this.dispatch(f))) { this.renderPhase(); return; }
    }
    switch (a) {
      case 'msel': this.mapSel = +b; this.renderPhase(); return;
      case 'teamv': showScreen(`<h1>👥 Équipe</h1>${teamHtml(x.party, h => h.alive ? '' : '💀')}<div class="row"><button class="btn" data-default data-back data-act="back">↩ Retour</button></div>`, () => this.renderPhase()); return;
      case 'evt': if (x.event?.c[+b]?.pick) { this.evtPick = +b; this.renderPhase(); return; } this.dispatch({ t: 'evt', i: +b }); return;
      case 'evtp': { const i = this.evtPick; this.evtPick = -1; this.dispatch({ t: 'evt', i, k: +b }); return; }
      case 'evtback': this.evtPick = -1; this.renderPhase(); return;
      case 'lv': case 'door': case 'fire': if (a === 'door') this.mapSel = -1; this.dispatch({ t: a, i: +b }); return;
      case 'endless': case 'leave': this.dispatch({ t: a }); return;
      case 'finishWin': this.dispatch({ t: 'finish' }); return;
      case 'equip': this.sub = 'equip'; this.forgeUi.reset(); break;
      case 'back': this.sub = null; break;
      case 'new': this.dungeon = b; this.newExpedition(); return;
      case 'home': hideScreen(); this.scene.start('World'); return;
      case 'tutoAgain': this.newExpedition(); return;
      case 'tutoOut': hideScreen(); this.scene.start(profile().started ? 'World' : 'Title'); return;
      case 'retry': { const p = profile(); this.startBag = C.packBag(p, C.defaultBag(p)); saveProfile(p); this.newExpedition(); return; }
      case 'floor2': playVoice(FLOOR2_VOICE, () => { hideScreen(); this.scene.start('World'); }, { glitchAt: 2 }); return;
      case 'title': hideScreen(); this.scene.start('Title'); return;
    }
    // Un combat entièrement joué par l'IA se résout d'un coup : on rejoue d'abord ses animations.
    if (x.phase === 'battle' || this.queue.length) { hideScreen(); this.play(); return; }
    this.refreshHud();
    this.renderPhase();
  }

  // ------------------------------------------------------------ bus d'actions

  /** Pourquoi une action est refusée (null : elle est valable). */
  private validate(a: GameAct): string | null {
    const x = this.exp, b = this.battle, coop = !!this.coop, pid = a.pid ?? 0;
    switch (a.t) {
      case 'move': case 'cast': case 'end':
        if (x.phase !== 'battle' || !b?.waitingHuman()) return 'pas votre tour';
        return coop && b.cur!.owner !== pid ? 'ce héros appartient à l\'autre joueur' : null;
      case 'lv': { const c = x.levelChoice(); if (x.phase !== 'levelup' || !c) return 'pas de choix en attente'; return coop && c.hero.owner !== pid ? `c'est au Joueur ${c.hero.owner + 1} de choisir` : null; }
      case 'door': return x.phase === 'doors' && x.doors[a.i] ? null : 'pas de porte';
      case 'fire': return x.phase === 'fire' && !x.roomResult ? null : 'pas de feu de camp';
      case 'evt': return x.phase === 'event' && !x.roomResult && x.canChoose(a.i) && (!x.event!.c[a.i].pick || !!x.pickOptions(a.i)[a.k ?? -1]) ? null : 'choix impossible';
      case 'leave': return ['smith', 'fire', 'event'].includes(x.phase) ? null : 'rien à quitter';
      case 'endless': case 'finish': return x.phase === 'won' && !this.recorded ? null : 'pas de victoire';
      case 'abandon': return x.phase === 'won' || x.phase === 'lost' ? 'partie terminée' : null;
      case 'eq': case 'un': case 'craft': case 'fuse': {
        if (x.phase !== 'smith' && x.phase !== 'doors') return 'forge fermée';
        if (a.t !== 'eq' && x.phase !== 'smith') return 'forge fermée';
        const h = x.party[a.h]; if (!h) return 'héros inconnu';
        return coop && this.online && h.owner !== pid ? 'ce héros appartient à l\'autre joueur' : null;
      }
    }
    return 'action inconnue';
  }

  /** Ce qui est joint à un rapport de bug : de quoi comprendre et rejouer la partie. */
  private reportContext() {
    const x = this.exp, b = this.battle;
    return {
      scene: 'expedition', seed: this.seed, start: this.startSnap, actions: this.actLog,
      now: { wave: x.wave, phase: x.phase, rooms: x.rooms, endless: x.endless, roomType: x.roomType, playing: this.playing, queue: this.queue.length, selected: this.selected, zoom: this.view.z, rot: this.view.rot },
      battle: b ? { result: b.result, cur: b.cur?.name, ents: b.ents.map(e => ({ id: e.id, n: e.name, k: e.kind, team: e.team, x: e.x, y: e.y, hp: e.hp, max: e.maxHp, en: e.en, alive: e.alive, ctl: e.controller, owner: e.owner })) } : null,
      online: this.coop?.online ? { role: net.role, seq: this.seq, desync: net.desync, connected: net.connected } : undefined
    };
  }

  /** Point d'entrée de toutes les actions de joueur. */
  private dispatch(a: GameAct) {
    a.pid = this.online ? net.localPid : (this.battle?.cur?.owner ?? 0);
    if (!this.online) {
      if (this.coop) { // coop locale : la main passe au propriétaire du héros concerné
        if (a.t === 'lv') a.pid = this.exp.levelChoice()?.hero.owner ?? 0;
        if (a.t === 'eq' || a.t === 'un' || a.t === 'craft' || a.t === 'fuse') a.pid = this.exp.party[a.h]?.owner ?? 0;
      }
      const err = this.validate(a); if (err) { this.notice(err); return; }
      this.applyGame(a); return;
    }
    const err = this.validate(a); if (err) { this.notice(err); return; }
    if (net.role === 'host') this.commit(a); else net.send({ t: 'req', a });
  }

  /** Hôte : numérote, applique et diffuse l'action, avec l'empreinte de l'état obtenu. */
  private commit(a: GameAct) {
    this.seq++;
    this.applyGame(a);
    net.send({ t: 'act', a, seq: this.seq, h: this.hash() });
  }

  private hash() {
    const x = this.exp, b = this.battle;
    let s = `${x.wave}|${x.phase}|${this.rng.state}|${x.doors.length}|`;
    for (const e of b?.ents ?? []) s += `${e.id},${e.x},${e.y},${e.hp},${e.alive ? 1 : 0},${e.en | 0};`;
    return hashString(s);
  }

  private wireNet() {
    net.onChange = () => this.refreshHud();
    net.onMsg = m => {
      if (m.t === 'req' && net.role === 'host') { const a = m.a as GameAct; a.pid = 1; const err = this.validate(a); if (err) net.send({ t: 'rej', err }); else this.commit(a); }
      if (m.t === 'act' && net.role === 'guest') {
        this.seq = m.seq; this.applyGame(m.a as GameAct);
        if (this.hash() !== m.h && !net.desync) { net.desync = true; this.notice('Désynchronisation détectée avec l\'hôte.'); console.warn('Désynchronisation', m.seq, m.a); }
      }
      if (m.t === 'rej') this.notice(m.err);
    };
    net.onGone = () => {
      if (net.role === 'host') {
        this.notice('Le Joueur 2 s\'est déconnecté : ses héros passent sous le contrôle de l\'IA.');
        for (const h of this.exp.party) if (h.owner === 1) { const st = h.stance || DEFAULT_STANCE[h.kind] || 'agressif'; h.controller = 'ai'; h.stance = st; h.ai = STANCES[st].ai; h.ia = 'tout'; }
        const b = this.battle;
        if (this.exp.phase === 'battle' && b && b.result === 'play' && b.cur?.owner === 1) { b.advance(); this.exp.afterBattleStep(); this.play(); }
        else if (this.exp.phase === 'levelup' && !this.playing) this.renderPhase();
      } else {
        showScreen('<h1>🔌 L\'hôte a quitté la partie</h1><p class="sub">La partie en ligne est terminée.</p><div class="row"><button class="btn" data-default data-act="out">↩ Sortir</button></div>', () => { hideScreen(); this.scene.start(profile().started ? 'World' : 'Title'); });
      }
      this.refreshHud();
    };
    const waiting = net.pending.splice(0);
    for (const m of waiting) net.onMsg(m);
  }

  /** Applique une action validée (identique chez l'hôte et l'invité). */
  private applyGame(a: GameAct) {
    const x = this.exp, b = this.battle;
    this.actLog.push({ ...a, w: x.wave }); if (this.actLog.length > 600) this.actLog.shift();
    crumb(`action ${a.t}${'x' in a ? ` ${a.x},${a.y}` : ''}${'sid' in a ? ` ${a.sid}` : ''}${'i' in a ? ` #${a.i}` : ''} (salle ${x.wave})`);
    switch (a.t) {
      case 'move': case 'cast': case 'end':
        if (!b) return;
        if (a.t === 'move') b.humanMove(a.x, a.y);
        else if (a.t === 'cast') b.humanCast(a.sid, a.x, a.y);
        else { if (this.tuto) this.tuto.f.endturn = true; b.humanEndTurn(); }
        x.afterBattleStep(); this.play();
        return;
      case 'lv': { const c = x.levelChoice(), o = c?.list[a.i]; if (c && o && x.pickLevel(a.i)) this.rec?.pick(x.wave, c.hero, c.lvl, 'spell' in o ? o.spell : o.id); break; }
      case 'door': hideScreen(); this.sub = null; x.chooseDoor(a.i); this.forgeUi.reset(); break;
      case 'fire': x.fire(a.i); break;
      case 'evt': x.choose(a.i, a.k ?? -1); break;
      case 'leave': x.leaveRoom(); this.forgeUi.reset(); break;
      case 'endless': x.continueEndless(); break;
      case 'finish': this.finalize('victoire'); break;
      case 'abandon': this.queue = []; this.abandoned = true; x.phase = 'lost'; this.closeInfos(); break;
      case 'eq': case 'un': case 'craft': case 'fuse':
        if (applyForge(x, x.party, a) && a.t !== 'eq' && a.t !== 'un') this.rec?.craft(x.wave, a.t === 'craft' ? a.id : 'fusion');
        break;
    }
    // Un combat entièrement joué par l'IA se résout d'un coup : on rejoue d'abord ses animations.
    if (x.phase === 'battle' || this.queue.length) { if (!this.playing) hideScreen(); this.play(); return; }
    this.refreshHud();
    this.renderPhase();
  }

  /** Un consommable utilisé : on le retire du sac de son lanceur en priorité. */
  private trackBag(ev: BattleEvent) {
    if (ev.type !== 'cast' || !SPELLS[ev.sid]?.item) return;
    const arr = this.bagOwn[ev.sid]; if (!arr?.length) return;
    let i = arr.lastIndexOf(ev.c.owner); if (i < 0) i = arr.length - 1;
    arr.splice(i, 1);
  }

  private notice(msg: string) {
    let el = document.getElementById('xNotice');
    if (!el) { el = document.createElement('div'); el.id = 'xNotice'; document.getElementById('hud')?.appendChild(el); }
    el.textContent = `⛔ ${msg}`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }

  // ------------------------------------------------------------ dessin

  private diamondPath(g: GameObjects.Graphics, x: number, y: number, k = 1) { diamondPath(g, this.view, x, y, k); }
  private diamond(g: GameObjects.Graphics, x: number, y: number, k = 1) { diamond(g, this.view, x, y, k); }

  private drawGround() {
    const g = this.gGround, b = this.battle?.board;
    g.clear();
    if (!b) return;
    const marsh = this.exp.dungeon === 'marais', th = DUNGEONS[this.exp.dungeon].theme;
    // sol en tuiles pixel art (si les images sont chargées), sinon le dessin d'origine
    if ((this.tileImgs = drawArena(this, this.view, b, this.tilesL))) return;
    this.tileImgs = this.tilesL.draw(this.view, b.grid, th, { marsh, deco: true });
    if (this.tileImgs) return;
    drawSkirt(g, this.view, b.cols, th, (x, y) => !!C.cell(b, x, y) && C.cell(b, x, y)!.t !== 'v');
    for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) drawTile(g, this.view, b.grid[y][x], x, y, th, marsh);
  }

  update(_t: number, dt: number) {
    const b = this.battle;
    if (!b) return;
    this.moveCamera(Math.min(dt, 50));
    // arbres et rochers transparents quand un combattant se trouve derrière
    const hidden: { x: number; y: number; w: number; h: number; depth: number }[] = [];
    for (const d of this.disp.values()) {
      if (!d.alive) continue;
      const o = d.spr ?? d.emoji, w = o.displayWidth, h = o.displayHeight;
      hidden.push({ x: o.x - w * o.originX + w * 0.25, y: o.y - h * o.originY + h * 0.2, w: w * 0.5, h: h * 0.6, depth: o.depth });
    }
    this.tilesL.fadeOccluders(hidden, dt);
    const g = this.gFx, ge = this.gEnts, n = b.board.cols;
    g.clear(); ge.clear(); this.gBars.clear();
    if (this.humanTurn() && b.cur && !screenOpen()) {
      const h = b.cur;
      if (this.selected) {
        const sp = SPELLS[this.selected];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
          if (C.canCast(b.board, h, this.selected, sp, x, y, h.x, h.y, b.bag)) { g.fillStyle(0x5fb4e8, 0.35); this.diamond(g, x, y, 0.9); }
        const hv = this.hover && C.canCast(b.board, h, this.selected, sp, this.hover.x, this.hover.y, h.x, h.y, b.bag) ? this.hover : this.aim;
        if (hv) for (const [x, y] of C.areaCells(b.board, sp, hv.x, hv.y, h.x, h.y)) { g.fillStyle(0xff9a3a, 0.45); this.diamond(g, x, y, 0.8); }
        const a = this.aim;
        if (a) {    // réticule de la visée automatique
          const q = toScreen(this.view, a.x, a.y), r = (1 + 0.1 * Math.sin(this.time.now / 160)) * this.view.z, e = C.entAt(b.board, a.x, a.y);
          const cy = q.sy - (e ? 16 * e.size * this.view.z : 0);
          g.lineStyle(3, 0xffe27a, 1); g.strokeCircle(q.sx, cy, 22 * r);
          g.lineBetween(q.sx - 30 * r, cy, q.sx - 14 * r, cy); g.lineBetween(q.sx + 14 * r, cy, q.sx + 30 * r, cy);
          g.lineBetween(q.sx, cy - 30 * r, q.sx, cy - 14 * r); g.lineBetween(q.sx, cy + 14 * r, q.sx, cy + 30 * r);
        }
      } else {
        const r = C.reachOf(b.board, h);
        for (const k of r.dist.keys()) { const x = k % n, y = (k / n) | 0; if (x !== h.x || y !== h.y) { g.fillStyle(0xd8ffb8, 0.38); this.diamond(g, x, y, 0.86); } }
        if (this.hover) { const p = C.pathTo(b.board, r, this.hover.x, this.hover.y); if (p) for (const [x, y] of p) { g.fillStyle(0xffe27a, 0.85); this.diamond(g, x, y, 0.35); } }
      }
    }
    if (this.hover) { g.lineStyle(2, 0xffffff, 0.6); this.diamondPath(g, this.hover.x, this.hover.y); g.strokePath(); }
    if (this.pendingTap) { const k = 0.5 + 0.5 * Math.sin(this.time.now / 140); g.lineStyle(3, 0xffe27a, 0.6 + 0.4 * k); this.diamondPath(g, this.pendingTap.x, this.pendingTap.y, 0.95); g.strokePath(); }
    this.drawTutoMarks(g);
    const items: { d: number; draw: () => void }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const t = b.board.grid[y][x].t;
      if ((t === 'r' || t === 't') && !(this.tileImgs && (PROJ === 'top' || t === 'r' || DUNGEONS[this.exp.dungeon].theme.tree === 'oak'))) items.push({ d: depthOf(this.view, x, y), draw: () => this.drawObstacle(ge, x, y, t) });
    }
    for (const e of b.ents) {
      const d = this.disp.get(e.id); if (!d) continue;
      items.push({ d: depthOf(this.view, d.x, d.y) + 0.1, draw: () => this.drawEnt(ge, e, d) });
    }
    items.sort((a, z) => a.d - z.d).forEach(i => i.draw());
  }

  private drawTutoMarks(g: GameObjects.Graphics) {
    const st = this.tuto && this.exp.phase === 'battle' ? TUTO_STEPS[this.tuto.i] : null, pul = 0.5 + 0.5 * Math.sin(this.time.now / 200);
    let label: { x: number; y: number; t: string } | null = null;
    if (st?.cell) { g.fillStyle(0xffd85a, 0.25 + 0.25 * pul); this.diamond(g, st.cell.x, st.cell.y, 0.9); const q = toScreen(this.view, st.cell.x, st.cell.y); label = { x: q.sx, y: q.sy + 6, t: '⭐' }; }
    if (st?.mob) {
      const m = this.battle?.ents.find(e => e.kind === st.mob && e.alive), d = m && this.disp.get(m.id);
      if (m && d) { const q = toScreen(this.view, d.x, d.y), r = 1 + 0.12 * Math.sin(this.time.now / 160); g.lineStyle(3, 0xffe27a, 1); g.strokeEllipse(q.sx, q.sy, 54 * r * this.view.z, 27 * r * this.view.z); label = { x: q.sx, y: q.sy - 62 * this.view.z + Math.sin(this.time.now / 200) * 4, t: '▼' }; }
    }
    if (label) {
      this.tutoMark ??= this.add.text(0, 0, '', { fontSize: '20px', color: '#ffe27a', fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(4500);
      this.tutoMark.setText(label.t).setPosition(label.x, label.y).setVisible(true);
    } else this.tutoMark?.setVisible(false);
  }

  private drawObstacle(g: GameObjects.Graphics, x: number, y: number, t: string) { drawObstacle(g, this.view, x, y, t, DUNGEONS[this.exp.dungeon].theme.tree, (this.battle!.board.grid[y][x].v as number) ?? 0.5); }

  /** Sprite d'un combattant : marche (face ou dos), poses d'attaque et de coup reçu, élan, rebond. Renvoie la hauteur. */
  private drawSprite(e: Entity, d: Disp, sx: number, sy: number, s: number, a: number, depth: number) {
    if (d.sk!.startsWith('ts_')) return this.drawTs(e, d, sx, sy, s, a, depth);
    const spr = d.spr!, base = d.sk!, u0 = UNITS[base], now = this.time.now, k = 2 * s;
    const moving = (d.walkT ?? 0) > now, posing = !!d.pose && (d.poseT ?? 0) > now, poses = UNITS[`${base}_act`];
    let key = base, anim: string | null = null, frame = 0;
    if (!d.alive && poses) { key = `${base}_act`; frame = 5; }   // héros à terre
    else if (posing && poses) {
      key = `${base}_act`;
      if (d.pose === 'attack') anim = `a_${key}_attack`; else frame = 4;
    } else if (u0.mode === 'walk') {
      key = moving && d.back ? `${base}_back` : base;
      if (moving) anim = `a_${key}`;
    } else anim = `a_${base}`;                                  // monstres : animation de repos permanente
    if (!posing) d.pose = undefined;
    if (spr.texture.key !== `u_${key}`) { spr.setTexture(`u_${key}`, 0); if (spr.anims.isPlaying) spr.stop(); }
    if (anim) { if (spr.anims.currentAnim?.key !== anim || !spr.anims.isPlaying) spr.play(anim); }
    else { if (spr.anims.isPlaying) spr.stop(); spr.setFrame(frame); }
    const u = UNITS[key];
    // orientation : sens de la marche ou de l'attaque, sinon vers les adversaires
    const left = moving || posing ? (d.left ?? e.team === 'mob') : this.facesLeft(e, sx);
    const native = u0.mode === 'idle' ? true : false;          // les monstres sont dessinés tournés vers la gauche
    // élan vers la cible (aller-retour), rebond des pas, petit recul quand on est touché
    let ox = 0, oy = 0;
    if (d.lunge) {
      const t = (now - d.lunge.t0) / d.lunge.dur;
      if (t >= 1) d.lunge = undefined;
      else { const m = Math.sin(t * Math.PI), p = toScreen(this.view, d.x + d.lunge.x * m, d.y + d.lunge.y * m); ox = p.sx - sx; oy = p.sy - sy; }
    }
    if (moving && d.step !== undefined) oy -= Math.abs(Math.sin(d.step * Math.PI * 2)) * 2.5 * s;
    if (d.pose === 'hurt') ox += Math.sin(now / 22) * 1.5 * s;
    // respiration au repos (les héros n'ont pas d'animation d'attente)
    const breath = u0.mode === 'walk' && !moving && !posing && d.alive ? 1 + 0.03 * Math.sin(now / 420 + e.id * 1.7) : 1;
    spr.setPosition(sx + ox, sy + oy + 3 * s).setOrigin(0.5, u.foot / u.h).setScale(k, k * breath).setAlpha(a).setDepth(1000 + depth * 10).setFlipX(left !== native);
    if (d.pose === 'hurt') spr.setTint(0xff8a8a); else spr.clearTint();
    return (u.foot - u.top) * k + 10;
  }

  /** Vue de dessus (Tiny Swords) : repos, course, attaque ; regard vers la marche, l'attaque ou les adversaires. */
  private drawTs(e: Entity, d: Disp, sx: number, sy: number, s: number, a: number, depth: number) {
    const spr = d.spr!, key = d.sk!, u = TS[key.slice(3)], now = this.time.now;
    const moving = (d.walkT ?? 0) > now, posing = !!d.pose && (d.poseT ?? 0) > now;
    const anim = `a_${key}_${posing && d.pose === 'attack' ? 'attack' : moving ? 'run' : 'idle'}`;
    if (!posing) d.pose = undefined;
    if (spr.anims.currentAnim?.key !== anim || (!spr.anims.isPlaying && anim.endsWith('idle'))) spr.play(anim);
    const left = moving || posing ? (d.left ?? e.team === 'mob') : this.facesLeft(e, sx);
    let ox = 0, oy = 0;
    if (d.lunge) {
      const t = (now - d.lunge.t0) / d.lunge.dur;
      if (t >= 1) d.lunge = undefined;
      else { const m = Math.sin(t * Math.PI), p = toScreen(this.view, d.x + d.lunge.x * m, d.y + d.lunge.y * m); ox = p.sx - sx; oy = p.sy - sy; }
    }
    if (d.pose === 'hurt') ox += Math.sin(now / 22) * 1.5 * s;
    // une case de 64 px au zoom 1 : le personnage garde sa taille d'origine, pieds un peu sous le centre de la case
    const k = s * u.scale;
    spr.setPosition(sx + ox, sy + oy + 18 * s).setOrigin(0.5, u.foot / u.h).setScale(k).setAlpha(a).setDepth(1000 + depth * 10).setFlipX(left);
    if (d.pose === 'hurt') spr.setTint(0xff8a8a); else spr.clearTint();
    return (u.foot - u.top) * k + 4;
  }

  /** Un combattant regarde vers le camp adverse (moyenne des positions à l'écran). */
  private facesLeft(e: Entity, sx: number) {
    const foes = this.battle!.ents.filter(o => o.alive && o.team !== e.team);
    if (!foes.length) return e.team === 'mob';
    const mx = foes.reduce((t, o) => { const d = this.disp.get(o.id); return t + (d ? toScreen(this.view, d.x, d.y).sx : 0); }, 0) / foes.length;
    return mx < sx - 2;
  }

  private drawEnt(g: GameObjects.Graphics, e: Entity, d: Disp) {
    const { sx, sy } = toScreen(this.view, d.x, d.y), s = e.size * this.view.z;
    const show = d.alive || d.alpha > 0.01;
    d.emoji.setVisible(show && !d.spr && !d.img); d.spr?.setVisible(show); d.img?.setVisible(show); d.intent.setVisible(false); d.st.setVisible(false);
    if (!show) {
      if (!e.alive && e.regrow > 0 && e.kind !== 'hydra') {   // ossements d'un crâne qui va se relever
        g.fillStyle(0xd8d2c0, 0.9); g.fillEllipse(sx, sy - 4 * s, 22 * s, 9 * s);
        d.st.setText(`💀 ${e.regrow}`).setOrigin(0.5, 1).setPosition(sx, sy - 14 * s).setVisible(true).setDepth(2000);
      } else if (!e.alive && e.regrow > 0) {           // moignon d'Hydre
        g.fillStyle(0x3f7a4a, 1); g.fillEllipse(sx, sy - 8 * s, 18 * s, 20 * s);
        g.fillStyle(0xb0303a, 1); g.fillEllipse(sx, sy - 17 * s, 12 * s, 5 * s);
        d.st.setText(`🐍 ${e.regrow}`).setOrigin(0.5, 1).setPosition(sx, sy - 26 * s).setVisible(true).setDepth(2000);
      }
      return;
    }
    const a = d.alive ? 1 : d.alpha, depth = depthOf(this.view, d.x, d.y);
    // anneau du personnage qui joue : au sol, sous ses pieds (au centre de la case, il passait au milieu des petits sprites)
    if (this.battle?.cur === e && d.alive) { g.lineStyle(3, 0xffe27a, 0.9); g.strokeEllipse(sx, sy + (PROJ === 'top' ? 17 * s : 0), 48 * s, 20 * s); }
    if (this.pinId === e.id && d.alive) {
      const k = 0.5 + 0.5 * Math.sin(this.time.now / 180), ay = sy - 70 * s - 6 * k * s;
      g.lineStyle(3, 0xffffff, 0.5 + 0.5 * k); g.strokeEllipse(sx, sy + (PROJ === 'top' ? 17 * s : 2), (50 + 8 * k) * s, (24 + 4 * k) * s);
      const gb = this.gBars;   // la flèche passe devant les sprites
      gb.fillStyle(0xffe27a, 1); gb.fillTriangle(sx - 9 * s, ay - 12 * s, sx + 9 * s, ay - 12 * s, sx, ay);
      gb.lineStyle(2, 0x3a2400, 1); gb.strokeTriangle(sx - 9 * s, ay - 12 * s, sx + 9 * s, ay - 12 * s, sx, ay);
    }
    const fy = PROJ === 'top' ? 17 * s : 2;   // pieds : sous le centre de la case en vue de dessus
    g.fillStyle(0x000000, 0.3 * a); g.fillEllipse(sx, sy + fy, 36 * s, 16 * s);
    let top = 52 * s;
    if (d.spr) {
      // sprite pixel art : anneau de couleur d'équipe au sol, image nette agrandie ×2 (32 px → une case de 64)
      g.lineStyle(2, e.team === 'hero' ? 0x6fb4ff : e.boss || e.elite ? 0xff4a4a : 0xff8a6a, 0.75 * a); g.strokeEllipse(sx, sy + fy - 1, (PROJ === 'top' ? 40 : 34) * s, 15 * s);
      top = this.drawSprite(e, d, sx, sy, s, a, depth);
    } else if (d.img) {
      d.img.setPosition(sx, sy + fy + 4 * s).setScale(s).setAlpha(d.alive ? a : 0).setDepth(1000 + depth * 10); top = d.img.displayHeight + 4 * s;
    } else {
      g.fillStyle(e.team === 'hero' ? 0x3a7bd5 : e.boss || e.elite ? 0x9a2a2a : 0x8a4a3a, 0.85 * a); g.fillCircle(sx, sy - 14 * s, 15 * s);
      d.emoji.setPosition(sx, sy - 6 * s).setAlpha(a).setScale(this.view.z).setDepth(1000 + depth * 10);
    }
    if (!d.alive) return;
    g = this.gBars;
    // vie en rouge (tout le monde), bouclier en bleu juste dessous
    const w = 40 * this.view.z, pct = Math.max(0, Math.min(1, d.hp / e.maxHp)), by = sy - top, sh = Math.max(0, e.shield);
    const shPct = Math.min(1, sh / e.maxHp), hb = 5, sb = sh > 0 ? 3 : 0;
    g.fillStyle(0x000000, 0.65); g.fillRect(sx - w / 2 - 1, by - 1, w + 2, hb + 2 + (sb ? sb + 1 : 0));
    g.fillStyle(0xe84a3c, 1); g.fillRect(sx - w / 2, by, w * pct, hb);
    g.fillStyle(0xffffff, 0.25); g.fillRect(sx - w / 2, by, w * pct, 1);
    if (sb) { g.fillStyle(0x4fa8ff, 1); g.fillRect(sx - w / 2, by + hb + 1, w * shPct, sb); }
    // aperçu des coups annoncés : la part qui va partir clignote (le bouclier encaisse d'abord)
    const th = this.battle!.threatBy[e.id];
    if (e.team === 'hero' && th && th.max > 0 && !this.playing) {
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time.now / 160));
      const shLoss = Math.min(sh, th.max), hpLoss = Math.min(d.hp, Math.max(0, th.max - sh)) / e.maxHp;
      g.fillStyle(0xfff1a8, blink);
      if (hpLoss > 0) g.fillRect(sx - w / 2 + w * (pct - hpLoss), by, w * hpLoss, hb);
      if (sb && shLoss > 0) g.fillRect(sx - w / 2 + w * (shPct - shLoss / e.maxHp), by + hb + 1, w * (shLoss / e.maxHp), sb);
    }
    const icons = this.battle ? statusIcons(e, this.infoCtx()) : '';
    if (icons) d.st.setText(icons).setPosition(sx + w / 2 + 2, by + 6).setOrigin(0, 1).setVisible(true).setDepth(2000 + depth * 10);
    if (e.team === 'mob' && e.intent && !this.playing) {
      const it = e.intent, dmg = it.kind === 'attack' && it.min != null ? ` ${it.min}–${it.max}${(it.n ?? 1) > 1 ? ` ×${it.n}` : ''}` : '';
      // « pensée » du monstre : bulle bien contrastée, couleur selon l'intention, au-dessus de tout le reste
      const bob = Math.sin(this.time.now / 300 + e.id) * 1.5;
      d.intent.setText(`${INTENT_ICON[it.kind] ?? ''}${dmg}`).setBackgroundColor(INTENT_BG[it.kind] ?? '#2a3142e6')
        .setPosition(sx, by - 5 + bob).setScale(Math.max(0.8, Math.min(1.15, this.view.z * 1.1))).setVisible(true).setDepth(6000 + depth);
    }
  }
}
