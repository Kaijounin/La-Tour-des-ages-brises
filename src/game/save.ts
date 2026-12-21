// Sauvegarde locale (navigateur) du profil et des réglages.
import { parseProfile, type GameRec, type Profile } from '../core';

const KEY = 'tour_profile';
const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* stockage indisponible */ } }
};

let current: Profile | null = null;

export function profile(): Profile { return (current ??= parseProfile(store.get(KEY))); }
export function saveProfile(p: Profile = profile()) { current = p; store.set(KEY, JSON.stringify(p)); }
export function wipeProfile() { current = null; store.set(KEY, null); }

/** Réglages (mode test). */
export const settings = {
  get autoHero() { return store.get('tour_autohero') === '1'; },
  set autoHero(v: boolean) { store.set('tour_autohero', v ? '1' : '0'); },
  get fast() { return store.get('tour_fast') === '1'; },
  set fast(v: boolean) { store.set('tour_fast', v ? '1' : '0'); },
  /** Vue du plateau : de dessus (Tiny Swords) ou isométrique. */
  get view(): 'top' | 'iso' { return store.get('tour_view') === 'iso' ? 'iso' : 'top'; },
  set view(v: 'top' | 'iso') { store.set('tour_view', v); },
  /** Effets d'ambiance animés (brume, particules) : 'auto' les coupe si l'appareil peine. */
  get fx(): 'auto' | 'on' | 'off' { const v = store.get('tour_fx'); return v === 'on' || v === 'off' ? v : 'auto'; },
  set fx(v: 'auto' | 'on' | 'off') { store.set('tour_fx', v); },
  /** Choix automatiques entre les salles quand l'IA joue toute l'équipe. */
  get autoRooms() { return store.get('tour_autorooms') === '1'; },
  set autoRooms(v: boolean) { store.set('tour_autorooms', v ? '1' : '0'); }
};

// ------------------------------------------------------------ parties enregistrées et meilleur score

const REC_KEY = 'tour_records';
export function records(): GameRec[] { try { return JSON.parse(store.get(REC_KEY) || '[]'); } catch { return []; } }
export function addRecord(r: GameRec) { const all = records(); all.push(r); while (all.length > 40) all.shift(); store.set(REC_KEY, JSON.stringify(all)); }
export function clearRecords() { store.set(REC_KEY, null); }
export function bestScore() { return +(store.get('tour_best') || 0); }
export function submitScore(n: number) { const b = Math.max(bestScore(), n); store.set('tour_best', String(b)); return b; }
