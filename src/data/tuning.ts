// Retouches des sorts du prototype, après l'analyse d'usage (tools/spell_usage.ts) :
// des sorts que l'IA, et souvent le joueur, n'avaient aucune raison de choisir.
import { SPELLS } from './spells.generated';

export const TUNED: Record<string, Partial<(typeof SPELLS)[string]>> = {
  bleed: { dmg: [8, 11], dot: [5, 3], desc: 'Une entaille profonde au contact : 8–11 dégâts, puis la cible saigne 5 PV pendant 3 tours.' },
  flame: { cost: 3 },
  aegis: { shield: [14, 18], desc: "Bouclier de 14–18 PV sur un allié jusqu'à votre prochain tour. Recharge : 2 tours." },
  wall: { cost: 2, shield: [18, 24], desc: "Bouclier de 18–24 PV jusqu'à votre prochain tour. Recharge : 3 tours." },
  couvert: { shield: [14, 18] },
  hawk: { desc: '+2 portée à vos sorts à portée modifiable 🎯 pendant ce tour et le suivant. Recharge : 4 tours.' },
  regen: { hot: 10, desc: "L'allié récupère 10 PV au début de chacun de ses 3 prochains tours." }
};
for (const [id, t] of Object.entries(TUNED)) if (SPELLS[id]) Object.assign(SPELLS[id], t);
