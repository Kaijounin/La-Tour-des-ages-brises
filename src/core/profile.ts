// Le profil du joueur : tout ce qui est conservé d'une partie à l'autre.
// Héros unique et compagnons (niveaux, choix, équipement), matériaux de donjon, armurerie,
// ressources du monde extérieur, consommables du coffre et points de récolte.
// Données simples (JSON) : la sauvegarde se fait avec `JSON.stringify(profile)`.
import { noteFound, type Codex } from './codex';
import { STAT_CHOICES } from '../data/progression';
import { AUTO_STATS, BAG_MAX, DEFAULT_STANCE, KINDS, NODES, RECRUITS, RESPAWN, SPELL_EVERY, SPELL_POOL, STANCES, STASH_MAX, WCONS, WRES, ORIGINS, START_TRAITS, MARCHAND_START, type Look } from '../data';
import type { ItemInstance, RecruitDef } from '../data/types';
import { makeEntity, type EntityFactory } from './entity';
import { equip, newArmory, type Armory } from './items';
import { replayPicks } from './progression';
import type { Rng } from './rng';
import type { Entity } from './types';

export const PROFILE_VERSION = 2;

/** Un héros conservé entre les expéditions. */
export interface Build {
  rid: string; hero?: boolean; kind: string; name: string; emoji?: string; title?: string;
  trait?: string | null; stance?: string;
  /** Ancien réglage IA/Vous de la Caserne (remplacé par `ia`). */ ctrl?: 'ai' | 'human';
  /** IA du héros, réglée en combat : non, combat, ou combat + améliorations. */ ia?: IaMode;
  lvl: number; xp: number; pend: number; picks: string[]; equip: ItemInstance[];
  /** Apparence du héros du joueur : « adv_m » (aventurier) ou « adv_f » (aventurière), et ses couleurs. */ skin?: string; look?: Look;
  /** Origine choisie à la création (petit bonus permanent). */ origin?: string;
}

export interface Profile {
  v: number;
  started: boolean;
  /** Étage atteint et étage où l'on se trouve. */
  floor: number; cur: number;
  /** Ascension franchie et Gardien vaincu, par étage. */
  asc: Record<number, boolean>; down: Record<number, boolean>;
  roster: Build[];
  /** Héros emmenés en expédition (3 au maximum, le héros en premier). */
  team: string[];
  /** Matériaux de donjon (pour l'équipement) et objets en réserve. */
  inv: Record<string, number>;
  armory: Armory;
  /** Ressources du monde extérieur et consommables du coffre. */
  res: Record<string, number>;
  cons: Record<string, number>;
  /** Heure (ms) à laquelle chaque point de récolte repousse. */
  nodes: Record<string, number>;
  /** Écrans d'aide déjà vus (guide du hameau…). */
  seen?: Record<string, boolean>;
  /** Historique simple pour le tableau des exploits. */
  /** casts : sorts lancés par classe (« classe:sort ») et tours joués par classe (« classe »). */
  stats: { runs: number; wins: number; best: Record<string, number>; casts?: Record<string, number> };
  /** Encyclopédie : ce que l'on a découvert (voir codex.ts). */
  codex?: Codex;
  /** Meilleure Ascension (moins de battements). */
  ascBest?: { t: number; falls: number };
  /** Autel des Échos : tirage en attente, par héros. */
  altar?: Record<string, string[]>;
}

export const TEAM_MAX = 3;

export function emptyProfile(): Profile {
  return {
    v: PROFILE_VERSION, started: false, floor: 1, cur: 1, asc: {}, down: {}, roster: [], team: [], inv: {}, armory: newArmory(),
    res: Object.fromEntries(Object.keys(WRES).map(k => [k, 0])),
    cons: Object.fromEntries(WCONS.map(c => [c.id, c.id === 'potion' ? 2 : 0])),
    nodes: {}, stats: { runs: 0, wins: 0, best: {} }
  };
}

