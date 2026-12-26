// Événements des salles « ❓ » : une scène, 2 ou 3 choix, souvent un pari.
// Chaque effet reçoit un contexte : les mêmes fiches servent au navigateur, au serveur et aux tests.
import type { Entity } from '../core/types';
import type { Rng } from '../core/rng';

export interface EventCtx {
  rng: Rng;
  party: Entity[];
  hero: Entity;
  bag: Record<string, number>;
  flags: { revealNext: boolean; pendFaille: boolean };
  gainRes(k: string, n: number): void;
  randRes(): string;
  /** Ajoute un objet au hasard du donjon ; renvoie son nom affichable. */
  addRandomItem(rank: number): string;
  takeCons(n: number): void;
  bagTotal(): number;
  /** Révèle un passif encore inconnu (encyclopédie) ; renvoie son nom, ou null s'ils sont tous connus. */
  revealTrait(): string | null;
}

export interface EventChoice { l: string; d: string; ok?: (c: EventCtx) => boolean; f: (c: EventCtx) => string }
/** dg : évènement propre à ces donjons (les autres donjons ne le tirent jamais, et ces donjons ne tirent que les leurs). */
export interface EventDef { id: string; i: string; t: string; x: string; c: EventChoice[]; dg?: string[] }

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
    pass('« Attendez, vous me laissez là ?! »')] }
];
