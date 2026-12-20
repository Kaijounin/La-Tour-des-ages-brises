// Une expédition : la suite des salles d'un donjon, avec les portes à choisir,
// les montées de niveau, et les salles spéciales (feu de camp, événement, forgeron itinérant).
// Sans affichage : la scène lit `phase` et appelle les méthodes correspondantes.
import { FUSE_COST, ITEMS, ROOMS_DEFAULT, DUNGEONS, EVENTS, type EventDef, type EventCtx, type ItemInstance } from '../data';
import { Battle, type BattleEvent } from './battle';
import type { EntityFactory } from './entity';
import { equip, fuseInst, makeInst, newArmory, owned, unequip, upCost, upgradeInst, type Armory, instName } from './items';
import { applyPick, levelOptions, type LevelOption } from './progression';
import type { Rng } from './rng';
import { createRoom } from './room';
import { makeDoors, type Door, type RoomType } from './rooms';
import type { Entity } from './types';

export type Phase = 'battle' | 'levelup' | 'doors' | 'fire' | 'event' | 'smith' | 'won' | 'lost';
export type Cost = Record<string, number>;

export interface FireOption { id: 'rest' | 'up' | 'loot'; label: string; desc: string; hero?: Entity; item?: ItemInstance }

export interface ExpeditionOptions {
  rng: Rng; factory: EntityFactory; dungeon: string; party: Entity[];
  rooms?: number; armory?: Armory; inv?: Record<string, number>; bag?: Record<string, number>;
  /** Reçoit chaque événement de combat (pour l'affichage). */
  emit?: (ev: BattleEvent) => void;
  /** Appelé quand une salle de combat est prête, avant le premier tour (pour l'affichage). */
  onRoom?: (b: Battle) => void;
}

export class Expedition {
  rng: Rng; factory: EntityFactory; dungeon: string; party: Entity[]; rooms: number;
  armory: Armory; inv: Record<string, number>; bag: Record<string, number>;
  wave = 0; phase: Phase = 'doors'; roomType: RoomType = 'combat';
  doors: Door[] = []; battle: Battle | null = null;
  flags = { revealNext: false, pendFaille: false };
  event: EventDef | null = null; roomResult: string | null = null;
  /** Forgeron itinérant : modèles proposés et multiplicateur de prix. */
  offers: string[] = []; costMul = 1;
  /** Gains de la dernière salle (affichage). */
  lastLoot: Record<string, number> = {};
  /** Salles traversées : numéro et type de porte choisie. */
  history: { wave: number; type: RoomType }[] = [];
  private faille = false;
  private emit?: (ev: BattleEvent) => void;
  private onRoom?: (b: Battle) => void;

  constructor(o: ExpeditionOptions) {
    this.rng = o.rng; this.factory = o.factory; this.dungeon = o.dungeon; this.party = o.party;
    this.rooms = o.rooms ?? DUNGEONS[o.dungeon].rooms ?? ROOMS_DEFAULT;
    this.armory = o.armory ?? newArmory(); this.inv = o.inv ?? {}; this.bag = o.bag ?? {};
    this.emit = o.emit; this.onRoom = o.onRoom;
  }

  gain(k: string, n: number) { this.inv[k] = (this.inv[k] || 0) + n; this.lastLoot[k] = (this.lastLoot[k] || 0) + n; }
  private randRes() { return this.rng.choice(DUNGEONS[this.dungeon].res); }
  private dungeonItems() { return ITEMS.filter(it => Object.keys(it.cost).every(k => DUNGEONS[this.dungeon].res.includes(k))); }

  /** Première salle : un combat, sans porte à choisir. */
  start() { this.enterRoom('combat'); }

  // ------------------------------------------------------------ salles

  private enterRoom(type: RoomType) {
    this.wave++; this.lastLoot = {};
    this.history.push({ wave: this.wave, type });
    this.roomType = type === 'boss' ? 'combat' : type;
    this.roomResult = null; this.event = null;
    if (this.roomType === 'combat' || this.roomType === 'elite') { this.startBattle(); return; }
    if (this.roomType === 'smith') {
      this.costMul = 1.5;
      this.offers = this.rng.shuffle(this.dungeonItems()).slice(0, 4).map(x => x.id);
      this.phase = 'smith';
    } else if (this.roomType === 'fire') this.phase = 'fire';
    else { this.event = this.rng.choice(EVENTS); this.phase = 'event'; }
  }