/** Nouvelle aventure : le héros unique, niveau 1. */
export interface HeroChoice { skin?: string; look?: Look; origin?: string; trait?: string }
export function newProfile(name: string, kind: string, c: HeroChoice = {}): Profile {
  const p = emptyProfile();
  p.started = true;
  const o = c.origin ? ORIGINS[c.origin] : undefined;
  const trait = c.trait && (START_TRAITS[kind] || []).includes(c.trait) ? c.trait : 'tenace';
  p.roster = [{ rid: 'hero', hero: true, kind, name: name.trim().slice(0, 16) || 'Sans-Nom', title: o ? o.title[c.skin === 'adv_f' ? 1 : 0] : 'Âme égarée', trait, ia: 'non', lvl: 1, xp: 0, pend: 0, picks: [], equip: [],
    ...(c.skin ? { skin: c.skin } : {}), ...(c.look ? { look: c.look } : {}), ...(o ? { origin: c.origin } : {}) }];
  if (c.origin === 'marchand') for (const [k, n] of Object.entries(MARCHAND_START)) p.inv[k] = (p.inv[k] || 0) + n;
  p.team = ['hero'];
  return p;
}

/** Relit une sauvegarde ; tout champ manquant ou abîmé reprend sa valeur par défaut. */
export function parseProfile(json: string | null): Profile {
  const d = emptyProfile();
  if (!json) return d;
  let o: Partial<Profile>;
  try { o = JSON.parse(json); } catch { return d; }
  if (!o || typeof o !== 'object') return d;
  const p: Profile = {
    ...d, ...o,
    v: PROFILE_VERSION,
    res: { ...d.res, ...(o.res || {}) }, cons: { ...d.cons, ...(o.cons || {}) },
    inv: { ...(o.inv || {}) }, nodes: { ...(o.nodes || {}) }, asc: { ...(o.asc || {}) }, down: { ...(o.down || {}) },
    armory: o.armory && Array.isArray(o.armory.chest) ? o.armory : newArmory(),
    roster: Array.isArray(o.roster) ? o.roster.filter(b => b && KINDS[b.kind]) : [],
    team: Array.isArray(o.team) ? o.team : [],
    stats: { ...d.stats, ...(o.stats || {}) }
  };
  if (p.started && !p.roster.some(b => b.hero)) p.started = false;
  // v1 → v2 : le Musée passe de 5 à 10 salles ; une victoire d'avant (salle 5) compte comme une victoire complète
  if ((o.v ?? 1) < 2 && (p.stats.best.musee ?? 0) >= 5) p.stats.best = { ...p.stats.best, musee: 10 };
  // sauvegardes passées par erreur au-delà du dernier étage (Gardien rouvert à l'étage 2)
  for (const k of Object.keys(p.down)) if (+k >= LAST_FLOOR) delete p.down[+k];
  p.floor = Math.min(p.floor, LAST_FLOOR); p.cur = Math.min(Math.max(1, p.cur), p.floor);
  p.team = p.team.filter(id => p.roster.some(b => b.rid === id)).slice(0, TEAM_MAX);
  if (p.started && !p.team.includes('hero')) p.team.unshift('hero');
  // l'armurerie doit toujours donner des numéros neufs
  const uids = [...p.armory.chest, ...p.roster.flatMap(b => b.equip || [])].map(i => i.uid || 0);
  p.armory.nextUid = Math.max(p.armory.nextUid || 0, ...uids, 0);
  return p;
}

export const rosterGet = (p: Profile, rid: string) => p.roster.find(b => b.rid === rid);
export const heroBuild = (p: Profile) => p.roster.find(b => b.hero)!;

/** Crée le combattant correspondant à un héros sauvegardé (PV pleins). */
export function heroFromBuild(f: EntityFactory, b: Build): Entity {
  const h = makeEntity(f, b.kind, 0, 0, 'hero');
  h.rid = b.rid; h.name = b.name;
  if (b.emoji) h.emoji = b.emoji;
  if (b.skin) h.skin = b.skin;
  if (b.look) h.look = b.look;
  replayPicks(h, b.picks || []);
  h.trait = b.trait ?? (b.hero ? 'tenace' : null);
  h.lvl = b.lvl || 1; h.xp = b.xp || 0; h.pend = b.pend || 0;
  const scratch = newArmory();
  for (const it of b.equip || []) equip(scratch, h, structuredClone(it));
  if (b.origin === 'soldat') h.maxHp += 10;
  if (b.origin === 'erudit') h.openEn = (h.openEn || 0) + 1;
  if (b.origin === 'braconnier') h.range += 1;
  h.hp = h.maxHp;
  h.ia = iaOf(b);
  if (h.ia !== 'non') {
    h.controller = 'ai';
    h.stance = b.stance || DEFAULT_STANCE[b.kind] || 'agressif';
    h.ai = STANCES[h.stance].ai;
  } else h.controller = 'human';
  return h;
}

