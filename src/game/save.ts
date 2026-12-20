// Sauvegarde locale (navigateur) du profil et des réglages.
import { parseProfile, type Profile } from '../core';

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
  /** Choix automatiques entre les salles quand l'IA joue toute l'équipe. */
  get autoRooms() { return store.get('tour_autorooms') === '1'; },
  set autoRooms(v: boolean) { store.set('tour_autorooms', v ? '1' : '0'); }
};
