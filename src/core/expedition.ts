// Une expédition : la suite des salles d'un donjon, avec les portes à choisir,
// les montées de niveau, et les salles spéciales (feu de camp, événement, forgeron itinérant).
// Sans affichage : la scène lit `phase` et appelle les méthodes correspondantes.
import { ITEMS, ROOMS_DEFAULT, DUNGEONS, EVENTS, type EventDef, type EventCtx, type ItemInstance, TRAITS } from '../data';
import { Battle, type BattleEvent } from './battle';
import { Forge } from './forge';
import type { EntityFactory } from './entity';
import { makeInst, newArmory, owned, upgradeInst, type Armory, instName } from './items';
import { applyPick, levelOptions, type LevelOption } from './progression';
import type { Rng } from './rng';
import { createRoom } from './room';
import { linkRows, makeRows, type Door, type DungeonMap, type RoomType } from './rooms';
import type { Entity } from './types';

export type Phase = 'battle' | 'levelup' | 'doors' | 'fire' | 'event' | 'smith' | 'won' | 'lost';
export type { Cost } from './forge';

export interface FireOption { id: 'rest' | 'up' | 'loot'; label: string; desc: string; hero?: Entity; item?: ItemInstance }

export interface ExpeditionOptions {
  rng: Rng; factory: EntityFactory; dungeon: string; party: Entity[];
  rooms?: number; armory?: Armory; inv?: Record<string, number>; bag?: Record<string, number>;
  /** Reçoit chaque événement de combat (pour l'affichage). */
  emit?: (ev: BattleEvent) => void;
  /** Appelé quand une salle de combat est prête, avant le premier tour (pour l'affichage). */
  onRoom?: (b: Battle) => void;
  /** Héros persistants : les monstres gagnent des niveaux face à une équipe en avance. */
  scaleToParty?: boolean;
  /** Passifs déjà connus (encyclopédie) : le spectre en révèle un autre. */
  knownTraits?: string[];
}

export class Expedition extends Forge {
  rng: Rng; factory: EntityFactory; dungeon: string; party: Entity[]; rooms: number;
  bag: Record<string, number>;
  wave = 0; phase: Phase = 'doors';
  /** Mode sans fin (après la victoire) et victoire déjà obtenue. */
  endless = false; victory = false;
  scaleToParty = false; roomType: RoomType = 'combat';
  doors: Door[] = []; battle: Battle | null = null;
  /** Carte du donjon (une rangée par salle) et salle occupée dans la rangée en cours. */
  map: DungeonMap = []; pos = 0;
  /** Salle choisie dans chaque rangée (le chemin parcouru). */
  path: number[] = [];
  /** Rangée de chaque porte proposée (indice dans la rangée suivante de la carte). */
  doorIdx: number[] = [];
  flags = { revealNext: false, pendFaille: false };
  event: EventDef | null = null; roomResult: string | null = null;
  /** Forgeron itinérant : modèles proposés et multiplicateur de prix. */
  offers: string[] = [];
  /** Gains de la dernière salle (affichage). */
  lastLoot: Record<string, number> = {};
  /** Salles traversées : numéro et type de porte choisie. */
  history: { wave: number; type: RoomType; event?: string }[] = [];
  private faille = false;
  /** Découvertes de l'expédition, pour l'encyclopédie : monstres croisés et abattus, événements, passifs révélés. */
  found = { met: {} as Record<string, true>, kills: {} as Record<string, number>, events: {} as Record<string, true>, traits: {} as Record<string, true> };
  private knownTraits: string[] = [];
  private emit?: (ev: BattleEvent) => void;
  private onRoom?: (b: Battle) => void;

  constructor(o: ExpeditionOptions) {
    super(o.armory ?? newArmory(), o.inv ?? {});
    this.rng = o.rng; this.factory = o.factory; this.dungeon = o.dungeon; this.party = o.party;
    this.rooms = o.rooms ?? DUNGEONS[o.dungeon].rooms ?? ROOMS_DEFAULT;
    this.bag = o.bag ?? {};
    this.emit = o.emit; this.onRoom = o.onRoom; this.scaleToParty = !!o.scaleToParty; this.knownTraits = o.knownTraits ?? [];
  }

  gain(k: string, n: number) { this.inv[k] = (this.inv[k] || 0) + n; this.lastLoot[k] = (this.lastLoot[k] || 0) + n; }
  private randRes() { return this.rng.choice(DUNGEONS[this.dungeon].res); }
  private dungeonItems() { return ITEMS.filter(it => Object.keys(it.cost).every(k => DUNGEONS[this.dungeon].res.includes(k))); }

