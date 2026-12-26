// Étapes du tutoriel (Mannequin d'entraînement), adaptées des Arènes d'Ombrebois.
// `done` reçoit l'état du tutoriel ; `hl` désigne un élément de l'interface à faire briller.

export interface TutoState {
  hero: { x: number; y: number };
  /** Monstres encore vivants, par type. */
  alive: Record<string, boolean>;
  /** Choses faites : hoverBouf, fire, slash, potion, endturn, turn2. */
  f: Record<string, boolean>;
}

export interface TutoStep {
  t: string;
  /** Bouton « Suivant » (étape d'explication). */
  next?: boolean;
  /** Case à atteindre, marquée ⭐. */
  cell?: { x: number; y: number };
  /** Monstre à désigner. */
  mob?: string;
  /** Élément de l'interface à faire briller (sélecteur CSS). */
  hl?: string;
  done?: (s: TutoState) => boolean;
}

export const TUTO_STAR = { x: 5, y: 6 };

export const TUTO_STEPS: TutoStep[] = [
  { t: 'Bienvenue ! Ce tutoriel vous apprend les bases en un seul combat contre 2 monstres. Il ne compte pas dans votre historique.', next: true },
  { t: '<b>La caméra</b> : molette ou touches + et − pour zoomer, touches <b>R</b> et <b>T</b> pour faire pivoter la carte. Essayez, puis cliquez Suivant.', next: true },
  { t: 'Votre <b>énergie ⚡</b> (en bas, à gauche des sorts) sert à tout : <b>1 ⚡ par case</b> parcourue, et chaque sort coûte le nombre indiqué sous son nom. Vous avez 8 ⚡ par tour, à dépenser comme vous voulez.', next: true, hl: '.pips' },
  { t: 'Déplacez-vous sur la case marquée <b>⭐</b> : cliquez dessus. Les cases éclairées sont celles que vous pouvez atteindre, et le coût s\'affiche en rouge sur la barre d\'énergie.', cell: TUTO_STAR, done: s => s.hero.x === TUTO_STAR.x && s.hero.y === TUTO_STAR.y },
  { t: 'Les monstres <b>annoncent leur prochain tour</b> ! Survolez l’<b>Ours 🐻</b> : sa bulle dit où il ira et qui il frappera. Clic droit sur lui pour sa fiche complète.', mob: 'bouf', next: true, done: s => !!s.f.hoverBouf },
  { t: '<b>Attaque à distance</b> : choisissez <b>🔥 Javelot ardent</b> (touche 2), puis cliquez sur le <b>Gobelin dynamiteur 🧨</b>. Les cases bleues montrent la portée. Il faut une <b>ligne de vue</b> dégagée (pas de rocher ni d\'arbre entre vous).', mob: 'arch', hl: '[data-sid="fire"]', done: s => !!s.f.fire },
  { t: 'Votre énergie est presque vide. <b>Terminez votre tour</b> (bouton « Fin du tour » ou touche E). L\'énergie non dépensée, jusqu\'à 2 ⚡, est gardée pour le tour suivant.', hl: '[data-end]', done: s => !!s.f.endturn },
  { t: 'Les monstres jouent… regardez : ils font exactement ce que leurs bulles annonçaient.', done: s => !!s.f.turn2 },
  { t: '<b>Corps à corps</b> : <b>🔱 Coup de lance</b> (touche 1) frappe une case adjacente, et l’ennemi juste derrière. Approchez-vous de l’Ours si besoin, puis frappez-le.', mob: 'bouf', hl: '[data-sid="slash"]', done: s => !!s.f.slash || !s.alive.bouf },
  { t: 'L\'Ours est affaibli : un <b>💀</b> apparaît à côté des monstres sous 40 % de PV. <b>💀 Exécution</b> (touche 5) leur inflige ×2,5 dégâts et vous <b>rend 2 ⚡</b> si elle tue ! (Pas de 💀 ? Frappez encore avec le Coup de lance.)', mob: 'bouf', hl: '[data-sid="exec"]', done: s => !s.alive.bouf },
  { t: '<b>Les objets</b> : la <b>🧪 Potion de soin</b> rend 25 PV pour 1 ⚡. Buvez-la maintenant (cliquez son bouton, puis votre héros). Si vous n\'avez plus d\'énergie, finissez votre tour d\'abord.', hl: '[data-sid="potion"]', done: s => !!s.f.potion },
  { t: 'Dernière étape : <b>achevez le Gobelin dynamiteur</b> ! Astuce : survolez-le pour voir s\'il compte reculer, et gardez de l\'énergie pour le poursuivre.', mob: 'arch', done: s => !s.alive.arch }
];

export const TUTO_RECAP: [string, string][] = [
  ['🏰 Donjons de 10 salles', 'Un combat pour commencer, un boss (ou une élite) en salle 5, le boss final en salle 10. Entre les deux, choisissez votre chemin sur la carte : combats, élites, feux de camp et évènements. La Forêt est idéale pour commencer.'],
  ['🌟 Niveaux', 'Les monstres donnent de l\'XP. À chaque niveau, choisissez une statistique ; tous les 3 niveaux, un nouveau sort propre à votre classe.'],
  ['⚒️ Équipement', 'L\'Armurerie du hameau fabrique l\'équipement avec le butin des donjons. Chaque personnage porte une arme, une armure, une amulette et un anneau 💍. Refabriquer un objet l\'améliore jusqu\'à ★★★.'],
  ['🎒 Consommables', 'Potions, bombes, élixirs : l\'Alchimiste les fabrique avec ce que vous récoltez dehors. Ils apparaissent à côté de vos sorts.'],
  ['⚔️ Compagnons', 'Recrutez ceux qui attendent devant les maisons du hameau : ils gardent leurs niveaux et leur équipement, et l\'IA les joue selon leur posture.']
];