/** L'équipe d'expédition, dans l'ordre (le héros d'abord). */
export function teamOf(p: Profile, f: EntityFactory): Entity[] {
  const ids = ['hero', ...p.team.filter(id => id !== 'hero')];
  return ids.map(id => rosterGet(p, id)).filter((b): b is Build => !!b).map(b => heroFromBuild(f, b));
}

/** Recopie dans le profil ce que les héros ont gagné (niveau, choix, équipement). */
export function writeBuilds(p: Profile, party: Entity[]) {
  for (const h of party) {
    const b = h.rid ? rosterGet(p, h.rid) : undefined;
    if (!b) continue;
    b.lvl = h.lvl; b.xp = h.xp; b.pend = h.pend; b.picks = (h.picks || []).slice();
    b.equip = structuredClone(Object.values(h.equip).filter((x): x is ItemInstance => !!x));
  }
}

// ------------------------------------------------------------ caserne

/** Choix de progression d'une recrue qui arrive directement à un niveau donné. */
export function autoPicks(kind: string, lvl: number): string[] {
  const picks: string[] = [], known = KINDS[kind].spells.slice();
  let si = 0;
  for (let l = 2; l <= lvl; l++) {
    if (l % SPELL_EVERY === 0) {
      const sp = (SPELL_POOL[kind] || []).find(x => !known.includes(x));
      if (sp) { known.push(sp); picks.push(sp); continue; }
    }
    picks.push(AUTO_STATS[si++ % AUTO_STATS.length]);
  }
  return picks;
}

/** Recrues encore disponibles à l'étage courant. */
export const recruitOffers = (p: Profile): RecruitDef[] => (RECRUITS[p.cur] || []).filter(r => !p.roster.some(b => b.rid === r.rid));
/** Une recrue arrive un niveau sous le héros. */
export const recruitLevel = (p: Profile) => Math.max(1, heroBuild(p).lvl - 1);
export const canAfford = (have: Record<string, number>, cost: Record<string, number>) => Object.entries(cost).every(([k, v]) => (have[k] || 0) >= v);

export function recruit(p: Profile, rid: string): boolean {
  const r = recruitOffers(p).find(x => x.rid === rid);
  if (!r || !canAfford(p.res, r.cost)) return false;
  for (const [k, v] of Object.entries(r.cost)) p.res[k] -= v;
  const lv = recruitLevel(p);
  p.roster.push({ rid: r.rid, kind: r.kind, name: r.name, emoji: r.emoji, title: r.title, trait: r.trait, stance: DEFAULT_STANCE[r.kind], ia: 'tout', lvl: lv, xp: 0, pend: 0, picks: autoPicks(r.kind, lv), equip: [] });
  if (p.team.length < TEAM_MAX) p.team.push(r.rid);
  return true;
}

/** Ajoute ou retire un compagnon de l'équipe (le héros reste toujours). */
export function toggleTeam(p: Profile, rid: string): boolean {
  if (rid === 'hero') return false;
  const i = p.team.indexOf(rid);
  if (i >= 0) { p.team.splice(i, 1); return true; }
  if (p.team.length >= TEAM_MAX || !rosterGet(p, rid)) return false;
  p.team.push(rid); return true;
}

export function cycleStance(p: Profile, rid: string) {
  const b = rosterGet(p, rid); if (!b) return;
  const ks = Object.keys(STANCES);
  b.stance = ks[(ks.indexOf(b.stance || DEFAULT_STANCE[b.kind]) + 1) % ks.length];
}

export type IaMode = 'non' | 'combat' | 'tout';
export const IA_MODES: IaMode[] = ['non', 'combat', 'tout'];
/** Réglage d'IA d'un héros (anciens profils : réglage IA/Vous de la Caserne ; un compagnon IA choisissait aussi ses améliorations). */
export const iaOf = (b: Build): IaMode => b.ia ?? ((b.ctrl ?? (b.hero ? 'human' : 'ai')) === 'ai' ? 'tout' : 'non');
export function setIa(p: Profile, rid: string, mode: IaMode) { const b = rosterGet(p, rid); if (b) { b.ia = mode; delete b.ctrl; } }