  /** Première salle : un combat, sans porte à choisir. */
  start() {
    if (this.rooms > 1) this.map = makeRows(this.rng, 1, this.rooms, this.rooms, !!DUNGEONS[this.dungeon].arenas);
    this.pos = 0; this.path = [0];
    this.enterRoom('combat');
  }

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
    else {
      // donjons qui ont leurs propres évènements : uniquement les leurs, sans repasser deux fois par le même
      const own = EVENTS.filter(e => e.dg?.includes(this.dungeon)), pool = own.length ? own : EVENTS.filter(e => !e.dg);
      const fresh = own.length ? pool.filter(e => !this.history.some(h => h.event === e.id)) : pool;   // étage 1 : tirage inchangé (parité avec le prototype)
      this.event = this.rng.choice(fresh.length ? fresh : pool); this.found.events[this.event.id] = true; this.phase = 'event';
      this.history[this.history.length - 1].event = this.event.id;
    }
  }

  private startBattle() {
    const { board, order } = createRoom({
      rng: this.rng, factory: this.factory, dungeon: this.dungeon, wave: this.wave, party: this.party,
      rooms: this.rooms, hpMul: this.flags.pendFaille ? 1.4 : 1, elite: this.roomType === 'elite', endless: this.endless,
      levelBonus: this.scaleToParty ? partyLevelBonus(this.party, this.wave) : 0
    });
    this.faille = this.flags.pendFaille; this.flags.pendFaille = false;
    for (const e of board.ents) if (e.team === 'mob') this.found.met[e.kind] = true;
    const emit = (ev: BattleEvent) => {
      if (ev.type === 'kill' && ev.e.team === 'mob') this.found.kills[ev.e.kind] = (this.found.kills[ev.e.kind] || 0) + 1;
      if ((ev.type === 'summon' || ev.type === 'morph') ) { const e = ev.type === 'summon' ? ev.e : ev.to; if (e.team === 'mob') this.found.met[e.kind] = true; }
      this.emit?.(ev);
    };
    this.battle = new Battle({ board, order, rng: this.rng, factory: this.factory, party: this.party, wave: this.wave, bag: this.bag, emit });
    this.phase = 'battle';
    this.onRoom?.(this.battle);
    this.battle.begin();
    this.afterBattleStep();
  }

  /** À appeler après chaque action humaine en combat : passe à la suite si le combat est fini. */
  afterBattleStep() {
    const b = this.battle;
    if (!b || this.phase !== 'battle') return;
    // combat sans fin entre IA (aucun humain à attendre) : l'équipe est épuisée
    if (b.result === 'play' && b.exhausted) { b.result = 'lost'; this.emit?.({ type: 'end', result: 'lost' }); }
    if (b.result === 'play') return;
    if (b.result === 'lost') { this.phase = 'lost'; return; }
    for (const [k, n] of Object.entries(b.loot)) this.gain(k, n);
    if (this.roomType === 'elite') {
      const it = this.rng.choice(this.dungeonItems());
      this.armory.chest.push(makeInst(this.armory, it.id, 2));
      this.gain('cristal', 1); this.gain(this.randRes(), 3);
    }
    if (this.faille) { for (let i = 0; i < 6; i++) this.gain(this.randRes(), 1); this.faille = false; }
    this.roomType = 'combat';
    // bonus de fin de salle : une gemme seulement après un boss (salle 5, 10… ou dernière salle)
    if (this.wave % 5 === 0 || this.wave === this.rooms) { this.gain('pierre', 2); this.gain('cristal', 1); }
    this.nextStep();
  }

  /** Après une salle : niveaux en attente, puis victoire ou portes. */
  private nextStep() {
    if (this.party.some(h => h.pend > 0)) { this.phase = 'levelup'; return; }
    if (this.wave >= this.rooms && !this.endless) { this.phase = 'won'; this.victory = true; return; }
    // mode sans fin : la carte se prolonge de 5 salles à la fois
    if (this.wave >= this.map.length) {
      const more = makeRows(this.rng, this.wave + 1, this.wave + 5, this.rooms, !!DUNGEONS[this.dungeon].arenas);
      if (this.map.length) { const last = this.map[this.map.length - 1]; linkRows(this.rng, last, more[0]); }
      this.map.push(...more);
    }
    const here = this.map[this.wave - 1]?.[this.pos], row = this.map[this.wave];
    this.doorIdx = here ? here.next : row.map((_, k) => k);
    this.doors = this.doorIdx.map(k => ({ type: row[k].type, hint: '', reveal: true }));
    this.flags.revealNext = false;
    this.phase = 'doors';
  }

  /** Après la victoire : on continue, salle après salle, avec des monstres de plus en plus forts. */
  continueEndless() {
    if (this.phase !== 'won') return false;
    this.endless = true;
    this.nextStep();
    return true;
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
    this.pos = this.doorIdx[i]; this.path[this.wave] = this.pos;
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
      bagTotal: () => Object.values(this.bag).reduce((a, b) => a + b, 0),
      revealTrait: () => {
        const k = Object.keys(TRAITS).find(t => !this.knownTraits.includes(t) && !this.found.traits[t]);
        if (!k) return null;
        this.found.traits[k] = true; return TRAITS[k].n;
      }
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
}

/**
 * Niveaux bonus des monstres face à une équipe sauvegardée en avance sur la salle.
 * Volontairement doux : revenir plus fort doit rester payant.
 */
export function partyLevelBonus(party: Entity[], wave: number) {
  const avg = party.reduce((a, h) => a + h.lvl, 0) / party.length;
  return Math.floor(Math.max(0, avg - wave - 3) / 3);
}
