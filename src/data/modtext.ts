// Texte lisible des bonus d'équipement (« +15 % de dégâts »).
import type { Mods } from './types';

const pct = (v: number) => Math.round(v * 100);
export const MODTXT: Record<string, (v: number) => string> = {
  dmg: v => `+${pct(v)} % de dégâts`, crit: v => `+${pct(v)} % de critique`, hp: v => `+${v} PV max`,
  en: v => `+${v} ⚡ par tour`, res: v => `+${v} ⚡ de réserve`, range: v => `+${v} portée aux sorts 🎯`,
  steal: v => `vol de vie ${pct(v)} %`, ward: v => `bouclier de ${v} PV chaque tour`, heal: v => `+${pct(v)} % de soins`,
  mudproof: () => 'ignore la boue et les flaques', dr: v => `−${pct(v)} % de dégâts subis`,
  regen: v => `+${v} PV au début de chaque tour`, bleedChance: v => `${pct(v)} % de chances de faire saigner`,
  critMul: v => `critiques ×${String(+(1.5 + v).toFixed(2)).replace('.', ',')}`,
  flatRed: v => `−${v} dégâts sur chaque coup subi`, critEn: v => `un critique rend ${v} ⚡`,
  critHeal: v => `un critique vous soigne de ${v} PV`, mudEn: v => `+${v} ⚡ si vous commencez votre tour dans la boue`,
  shieldOnHeal: v => `vos soins ajoutent un bouclier de ${v}`,
  ini: v => `+${v} initiative`, thorns: v => `renvoie ${v} dégâts à qui vous frappe au contact`,
  finisher: v => `+${pct(v)} % de dégâts sur une cible sous la moitié de ses PV`,
  openEn: v => `+${v} ⚡ au premier tour de chaque combat`
};

export const modsText = (m: Mods) =>
  Object.entries(m).filter(([, v]) => v).map(([k, v]) => (MODTXT[k] ? MODTXT[k](v) : k)).join(', ');