// ------------------------------------------------------------ monde extérieur

export const nodeReady = (p: Profile, id: string, now: number) => !p.nodes[id] || p.nodes[id] <= now;

/** Récolte un point ; renvoie la ressource et la quantité, ou null s'il n'a pas repoussé. */
export function harvest(p: Profile, id: string, kind: string, rng: Rng, now: number): { res: string; n: number } | null {
  if (!nodeReady(p, id, now)) return null;
  const N = NODES[kind], n = rng.int(N.amt[0], N.amt[1]);
  p.res[N.res] = (p.res[N.res] || 0) + n;
  p.nodes[id] = now + Math.round(rng.range(RESPAWN[0], RESPAWN[1]));
  return { res: N.res, n };
}

/** Alchimiste : fabrique un consommable avec les ressources du monde. */
export function brew(p: Profile, id: string): boolean {
  const c = WCONS.find(x => x.id === id);
  if (!c || !canAfford(p.res, c.cost) || (p.cons[id] || 0) >= STASH_MAX) return false;
  for (const [k, v] of Object.entries(c.cost)) p.res[k] -= v;
  p.cons[id] = (p.cons[id] || 0) + 1;
  return true;
}

/** Sac proposé par défaut : jusqu'à 3 de chaque consommable du coffre. */
export const defaultBag = (p: Profile) => Object.fromEntries(WCONS.map(c => [c.id, Math.min(BAG_MAX, p.cons[c.id] || 0)]));

/** Retire du coffre ce qui part dans le sac (bornes vérifiées). */
export function packBag(p: Profile, want: Record<string, number>): Record<string, number> {
  const bag: Record<string, number> = {};
  for (const c of WCONS) {
    const n = Math.max(0, Math.min(BAG_MAX, want[c.id] || 0, p.cons[c.id] || 0));
    bag[c.id] = n; p.cons[c.id] = (p.cons[c.id] || 0) - n;
  }
  if (p.roster.find(b => b.hero)?.origin === 'herboriste') bag.potion = (bag.potion || 0) + 1;
  return bag;
}

/** Fin d'expédition : on range ce qui reste du sac et on garde tout ce qui a été gagné. */
export function endExpedition(p: Profile, o: { party: Entity[]; inv: Record<string, number>; armory: Armory; bag: Record<string, number>; dungeon: string; wave: number; won: boolean; found?: Parameters<typeof noteFound>[1]; casts?: Record<string, number> }) {
  writeBuilds(p, o.party);
  if (o.found) noteFound(p, o.found);
  p.inv = { ...o.inv };
  p.armory = structuredClone(o.armory);
  for (const it of p.armory.chest) delete it.away;   // le restaurateur rend toujours l'objet
  let back = 0;
  for (const [k, n] of Object.entries(o.bag)) if (n > 0 && k in p.cons) { p.cons[k] = Math.min(STASH_MAX, p.cons[k] + n); back += n; }
  p.stats.runs++;
  if (o.casts) { const c = (p.stats.casts ??= {}); for (const [k, n] of Object.entries(o.casts)) c[k] = (c[k] || 0) + n; }
  if (o.won) p.stats.wins++;
  p.stats.best[o.dungeon] = Math.max(p.stats.best[o.dungeon] || 0, o.won ? o.wave : o.wave - 1);
  return { back };
}

/** Le Gardien de l'étage est vaincu : on monte. */
export const LAST_FLOOR = 2;
export function floorComplete(p: Profile, fl: number) {
  if (fl >= LAST_FLOOR) return;   // pas encore de Gardien au-delà de l'étage 1
  p.down[fl] = true; p.floor = Math.max(p.floor, fl + 1); p.cur = fl + 1;
}

/** Écho d'âme : un héros temporaire entre dans l'antre du Gardien au niveau 5 (coop, accès direct). */
export function soulEcho(h: Entity) {
  h.lvl = 5;
  const hp = STAT_CHOICES[0], dmg = STAT_CHOICES[1];
  hp.apply(h); dmg.apply(h); hp.apply(h); dmg.apply(h);
  const sp = (SPELL_POOL[h.kind] || []).find(x => !h.spells.includes(x)); if (sp) h.spells.push(sp);
  h.hp = h.maxHp;
}