  private startBattle() {
    const { board, order } = createRoom({
      rng: this.rng, factory: this.factory, dungeon: this.dungeon, wave: this.wave, party: this.party,
      rooms: this.rooms, hpMul: this.flags.pendFaille ? 1.4 : 1, elite: this.roomType === 'elite'
    });
    this.faille = this.flags.pendFaille; this.flags.pendFaille = false;
    this.battle = new Battle({ board, order, rng: this.rng, factory: this.factory, party: this.party, wave: this.wave, bag: this.bag, emit: this.emit });
    this.phase = 'battle';
    this.onRoom?.(this.battle);
    this.battle.begin();
    this.afterBattleStep();
  }

  /** À appeler après chaque action humaine en combat : passe à la suite si le combat est fini. */
  afterBattleStep() {
    const b = this.battle;
    if (!b || this.phase !== 'battle' || b.result === 'play') return;
    if (b.result === 'lost') { this.phase = 'lost'; return; }
    for (const [k, n] of Object.entries(b.loot)) this.gain(k, n);
    if (this.roomType === 'elite') {
      const it = this.rng.choice(this.dungeonItems());
      this.armory.chest.push(makeInst(this.armory, it.id, 2));
      this.gain('cristal', 2); this.gain(this.randRes(), 3);
    }
    if (this.faille) { for (let i = 0; i < 6; i++) this.gain(this.randRes(), 1); this.faille = false; }
    this.roomType = 'combat';
    // bonus de fin de salle
    this.gain('cristal', 1);
    if (this.wave % 5 === 0) { this.gain('pierre', 2); this.gain('cristal', 1); }
    this.nextStep();
  }

  /** Après une salle : niveaux en attente, puis victoire ou portes. */
  private nextStep() {
    if (this.party.some(h => h.pend > 0)) { this.phase = 'levelup'; return; }
    if (this.wave >= this.rooms) { this.phase = 'won'; return; }
    this.doors = makeDoors(this.rng, this.wave + 1, this.flags.revealNext);
    this.flags.revealNext = false;
    this.phase = 'doors';
  }

  // ------------------------------------------------------------ niveaux

  /** Prochain choix de niveau : le héros, le niveau atteint et les options. */
  levelChoice(): { hero: Entity; lvl: number; list: LevelOption[] } | null {
    const h = this.party.find(x => x.pend > 0);
    return h ? { hero: h, ...levelOptions(h) } : null;
  }
  pickLevel(idx: number) {
    const c = this.levelChoice();
    if (this.phase !== 'levelup' || !c || !c.list[idx]) return false;
    applyPick(c.hero, c.list[idx]);
    if (!this.levelChoice()) this.nextStep();
    return true;
  }

  // ------------------------------------------------------------ portes

  chooseDoor(i: number) {
    if (this.phase !== 'doors' || !this.doors[i]) return false;
    this.enterRoom(this.doors[i].type);
    return true;
  }

  /** Fin d'une salle sans combat. */
  private roomDone() {
    this.roomType = 'combat'; this.roomResult = null; this.event = null; this.costMul = 1;
    this.nextStep();
  }

  // ------------------------------------------------------------ feu de camp

