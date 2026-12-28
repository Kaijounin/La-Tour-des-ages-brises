// Écran de forge partagé : forgeron du hameau, forgeron itinérant, et changement d'équipement en donjon.
import * as C from '../core';
import { FUSE_COST, FUSION_ON, ITEMS, RES, modsText } from '../data';
import type { ItemInstance, SlotId } from '../data/types';
import type { Entity } from '../core';
import { esc } from './ui';

const resIcon = (k: string) => RES[k]?.i ?? k;
export const costHtml = (c: Record<string, number>, inv: Record<string, number>) =>
  Object.entries(c).map(([k, v]) => `<span class="${(inv[k] || 0) < v ? 'miss' : ''}">${resIcon(k)} ${v}</span>`).join(' ');

export interface ForgeView {
  forge: C.Forge; party: Entity[];
  title: string; sub: string;
  /** Équipement seul (pas de fabrication ni de fusion). */
  equipOnly?: boolean;
  /** Modèles proposés (tous si absent). */
  offers?: string[];
  /** Bouton de sortie. */
  back: { act: string; label: string };
}

/** Matériaux en texte court : « 🪨 2 · 🌿 1 ». */
const costText = (c: Record<string, number>) => Object.entries(c).map(([k, n]) => `${RES[k]?.i ?? k} ${n}`).join(' · ');

export class ForgeUI {
  hero = 0;
  fuseSel: ItemInstance[] = [];
  /** Objet de la réserve dont on demande le démontage (deuxième appui pour confirmer). */
  salvSel: number | null = null;
  /** Emplacement affiché (filtre des modèles et de la réserve) ; null = tout. */
  slot: SlotId | null = null;

  reset() { this.hero = 0; this.fuseSel = []; this.slot = null; }

  html(v: ForgeView): string {
    const x = v.forge, h = v.party[this.hero] ?? v.party[0], camp = !!v.equipOnly;
    const tabs = v.party.map((p, i) => `<button class="${p === h ? 'on' : ''}" data-act="hero:${i}">${p.emoji} ${esc(p.name)} · niv. ${p.lvl}</button>`).join('');
    const slots = (['arme', 'armure', 'amulette', 'anneau'] as const).map(s => {
      const it = h.equip[s];
      return `<div class="item click${it && this.fuseSel.includes(it) ? ' sel' : ''}${this.slot === s ? ' on' : ''}" data-act="slot:${s}" title="Voir les modèles : ${s}"><span>${it ? it.i : '·'}</span><span class="grow"><b>${it ? esc(C.instName(it)) : `<i>${s} vide</i>`}</b>${it ? `<small>${esc(modsText(it.mods))}</small>` : ''}</span>${it ? `<button class="btn alt" data-act="un:${s}" title="Ranger dans la réserve">Retirer</button>` : ''}${!camp && FUSION_ON && it ? `<button class="btn alt" data-act="fsel:eq:${s}">Fusion</button>` : ''}</div>`;
    }).join('');
    const SL = { arme: '🗡️ Armes', armure: '🛡️ Armures', amulette: '📿 Amulettes', anneau: '💍 Anneaux' } as const, f = this.slot;
    const filt = `<div class="tabs" style="margin:6px 0 0"><button class="${f ? '' : 'on'}" data-act="slot:tout">Tout</button>${(Object.keys(SL) as (keyof typeof SL)[]).map(k => `<button class="${f === k ? 'on' : ''}" data-act="slot:${k}">${SL[k]}</button>`).join('')}</div>`;
    const chest = x.armory.chest.filter(it => !f || it.slot === f).map(it => `<div class="item${this.fuseSel.includes(it) ? ' sel' : ''}"${it.broken ? ' style="opacity:.75"' : ''}><span>${it.i}</span><span class="grow"><b>${esc(C.instName(it))}${it.broken ? ' · 🔧 abîmé' : ''}</b><small>${it.broken ? (v.equipOnly ? 'À réparer à l\'Armurerie du hameau.' : `Réparation : ${costHtml(x.repairCost(it), x.inv)}`) : esc(modsText(it.mods))}</small></span>${it.broken ? (v.equipOnly ? '' : `<button class="btn alt" data-act="rep:${it.uid}" ${x.canPay(x.repairCost(it)) ? '' : 'disabled'}>Réparer</button>`) : `<button class="btn alt" data-act="eq:${it.uid}">Équiper</button>`}${camp || !FUSION_ON ? '' : `<button class="btn alt" data-act="fsel:ch:${it.uid}">Fusion</button>`}${camp || it.away ? '' : this.salvSel === it.uid ? `<button class="btn" style="background:#a3401c" data-act="salv:${it.uid}" title="Démonter : rend ${esc(costText(x.salvageGain(it)))}">♻️ Confirmer (+${costText(x.salvageGain(it))})</button>` : `<button class="btn alt" data-act="salvq:${it.uid}" title="Démonter : rend ${esc(costText(x.salvageGain(it)))}">♻️</button>`}</div>`).join('') || '<p class="sub">Aucun objet en réserve.</p>';
    let html = `<h1>${v.title}</h1><p class="sub">${v.sub}</p>`;
    html += `<div class="res">${Object.entries(x.inv).filter(([, n]) => n > 0).map(([k, n]) => `<span>${resIcon(k)} ${n}</span>`).join('') || 'Aucun matériau de donjon'}</div>`;
    html += `<div class="tabs" style="margin-top:12px">${tabs}</div><div class="list"><h3>Porté · touchez un emplacement pour ses modèles</h3>${slots}${filt}<h3>Réserve${f ? ` · ${SL[f]}` : ''}</h3>${chest}`;
    if (!camp) {
      const okFuse = this.fuseSel.length === 2 && this.fuseSel[0].slot === this.fuseSel[1].slot && x.canPay(FUSE_COST);
      if (FUSION_ON) html += `<h3>Fusion : ${this.fuseSel.length}/2 objets du même emplacement · coût ${costHtml(x.scaled(FUSE_COST), x.inv)}</h3><div class="row"><button class="btn" data-act="fuse" ${okFuse ? '' : 'disabled'}>✦ Fusionner</button></div>`;
      html += `<h3>${v.offers ? 'Modèles proposés' : 'Modèles'} · refabriquer un objet possédé l'améliore</h3>` + (v.offers ?? ITEMS.map(i => i.id)).filter(id => !f || ITEMS.find(i => i.id === id)!.slot === f).map(id => {
        const it = ITEMS.find(i => i.id === id)!, cost = x.craftCost(h, id);
        return `<div class="item"><span>${it.i}</span><span class="grow"><b>${esc(it.n)}</b><small>${esc(it.d)}</small><small>${cost ? costHtml(x.scaled(cost), x.inv) : 'déjà ★★★'}</small></span><button class="btn" data-act="craft:${id}" ${cost && x.canPay(cost) ? '' : 'disabled'}>${C.owned(x.armory, h, id) ? 'Améliorer' : 'Fabriquer'}</button></div>`;
      }).join('');
    }
    return html + `</div><div class="row"><button class="btn" data-default data-back data-act="${v.back.act}">${v.back.label}</button></div>`;
  }

