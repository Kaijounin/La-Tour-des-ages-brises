// Événements des salles « ❓ » : une scène, 2 ou 3 choix, souvent un pari.
// Chaque effet reçoit un contexte : les mêmes fiches servent au navigateur, au serveur et aux tests.
import type { Entity } from '../core/types';
import type { Rng } from '../core/rng';
import { TRAITS } from './companions.generated';
import { SPELLS } from './spells.generated';
import type { ItemInstance, SlotId } from './types';

export interface EventCtx {
  rng: Rng;
  party: Entity[];
  hero: Entity;
  bag: Record<string, number>;
  flags: { revealNext: boolean; pendFaille: boolean; bossCurse?: boolean; wolves?: boolean; winded?: boolean;
    /** Embuscade : en quittant l'évènement, la salle devient un combat d'élite contre ces monstres. */ ambush?: string[]; ambushHp?: number };
  /** Ressources de l'expédition. */
  inv: Record<string, number>;
  /** L'objet porté à cet emplacement est abîmé (rangé dans la réserve, à réparer à l'Armurerie) ; renvoie son nom. */
  breakWorn(h: Entity, slot: SlotId): string;
  /** Un objet de la réserve est abîmé ; renvoie son nom. */
  breakChest(it: ItemInstance): string;
  /** Équipe directement un objet du donjon pour cet emplacement ; renvoie son nom. */
  giveItem(h: Entity, slot: SlotId, rank: number): string;
  /** Confie l'objet porté au restaurateur (rendu à la fin, amélioré d'un rang en cas de victoire). */
  holdWorn(h: Entity, slot: SlotId): string;
  gainRes(k: string, n: number): void;
  randRes(): string;
  /** Ajoute un objet au hasard du donjon ; renvoie son nom affichable. */
  addRandomItem(rank: number): string;
  takeCons(n: number): void;
  bagTotal(): number;
  /** Révèle un passif encore inconnu (encyclopédie) ; renvoie son nom, ou null s'ils sont tous connus. */
  revealTrait(): string | null;
}

/** Ce que le joueur désigne avant de valider un choix : un héros, un objet porté, ou un objet de la réserve. */
export interface EventPick { h: Entity; slot?: SlotId; item?: ItemInstance }
export interface EventChoice {
  l: string; d: string; ok?: (c: EventCtx) => boolean; f: (c: EventCtx, p: EventPick) => string;
  /** Le choix demande de désigner un héros ('hero'), un objet porté ('worn') ou un objet de la réserve ('chest'). */
  pick?: 'hero' | 'worn' | 'chest';
  /** Filtre : emplacements acceptés ('worn'), ou héros acceptés. */
  slots?: SlotId[]; heroOk?: (h: Entity) => boolean;
}
/** dg : évènement propre à ces donjons ; any : commun à tous les donjons ; ni l'un ni l'autre : évènements de l'étage 1. */
export interface EventDef { id: string; i: string; t: string; x: string; c: EventChoice[]; dg?: string[]; any?: boolean }

const pass = (msg: string): EventChoice => ({ l: 'Passer son chemin', d: 'Rien ne se passe.', f: () => msg });