  fireOptions(): FireOption[] {
    const ups = this.party.flatMap(h => Object.values(h.equip).filter((it): it is ItemInstance => !!it && !it.fused && (it.rank ?? 1) < 3).map(it => ({ h, it })));
    return [
      { id: 'rest', label: 'Se reposer', desc: "Toute l'équipe récupère 40 % de ses PV max (les héros tombés se relèvent)." },
      ...ups.map(u => ({ id: 'up' as const, label: `Affûter : ${instName(u.it)}`, desc: `${u.h.emoji} ${u.h.name} · passe à ${'★'.repeat((u.it.rank ?? 1) + 1)} gratuitement.`, hero: u.h, item: u.it })),
      { id: 'loot', label: 'Fouiller les environs', desc: '+4 matériaux au hasard.' }
    ];
  }
  fire(i: number) {
    const o = this.fireOptions()[i];
    if (this.phase !== 'fire' || this.roomResult || !o) return false;
    if (o.id === 'rest') {
      for (const h of this.party) { if (!h.alive) { h.alive = true; h.hp = 0; } h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.4)); }
      this.roomResult = "Vous dormez quelques heures près des braises. Toute l'équipe a récupéré 40 % de ses PV.";
    } else if (o.id === 'up') {
      const ow = owned(this.armory, o.hero!, o.item!.id!);
      if (ow) upgradeInst(o.hero!, ow);
      this.roomResult = `Vous affûtez ${o.item!.i} ${instName(o.item!)} à la lueur du feu.`;
    } else {
      const got: Record<string, number> = {};
      for (let i = 0; i < 4; i++) { const k = this.randRes(); this.gain(k, 1); got[k] = (got[k] || 0) + 1; }
      this.roomResult = `Vous trouvez : ${Object.entries(got).map(([k, n]) => `${k} ×${n}`).join(', ')}.`;
    }
    return true;
  }

  // ------------------------------------------------------------ événements

  private eventCtx(): EventCtx {
    return {
      rng: this.rng, party: this.party, hero: this.party[0], bag: this.bag, flags: this.flags,
      gainRes: (k, n) => this.gain(k, n), randRes: () => this.randRes(),
      addRandomItem: rank => { const it = this.rng.choice(this.dungeonItems()); const inst = makeInst(this.armory, it.id, rank); this.armory.chest.push(inst); return `${it.i} ${instName(inst)}`; },
      takeCons: n => { for (let i = 0; i < n; i++) { const k = Object.keys(this.bag).filter(x => this.bag[x] > 0).sort((a, b) => this.bag[b] - this.bag[a])[0]; if (!k) return; this.bag[k]--; } },
      bagTotal: () => Object.values(this.bag).reduce((a, b) => a + b, 0)
    };
  }
  canChoose(i: number) { const c = this.event?.c[i]; return !!c && (!c.ok || c.ok(this.eventCtx())); }
  choose(i: number) {
    if (this.phase !== 'event' || this.roomResult || !this.canChoose(i)) return false;
    this.roomResult = this.event!.c[i].f(this.eventCtx());
    return true;
  }

  /** Quitter le feu de camp, l'événement ou le forgeron. */
  leaveRoom() {
    if (this.phase === 'smith' || ((this.phase === 'fire' || this.phase === 'event') && this.roomResult)) { this.roomDone(); return true; }
    return false;
  }

  // ------------------------------------------------------------ forge (itinérante ou au hameau)

  scaled(c: Cost): Cost { return this.costMul === 1 ? c : Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.ceil(v * this.costMul)])); }
  canPay(c: Cost) { return Object.entries(this.scaled(c)).every(([k, v]) => (this.inv[k] || 0) >= v); }
  private pay(c: Cost) { for (const [k, v] of Object.entries(this.scaled(c))) this.inv[k] -= v; }

  /** Coût pour fabriquer (ou améliorer, si déjà possédé) l'objet `id` pour `h`. */
  craftCost(h: Entity, id: string): Cost | null {
    const it = ITEMS.find(x => x.id === id)!, o = owned(this.armory, h, id);
    if (o) return (o.inst.rank ?? 1) >= 3 ? null : upCost(it, (o.inst.rank ?? 1) + 1);
    return it.cost;
  }
  craft(h: Entity, id: string) {
    const cost = this.craftCost(h, id);
    if (!cost || !this.canPay(cost)) return false;
    this.pay(cost);
    const o = owned(this.armory, h, id);
    if (o) upgradeInst(h, o); else equip(this.armory, h, makeInst(this.armory, id));
    return true;
  }
  equipFromChest(h: Entity, uid: number) {
    const i = this.armory.chest.findIndex(x => x.uid === uid);
    if (i < 0) return false;
    equip(this.armory, h, this.armory.chest.splice(i, 1)[0]);
    return true;
  }
  /** Fusionne deux objets du même emplacement (portés ou en réserve). */
  fuse(h: Entity, a: ItemInstance, b: ItemInstance) {
    if (a === b || a.slot !== b.slot || !this.canPay(FUSE_COST)) return false;
    this.pay(FUSE_COST);
    let wasEq = false;
    for (const it of [a, b]) {
      if (h.equip[it.slot] === it) { unequip(h, it.slot); wasEq = true; }
      else { const i = this.armory.chest.indexOf(it); if (i >= 0) this.armory.chest.splice(i, 1); }
    }
    const f = fuseInst(this.armory, a, b);
    if (wasEq || !h.equip[f.slot]) equip(this.armory, h, f); else this.armory.chest.push(f);
    return true;
  }
}
