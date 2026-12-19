// Hasard de jeu à graine (mulberry32), identique au prototype : deux machines qui partent
// de la même graine et appliquent les mêmes actions obtiennent exactement la même partie.
export class Rng {
  state = 1;
  constructor(seed = 1) { this.seed(seed); }
  seed(n: number) { this.state = (n >>> 0) || 1; }
  /** Nombre dans [0, 1). */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Réel dans [a, b). */
  range(a: number, b: number) { return a + this.next() * (b - a); }
  /** Entier dans [a, b], bornes comprises. */
  int(a: number, b: number) { return Math.floor(a + this.next() * (b - a + 1)); }
  choice<T>(a: readonly T[]): T { return a[(this.next() * a.length) | 0]; }
  /** Mélange en place (Fisher-Yates). */
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) { const j = (this.next() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