export const EVENTS: EventDef[] = [
  { id: 'autel', i: '🗿', t: "L'autel fêlé", x: 'Un autel couvert de runes suinte une lueur rouge. Une voix propose un marché : un peu de votre vie, contre de la force.', c: [
    { l: 'Sacrifier', d: "Toute l'équipe : −15 % de PV max et +20 % de dégâts jusqu'à la fin de l'expédition.",
      f: c => { for (const h of c.party) { h.maxHp = Math.round(h.maxHp * 0.85); h.hp = Math.min(h.hp, h.maxHp); h.dmgMul *= 1.2; } return 'La force afflue dans vos bras. Le froid aussi.'; } },
    pass("Vous vous éloignez. La lueur s'éteint derrière vous.")] },
  { id: 'marchand', i: '🎭', t: 'Le marchand louche', x: "Un homme encapuchonné ouvre son manteau : des objets brillent à l'intérieur. « Deux de tes fioles, et tu choisis… enfin, je choisis pour toi. »", c: [
    { l: 'Échanger 2 consommables', d: 'Contre un objet ★★ au hasard, déposé dans le coffre.', ok: c => c.bagTotal() >= 2,
      f: c => { c.takeCons(2); return `Il vous tend ${c.addRandomItem(2)}, puis disparaît.`; } },
    { l: 'Refuser', d: 'Il hausse les épaules.', f: () => "« Tant pis pour toi. » Il s'efface dans l'ombre." }] },
  { id: 'fontaine', i: '⛲', t: 'La fontaine trouble', x: 'Une eau sombre clapote dans une vasque ancienne. Elle sent… presque bon.', c: [
    { l: 'Boire', d: "Une chance sur deux : soin complet de l'équipe. Sinon, chacun perd 15 % de ses PV.",
      f: c => {
        if (c.rng.next() < 0.5) { for (const h of c.party) if (h.alive) h.hp = h.maxHp; return 'Une eau pure et glacée. Toutes vos blessures se referment.'; }
        for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.15));
        return 'Elle était croupie. Votre ventre se tord.';
      } },
    { l: 'Remplir une fiole', d: '+1 🧪 potion dans le sac.', f: c => { c.bag.potion = (c.bag.potion || 0) + 1; return 'Vous bouchez la fiole. On verra plus tard.'; } },
    pass('Vous laissez la fontaine à ses secrets.')] },
  { id: 'blesse', i: '🩹', t: 'Le voyageur blessé', x: 'Un voyageur est adossé au mur, une flèche dans la jambe. Il serre contre lui une carte griffonnée.', c: [
    { l: 'Le soigner', d: 'Coûte une 🧪 potion (sinon 10 PV à votre héros). Il vous donne ce qu\'il a : 1 💎 et 2 matériaux.',
      f: c => {
        if ((c.bag.potion || 0) > 0) c.bag.potion -= 1; else c.hero.hp = Math.max(1, c.hero.hp - 10);
        c.gainRes('cristal', 1); c.gainRes(c.randRes(), 1); c.gainRes(c.randRes(), 1);
        return "« Merci… Prenez ça, je n'irai pas plus loin. »";
      } },
    { l: 'Fouiller ses affaires', d: '+3 matériaux… mais il pourrait vous maudire (30 %).',
      f: c => {
        for (let i = 0; i < 3; i++) c.gainRes(c.randRes(), 1);
        if (c.rng.next() < 0.3) { for (const h of c.party) { h.maxHp = Math.round(h.maxHp * 0.9); h.hp = Math.min(h.hp, h.maxHp); } return "Il ouvre les yeux. « Soyez maudits ! » Toute l'équipe : −10 % de PV max."; }
        return "Il ne s'est pas réveillé. Vous empochez ce que vous trouvez.";
      } },
    pass('Vous passez. Il ne vous regarde même pas.')] },
  { id: 'faille', i: '🌀', t: 'Une faille temporelle', x: "L'air se déchire. De l'autre côté, des silhouettes qui n'ont rien à faire ici, dans une lumière qui n'est pas d'ici.", c: [
    { l: 'Traverser', d: 'La prochaine salle de combat : monstres +40 % de PV, mais 6 matériaux en plus.',
      f: c => { c.flags.pendFaille = true; return 'Vous sentez le temps se tordre autour de vous. La prochaine salle sera… différente.'; } },
    pass('La faille se referme dans un bruit de verre brisé.')] },
  { id: 'coffre', i: '🧰', t: 'Le coffre scellé', x: "Un coffre bardé de fer, couvert de mécanismes. Certains ont l'air… piégés.", c: [
    { l: "L'ouvrir", d: "65 % : un objet ★ et 4 matériaux. 35 % : un piège, 12 dégâts à toute l'équipe.",
      f: c => {
        if (c.rng.next() < 0.65) { const name = c.addRandomItem(1); for (let i = 0; i < 4; i++) c.gainRes(c.randRes(), 1); return `Clic. Le couvercle s'ouvre : ${name} et des matériaux.`; }
        for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - 12);
        return "Clac ! Des lames jaillissent. Toute l'équipe : −12 PV.";
      } },
    pass('Certains coffres doivent rester fermés.')] },
  { id: 'stele', i: '🪦', t: 'La stèle des échos', x: 'Une pierre dressée murmure avec la voix de ceux qui sont passés avant vous. Un éclat de lumière tremble dans une fissure.', c: [
    { l: "Arracher l'éclat", d: "Toute l'équipe perd 20 % de ses PV max. +1 ✨ Éclat d'écho.",
      f: c => { for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.2)); c.gainRes('eclat', 1); return "La pierre hurle. L'éclat est froid dans votre main."; } },
    pass('Les murmures s\'éteignent derrière vous.')] },
  { id: 'spectre', i: '👻', t: 'Le spectre du vétéran', x: "Un guerrier translucide vous barre la route. « J'ai connu bien des combats. Écoute-moi… ou prouve ta valeur. »", c: [
    { l: "L'écouter", d: 'Il vous révèle un passif encore inconnu (encyclopédie).',
      f: c => { const n = c.revealTrait(); return n ? `Il vous parle longtemps d'une manière de se battre que vous ne connaissiez pas : « ${n} ». Elle est notée dans l'encyclopédie.` : 'Il vous parle longtemps… mais vous connaissez déjà tout ce qu\'il raconte.'; } },
    { l: 'Le défier', d: "Votre héros le plus solide perd 30 % de ses PV max. +1 ✨ Éclat d'écho.",
      f: c => { const h = c.party.filter(x => x.alive).sort((a, b) => b.hp - a.hp)[0]; if (h) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.3)); c.gainRes('eclat', 1); return "Le spectre s'incline et se dissout, laissant un éclat de lumière."; } },
    pass('Il vous regarde partir sans un mot.')] },

  // ---------------------------------------------------------------- Musée d'Histoire
  { id: 'vitrine', dg: ['musee'], i: '🗝️', t: 'La vitrine entrouverte', x: "Une vitrine dont la serrure a sauté. Sous la poussière, des objets d'une autre époque… et une étiquette : « NE PAS TOUCHER : pièce maudite ».", c: [
    { l: 'Fouiller la vitrine', d: "Un objet ★★ au hasard dans le coffre. 35 % de risque : toute l'équipe perd 10 % de PV max.",
      f: c => { const it = c.addRandomItem(2); if (c.rng.next() < 0.35) { for (const h of c.party) { h.maxHp = Math.round(h.maxHp * 0.9); h.hp = Math.min(h.hp, h.maxHp); } return `Vous prenez ${it}. Un froid glacial vous traverse : la malédiction était sérieuse (−10 % de PV max).`; } return `Vous prenez ${it}. Rien ne se passe… cette fois.`; } },
    { l: "Lire l'étiquette jusqu'au bout", d: '+2 matériaux du musée, sans risque.', f: c => { c.gainRes(c.randRes(), 1); c.gainRes(c.randRes(), 1); return "En dessous, en tout petit : « …sauf les vieux tiroirs ». Vous y trouvez de quoi forger."; } },
    pass('Vous laissez la pièce maudite à sa vitrine.')] },
  { id: 'gardien_nuit', dg: ['musee'], i: '🔦', t: 'Le gardien de nuit', x: "Un vieux gardien s'est barricadé dans sa loge avec une trousse de secours. « Ils sont partout ! Vous auriez quelque chose à manger ? Je n'ai pas quitté ma loge depuis trois jours. »", c: [
    { l: 'Partager vos provisions', d: "Coûte 1 consommable du sac. Il soigne toute l'équipe (50 % de PV max).", ok: c => c.bagTotal() >= 1,
      f: c => { c.takeCons(1); for (const h of c.party) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.5)); return '« Merci ! » Il vous panse avec des gestes de vieux soldat.'; } },
    { l: 'Lui demander sa trousse', d: '+1 🧪 potion et +1 🧴 antidote dans le sac.', f: c => { c.bag.potion = (c.bag.potion || 0) + 1; c.bag.antidote = (c.bag.antidote || 0) + 1; return "« Prenez, j'en ai plein. » Il vous tend de quoi vous soigner."; } },
    pass('« Fermez la porte en partant ! »')] },
  { id: 'audioguide', dg: ['musee'], i: '🎧', t: "L'audioguide abandonné", x: "Un audioguide grésille sur un banc. Une voix enregistrée raconte encore l'histoire des pièces… y compris de celles qui rôdent dans les couloirs.", c: [
    { l: "L'écouter en entier", d: 'Il vous révèle un passif encore inconnu (encyclopédie).',
      f: c => { const n = c.revealTrait(); return n ? `La voix décrit une technique ancienne : « ${n} ». Elle est notée dans l'encyclopédie.` : 'Vous connaissez déjà toutes ses histoires.'; } },
    { l: 'Le démonter', d: '+1 💎 cristal et +1 matériau.', f: c => { c.gainRes('cristal', 1); c.gainRes(c.randRes(), 1); return 'Quelques composants utiles, et le silence.'; } },
    pass('La voix continue de parler pour personne.')] },

  // ---------------------------------------------------------------- Tour Ombretech
  { id: 'cafe', dg: ['ombretech'], i: '☕', t: 'Le distributeur de café', x: "Au milieu du chaos, un distributeur de boissons clignote, intact. « BOISSON OFFERTE AUX EMPLOYÉS DU MOIS ».", c: [
    { l: 'Un expresso bien serré', d: "+1 ⚗️ fiole d'énergie dans le sac.", f: c => { c.bag.vial = (c.bag.vial || 0) + 1; return 'Vous mettez le gobelet de côté. Ça réveillerait un mort.'; } },
    { l: 'Une tisane pour tout le monde', d: "Toute l'équipe récupère 30 % de ses PV max.", f: c => { for (const h of c.party) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.3)); return 'Une pause bien méritée.'; } },
    { l: 'Secouer la machine', d: "Une chance sur deux : +2 🧪 potions. Sinon, l'alarme : le prochain combat sera renforcé (+40 % PV).",
      f: c => { if (c.rng.next() < 0.5) { c.bag.potion = (c.bag.potion || 0) + 2; return 'Deux canettes tombent. Jackpot !'; } c.flags.pendFaille = true; return "Une sirène hurle : « VANDALISME DÉTECTÉ ». La sécurité arrive en renfort."; } }] },
  { id: 'terminal', dg: ['ombretech'], i: '💻', t: 'Le terminal à pirater', x: "Un terminal de sécurité est resté allumé. L'écran affiche : « ACCÈS ADMINISTRATEUR ? (O/N) ».", c: [
    { l: 'Pirater le terminal', d: "60 % : un objet ★★★ dans le coffre. 40 % : alarme, le prochain combat sera renforcé (+40 % PV).",
      f: c => { if (c.rng.next() < 0.6) return `Accès accordé. Vous commandez au magasin de la tour : ${c.addRandomItem(3)}.`; c.flags.pendFaille = true; return 'ACCÈS REFUSÉ. Les tourelles de l\'étage suivant se mettent en alerte.'; } },
    { l: 'Télécharger les plans', d: '+2 matériaux et +1 💎.', f: c => { c.gainRes(c.randRes(), 1); c.gainRes(c.randRes(), 1); c.gainRes('cristal', 1); return 'Les plans des étages contiennent aussi l\'inventaire du magasin. Vous vous servez.'; } },
    pass("Vous tapez « N ». L'écran s'éteint.")] },
  { id: 'stagiaire', dg: ['ombretech'], i: '🧑‍💼', t: 'Le stagiaire perdu', x: "Un stagiaire est caché sous un bureau, son badge à la main. « Je devais juste apporter le courrier au 5e… »", c: [
    { l: 'Le raccompagner à l\'ascenseur', d: 'Votre héros le plus solide perd 20 % de ses PV max. Le stagiaire vous donne son badge : 3 matériaux et 1 ✨.',
      f: c => { const h = c.party.filter(x => x.alive).sort((a, b) => b.hp - a.hp)[0]; if (h) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.2)); for (let i = 0; i < 3; i++) c.gainRes(c.randRes(), 1); c.gainRes('eclat', 1); return "Vous couvrez sa fuite sous les tirs. « Merci ! Gardez mon badge, je démissionne. »"; } },
    { l: 'Lui confier une potion', d: "Coûte 1 consommable. Il vous révèle un passif encore inconnu (encyclopédie).", ok: c => c.bagTotal() >= 1,
      f: c => { c.takeCons(1); const n = c.revealTrait(); return n ? `Reconnaissant, il vous montre la formation de sécurité de la tour : « ${n} ».` : 'Il vous remercie, mais ne vous apprend rien de neuf.'; } },
    pass('« Attendez, vous me laissez là ?! »')] },
  // ---------------------------------------------------------------- communs à tous les donjons : des échanges
  { id: 'colporteur', any: true, i: '🧳', t: 'Le colporteur troqueur', x: "Un colporteur couvert de sacoches vous barre la route. « Belle arme… Je vous l'échange contre une des miennes ? Sans regarder, c'est plus drôle. »", c: [
    { l: "Échanger l'arme d'un héros", d: "Choisissez le héros : son arme part (abîmée, à réparer à l'Armurerie) et il reçoit une arme ★★ du donjon au hasard.", pick: 'worn', slots: ['arme'],
      f: (c, p) => { const old = c.breakWorn(p.h, 'arme'); const neu = c.giveItem(p.h, 'arme', 2); return `${p.h.name} laisse ${old} et repart avec ${neu}.`; } },
    { l: 'Lui vendre une potion', d: '−1 🧪 potion, +2 matériaux.', ok: c => (c.bag.potion || 0) >= 1,
      f: c => { c.bag.potion--; c.gainRes(c.randRes(), 1); c.gainRes(c.randRes(), 1); return '« Une vraie, en plus ! » Il vous paie en nature.'; } },
    pass('« Tant pis pour vous ! »')] },
  { id: 'brasier', any: true, i: '🔥', t: 'Le brasier des offrandes', x: "Un feu bleu brûle sans bois au milieu de la salle. Une inscription : « Nourris-moi, je te rendrai la pareille ».", c: [
    { l: "Jeter un objet de la réserve", d: "Choisissez l'objet (il ressort abîmé, à réparer). Toute l'équipe récupère 40 % de ses PV.", pick: 'chest',
      f: (c, p) => { const n = c.breakChest(p.item!); for (const h of c.party) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.4)); return `Les flammes avalent ${n} et vous réchauffent jusqu'aux os.`; } },
    { l: 'Jeter un objet porté', d: "Choisissez l'objet (abîmé, à réparer). Son porteur gagne +10 % de dégâts jusqu'à la fin de l'expédition, et un passif inconnu est révélé.", pick: 'worn',
      f: (c, p) => { const n = c.breakWorn(p.h, p.slot!); p.h.dmgMul *= 1.1; const t = c.revealTrait(); return `${n} se tord dans le feu. ${p.h.name} sent une force nouvelle.${t ? ` Dans les cendres, un nom : « ${t} ».` : ''}`; } },
    pass('Le feu crépite, déçu.')] },
  { id: 'pacte', any: true, i: '🩸', t: 'Le pacte de sang', x: "Une silhouette encapuchonnée tend un parchemin et une plume. « Une signature, une goutte de sang… et vous aurez ce que vous méritez. »", c: [
    { l: 'Signer de son sang', d: "Choisissez le héros : −20 % de PV max jusqu'à la fin de l'expédition. Un objet ★★★ du donjon dans la réserve.", pick: 'hero',
      f: (c, p) => { p.h.maxHp = Math.round(p.h.maxHp * 0.8); p.h.hp = Math.min(p.h.hp, p.h.maxHp); return `${p.h.name} signe. Le parchemin brûle, et laisse ${c.addRandomItem(3)}.`; } },
    { l: "Signer tous ensemble", d: "Toute l'équipe : −1 initiative jusqu'à la fin de l'expédition. +2 💎.",
      f: c => { for (const h of c.party) h.ini = (h.ini || 0) - 1; c.gainRes('cristal', 2); return 'Vos mains tremblent un peu. Deux gemmes roulent à vos pieds.'; } },
    pass('« Vous reviendrez. Ils reviennent tous. »')] },
  { id: 'des', any: true, i: '🎲', t: 'Le joueur de dés', x: "Un vieil homme secoue des dés en os sur une caisse retournée. « On joue ? Je ne prends que les potions. »", c: [
    { l: 'Miser 1 potion', d: "Une chance sur deux : vous repartez avec 3 🧪. Sinon, elle est perdue.", ok: c => (c.bag.potion || 0) >= 1,
      f: c => { c.bag.potion--; if (c.rng.next() < 0.5) { c.bag.potion += 3; return 'Double six ! Il vous paie en grommelant : +3 potions.'; } return 'Perdu. Il range votre potion avec un sourire.'; } },
    { l: 'Miser 2 potions', d: 'Une chance sur trois : un objet ★★★ du donjon. Sinon, elles sont perdues.', ok: c => (c.bag.potion || 0) >= 2,
      f: c => { c.bag.potion -= 2; if (c.rng.next() < 1 / 3) return `Gagné ! Il vous tend à contrecœur ${c.addRandomItem(3)}.`; return 'Les dés roulent… perdu. « Revenez quand vous voulez ! »'; } },
    pass('« Froussards ! »')] },
  { id: 'alchimiste', any: true, i: '🧪', t: "L'alchimiste fou", x: "Une femme aux sourcils brûlés agite deux fioles fumantes. « Buvez ! C'est expérimental, mais presque sûr ! »", c: [
    { l: 'Fiole verte', d: "Choisissez le héros : −2 initiative, +10 PV max, jusqu'à la fin de l'expédition.", pick: 'hero',
      f: (_c, p) => { p.h.ini = (p.h.ini || 0) - 2; p.h.maxHp += 10; p.h.hp += 10; return `${p.h.name} se sent lourd… mais solide comme un roc.`; } },
    { l: 'Fiole jaune', d: "Choisissez le héros : −10 PV max, mais +1 ⚡ au premier tour de chaque combat, jusqu'à la fin de l'expédition.", pick: 'hero', heroOk: h => h.maxHp > 20,
      f: (_c, p) => { p.h.maxHp -= 10; p.h.hp = Math.min(p.h.hp, p.h.maxHp); p.h.openEn = (p.h.openEn || 0) + 1; return `${p.h.name} a les mains qui crépitent d'énergie.`; } },
    pass('« Vous ne savez pas ce que vous ratez ! »')] },
  { id: 'puits', any: true, i: '🕳️', t: 'Le puits aux souhaits', x: "Un puits sans fond. On entend tinter, tout en bas, les offrandes de ceux qui sont passés avant vous.", c: [
    { l: 'Jeter 3 💎', d: "Toute l'équipe est soignée entièrement.", ok: c => (c.inv.cristal || 0) >= 3,
      f: c => { c.inv.cristal -= 3; for (const h of c.party) if (h.alive) h.hp = h.maxHp; return 'Une lumière douce remonte du puits. Toutes les blessures se referment.'; } },
    { l: 'Y jeter un objet porté', d: "Choisissez l'objet (abîmé, à réparer). +4 matériaux et +1 💎 remontent avec le seau.", pick: 'worn',
      f: (c, p) => { const n = c.breakWorn(p.h, p.slot!); for (let i = 0; i < 4; i++) c.gainRes(c.randRes(), 1); c.gainRes('cristal', 1); return `${n} disparaît dans le noir. Le seau remonte plein.`; } },
    pass('Vous gardez vos souhaits pour vous.')] },
  { id: 'balance', any: true, i: '⚖️', t: 'La balance du juge', x: "Une balance de bronze, haute comme un homme. Deux plateaux : « Prudence » et « Audace ».", c: [
    { l: 'Charger la Prudence', d: "Toute l'équipe : −15 % de dégâts, mais un bouclier de 10 PV au début de chaque combat. Jusqu'à la fin de l'expédition.",
      f: c => { for (const h of c.party) { h.dmgMul *= 0.85; h.startShield = (h.startShield || 0) + 10; } return 'Vos coups sont plus mesurés, vos gardes plus solides.'; } },
    { l: "Charger l'Audace", d: "Toute l'équipe : +15 % de dégâts, mais −10 % de PV max. Jusqu'à la fin de l'expédition.",
      f: c => { for (const h of c.party) { h.dmgMul *= 1.15; h.maxHp = Math.round(h.maxHp * 0.9); h.hp = Math.min(h.hp, h.maxHp); } return 'Le sang vous monte à la tête. En avant !'; } },
    pass("Vous laissez la balance à l'équilibre.")] },
  { id: 'voleurs', any: true, i: '🐀', t: 'Les voleurs dans la nuit', x: "Pendant une halte, des ombres fouillent vos sacs. Elles détalent en vous voyant… avec vos affaires.", c: [
    { l: 'Les laisser filer', d: '−2 consommables du sac.', f: c => { c.takeCons(2); return 'Tant pis. Vous refaites vos sacs, plus légers.'; } },
    { l: 'Les poursuivre', d: "Le prochain combat sera renforcé (+40 % de PV), mais vous récupérez tout, et un objet ★★ du donjon en plus.",
      f: c => { c.flags.pendFaille = true; return `Vous les rattrapez dans leur repaire : ${c.addRandomItem(2)}. Mais leurs amis ont donné l'alerte…`; } }] },

  // ---------------------------------------------------------------- Forêt d'Ombrebois
  { id: 'champignons', dg: ['foret'], i: '🍄', t: 'Le cercle de champignons', x: "Un cercle parfait de champignons phosphorescents. Une musique sans instrument flotte dans l'air.", c: [
    { l: 'Danser dans le cercle', d: "Choisissez le héros : il oublie un sort au hasard jusqu'à la fin de l'expédition, mais gagne +25 % de dégâts.", pick: 'hero', heroOk: h => h.spells.length > 1,
      f: (c, p) => { const k = c.rng.int(0, p.h.spells.length - 1), sp = p.h.spells.splice(k, 1)[0]; p.h.dmgMul *= 1.25; return `${p.h.name} danse jusqu'à l'aube. Il ne se souvient plus de « ${SPELLS[sp]?.name ?? sp} »… mais ses coups ont une force nouvelle.`; } },
    { l: 'Cueillir les champignons', d: "+3 🌿 herbes. 30 % de risque : toute l'équipe perd 10 % de ses PV.",
      f: c => { c.gainRes('herbe', 3); if (c.rng.next() < 0.3) { for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.1)); return "Vous en goûtez un. Mauvaise idée : tout le monde a l'estomac retourné."; } return 'Une belle récolte.'; } },
    pass('La musique se tait derrière vous.')] },
  { id: 'meute', dg: ['foret'], i: '🐺', t: 'La meute affamée', x: "Des loups maigres vous encerclent, sans attaquer. Ils fixent vos sacs.", c: [
    { l: 'Leur laisser vos potions', d: "Toutes vos 🧪 potions. La meute vous suit et mord les monstres au début du prochain combat (−10 PV chacun).", ok: c => (c.bag.potion || 0) >= 1,
      f: c => { c.bag.potion = 0; c.flags.wolves = true; return 'Ils lapent les fioles, puis se mettent à vous suivre, la queue basse.'; } },
    { l: 'Les effrayer', d: "Toute l'équipe perd 15 % de ses PV dans la bagarre.",
      f: c => { for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.15)); return 'Quelques morsures, et la meute disparaît dans les fougères.'; } }] },

  // ---------------------------------------------------------------- Marais putride
  { id: 'sorciere', dg: ['marais'], i: '🐸', t: 'La sorcière du marais', x: "Une vieille femme pêche des crapauds sur une barque. « Laissez-moi un souvenir, et je vous rendrai service. »", c: [
    { l: 'Lui donner une amulette', d: "Choisissez l'amulette (abîmée, à réparer). Son porteur, s'il n'a pas de passif, en reçoit un au hasard jusqu'à la fin de l'expédition.", pick: 'worn', slots: ['amulette'], heroOk: h => !h.trait,
      f: (c, p) => { const n = c.breakWorn(p.h, 'amulette'); const ks = Object.keys(TRAITS), k = ks[c.rng.int(0, ks.length - 1)]; p.h.trait = k; return `Elle croque ${n} comme un biscuit. ${p.h.name} gagne le passif « ${TRAITS[k].n} ».`; } },
    { l: 'Lui donner 2 potions', d: 'Elle maudit le boss du marais : il commencera avec 20 % de PV en moins.', ok: c => (c.bag.potion || 0) >= 2,
      f: c => { c.bag.potion -= 2; c.flags.bossCurse = true; return 'Elle verse les potions dans un chaudron et prononce un nom. Quelque part, un boss frissonne.'; } },
    pass('« Revenez quand vous aurez du cœur. »')] },
  { id: 'vase', dg: ['marais'], i: '🫧', t: 'La vase qui avale', x: "Quelque chose brille au fond d'une flaque de vase épaisse. Il faudrait plonger le bras jusqu'à l'épaule.", c: [
    { l: 'Plonger le bras', d: "Choisissez l'objet porté qui sera englouti (abîmé, à réparer) : vous ressortez un objet ★★ du donjon pour le même emplacement.", pick: 'worn',
      f: (c, p) => { const old = c.breakWorn(p.h, p.slot!); return `La vase garde ${old}… mais vous arrache ${c.giveItem(p.h, p.slot!, 2)}.`; } },
    { l: 'Contourner la flaque', d: "Un long détour : toute l'équipe aura −1 ⚡ au premier tour du prochain combat.", f: c => { c.flags.winded = true; return 'Vous arrivez essoufflés, mais propres.'; } }] },

  // ---------------------------------------------------------------- Musée d'Histoire
  { id: 'restaurateur', dg: ['musee'], i: '🖼️', t: 'Le restaurateur', x: "Un restaurateur d'œuvres d'art travaille, imperturbable, au milieu du chaos. « Je peux remettre à neuf n'importe quoi. Il me faut juste un peu de temps. »", c: [
    { l: 'Lui confier un objet porté', d: "Choisissez l'objet : vous le perdez pour la fin de l'expédition. Si vous gagnez, il revient amélioré d'un rang ; sinon, il revient tel quel.", pick: 'worn',
      f: (c, p) => `${c.holdWorn(p.h, p.slot!)} reste à l'atelier. « Revenez vivants, surtout. »` },
    { l: 'Lui demander conseil', d: 'Il vous révèle un passif encore inconnu (encyclopédie).', f: c => { const n = c.revealTrait(); return n ? `Il vous montre une gravure ancienne : « ${n} ».` : "Il n'a rien à vous apprendre que vous ne sachiez déjà."; } },
    pass('Il ne lève même pas les yeux.')] },

  // ---------------------------------------------------------------- Tour Ombretech
  { id: 'augmentation', dg: ['ombretech'], i: '🦾', t: "Le labo d'augmentation", x: "Une table d'opération automatique clignote : « PROGRAMME D'AUGMENTATION · VOLONTAIRES BIENVENUS ».", c: [
    { l: 'Greffer un implant', d: "Choisissez le héros : +2 ⚡ max, mais −15 % de PV max, jusqu'à la fin de l'expédition.", pick: 'hero',
      f: (_c, p) => { p.h.maxEn += 2; p.h.maxHp = Math.round(p.h.maxHp * 0.85); p.h.hp = Math.min(p.h.hp, p.h.maxHp); return `${p.h.name} se relève, une lueur bleue au fond des yeux.`; } },
    { l: 'Recycler un objet porté', d: "Choisissez l'objet (abîmé, à réparer) : +2 💎.", pick: 'worn',
      f: (c, p) => { const n = c.breakWorn(p.h, p.slot!); c.gainRes('cristal', 2); return `La machine broie ${n} et recrache deux gemmes.`; } },
    pass('La table se rendort.')] },
  // ------------------------------------------------------------ coffres et Grotte du Minotaure
  { id: 'mimique', any: true, i: '🎁', t: 'Le coffre trop accueillant', x: "Un coffre cerclé de fer trône au milieu de la salle, couvercle entrouvert. Il ne demande qu'à être ouvert. Un peu trop, peut-être. On jurerait l'entendre respirer.", c: [
    { l: 'Ouvrir le coffre', d: "Une chance sur deux : un objet ★★ et 2 💎. Sinon… il mord (combat d'élite contre une Mimique, avec la récompense d'une élite).",
      f: c => {
        if (c.rng.next() < 0.5) { c.gainRes('cristal', 2); return `Le couvercle grince : ${c.addRandomItem(2)} et deux gemmes ! Ce n'était qu'un coffre.`; }
        c.flags.ambush = ['g_mimique']; return 'Le couvercle claque, une langue violette jaillit : le coffre a des dents ! Préparez-vous au combat.';
      } },
    { l: "Le frapper d'abord", d: "Si c'est une Mimique, elle commence le combat à 60 % de ses PV. Si c'est un vrai coffre, le contenu se brise : seulement 3 matériaux.",
      f: c => {
        if (c.rng.next() < 0.5) { for (let k = 0; k < 3; k++) c.gainRes(c.randRes(), 1); return "Craac ! Ce n'était qu'un coffre… Vous récupérez quelques matériaux parmi les débris."; }
        c.flags.ambush = ['g_mimique']; c.flags.ambushHp = 0.6; return 'Le coffre hurle et se dresse sur des pattes griffues ! Vous avez frappé le premier.';
      } },
    pass('Vous contournez le coffre sans le quitter des yeux. Il vous semble entendre un soupir déçu.')] },
  { id: 'eboulement', dg: ['grotte'], i: '🪨', t: "L'éboulement", x: 'La galerie est à moitié effondrée. Un passage étroit reste ouvert sous des blocs qui tiennent à peine.', c: [
    { l: 'Passer en force', d: "Toute l'équipe : −15 % de PV. Dans les gravats : 2 💎.",
      f: c => { for (const h of c.party) if (h.alive) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.15)); c.gainRes('cristal', 2); return 'Quelques pierres vous tombent dessus, mais vous passez, les poches pleines de gemmes.'; } },
    { l: 'Déblayer prudemment', d: 'Épuisant : toute l\'équipe aura −1 ⚡ au premier tour du prochain combat.',
      f: c => { c.flags.winded = true; return 'Vous dégagez le passage pierre par pierre. Les bras vous brûlent.'; } }] },
  { id: 'lac', dg: ['grotte'], i: '💧', t: 'Le lac souterrain', x: "Une eau noire et immobile s'étend sous la voûte. Tout au fond, quelque chose brille.", c: [
    { l: 'Plonger', d: "Choisissez le héros. Une chance sur deux : il remonte un objet ★★. Sinon, l'eau glacée lui coûte 30 % de ses PV.", pick: 'hero',
      f: (c, p) => {
        if (c.rng.next() < 0.5) return `${p.h.name} remonte, à bout de souffle, avec ${c.addRandomItem(2)}.`;
        p.h.hp = Math.max(1, p.h.hp - Math.round(p.h.maxHp * 0.3)); return `${p.h.name} remonte bredouille, transi de froid.`;
      } },
    { l: "Boire et se reposer", d: "Toute l'équipe récupère 25 % de ses PV.",
      f: c => { for (const h of c.party) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.25)); return "L'eau est froide et pure. Vous repartez reposés."; } }] },
  { id: 'epave', dg: ['grotte'], i: '⚓', t: "L'épave des naufrageurs", x: "Une barque éventrée gît dans une crique souterraine, chargée de caisses. Des traces de pas gobelines partout.", c: [
    { l: 'Fouiller les caisses', d: '+4 matériaux. Mais une fois sur trois, les pilleurs reviennent (combat d\'élite contre des gobelins).',
      f: c => {
        for (let k = 0; k < 4; k++) c.gainRes(c.randRes(), 1);
        if (c.rng.next() < 1 / 3) { c.flags.ambush = ['g_lancier', 'g_voleur', 'g_voleur']; return 'Vous remplissez vos sacs… quand des cris éclatent : les naufrageurs sont de retour !'; }
        return 'Vous remplissez vos sacs en silence, et filez avant le retour des propriétaires.';
      } },
    pass('Mieux vaut ne pas traîner ici.')] },
  { id: 'veine', dg: ['grotte'], i: '💎', t: 'La veine de cristal', x: 'Une veine de cristal bleu court le long de la paroi. La roche est dure, mais le filon est riche.', c: [
    { l: 'Miner', d: 'Choisissez le héros : −20 % de ses PV, +3 💎.', pick: 'hero',
      f: (c, p) => { p.h.hp = Math.max(1, p.h.hp - Math.round(p.h.maxHp * 0.2)); c.gainRes('cristal', 3); return `${p.h.name} frappe la roche jusqu'à en avoir mal aux mains. Trois beaux cristaux.`; } },
    pass('Vous laissez la veine aux suivants.')] }
];