  /**
   * Traite une action de l'écran ; renvoie false si elle ne concerne pas la forge.
   * Avec `send`, la fabrication, l'équipement et la fusion deviennent des actions de jeu
   * (h : rang du héros dans l'équipe, objets désignés par leur numéro) au lieu d'être appliqués ici.
   */
  handle(v: ForgeView, act: string, send?: (a: ForgeAction) => void): boolean {
    const x = v.forge, [a, b, c] = act.split(':'), h = v.party[this.hero] ?? v.party[0];
    const hi = v.party.indexOf(h);
    switch (a) {
      case 'hero': this.hero = +b; this.fuseSel = []; this.salvSel = null; return true;
      case 'salvq': this.salvSel = this.salvSel === +b ? null : +b; return true;
      case 'salv': if (send) send({ t: 'salv', h: hi, uid: +b }); else x.salvage(+b); this.salvSel = null; this.fuseSel = []; return true;
      case 'slot': this.slot = b === 'tout' || this.slot === b ? null : b as 'arme'; return true;
      case 'eq': if (send) send({ t: 'eq', h: hi, uid: +b }); else x.equipFromChest(h, +b); this.fuseSel = []; return true;
      case 'craft': if (send) send({ t: 'craft', h: hi, id: b }); else x.craft(h, b); return true;
      case 'rep': if (send) send({ t: 'rep', h: hi, uid: +b }); else x.repair(+b); return true;
      case 'un': if (send) send({ t: 'un', h: hi, slot: b as 'arme' }); else x.unequipToChest(h, b as 'arme'); this.fuseSel = []; return true;
      case 'fsel': {
        const it = b === 'eq' ? h.equip[c as 'arme'] : x.armory.chest.find(i => i.uid === +c);
        if (it) { const i = this.fuseSel.indexOf(it); if (i >= 0) this.fuseSel.splice(i, 1); else this.fuseSel = [...this.fuseSel.slice(-1), it]; }
        return true;
      }
      case 'fuse':
        if (this.fuseSel.length === 2) {
          if (send) send({ t: 'fuse', h: hi, a: this.fuseSel[0].uid!, b: this.fuseSel[1].uid! });
          else x.fuse(h, this.fuseSel[0], this.fuseSel[1]);
        }
        this.fuseSel = []; return true;
    }
    return false;
  }
}

export type ForgeAction = { t: 'eq'; h: number; uid: number } | { t: 'rep'; h: number; uid: number } | { t: 'un'; h: number; slot: SlotId } | { t: 'craft'; h: number; id: string } | { t: 'fuse'; h: number; a: number; b: number } | { t: 'salv'; h: number; uid: number };

/** Applique une action de forge reçue (objets retrouvés par leur numéro). */
export function applyForge(forge: C.Forge, party: Entity[], a: ForgeAction): boolean {
  const h = party[a.h]; if (!h) return false;
  if (a.t === 'eq') return forge.equipFromChest(h, a.uid);
  if (a.t === 'craft') return forge.craft(h, a.id);
  if (a.t === 'rep') return forge.repair(a.uid);
  if (a.t === 'salv') return forge.salvage(a.uid);
  if (a.t === 'un') return forge.unequipToChest(h, a.slot);
  const find = (uid: number) => Object.values(h.equip).find(i => i?.uid === uid) ?? forge.armory.chest.find(i => i.uid === uid);
  const ia = find(a.a), ib = find(a.b);
  return !!ia && !!ib && forge.fuse(h, ia, ib);
}
