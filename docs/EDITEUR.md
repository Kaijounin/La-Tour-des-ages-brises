# Éditeur de carte

Page : **editeur.html** sur le site publié (https://kaijounin.github.io/La-Tour-des-ages-brises/editeur.html),
ou bouton « 🗺️ Éditeur de carte » dans les paramètres du jeu.

Il modifie la carte de l'étage 1 (Terres d'Ombrebois), enregistrée dans `src/data/monde1.json` :

- **Terrain** : herbe, chemin, eau, marais, flaque de poison, arbre, arbre mort, rocher (pinceau 1×1 à 3×3).
- **Relief** : sol (0), plateau (1), haut plateau (2). Une falaise se dessine sous chaque bord sud d'un plateau
  et on ne peut pas la traverser. Pour monter, posez un **Escalier** (outil de terrain) au pied de la falaise,
  juste au sud du plateau. Les bords est, ouest et nord d'un plateau se franchissent seulement par un escalier.
- **Lieux** : Alchimiste, Forgeron, Caserne, Coffre, Tableau des exploits, Autel des Échos, Mannequin, Pigeonnier,
  portails de la Forêt et du Marais, la Faille, maisons (6 modèles). Ils occupent une case et bloquent le passage.
  Les lieux uniques se déplacent au lieu d'être dupliqués.
- **Récoltes** : herbes, champignons, fleurs, bois, eau (une source d'eau peut être posée dans une mare).
- **Décor** : villageois, animaux, buissons, enclos, panneaux… posés n'importe où, sans bloquer le passage.
  Un personnage « qui se promène » suit un trajet point par point et fait des allers-retours.
- **Départ du héros** 🚩.

Les **vérifications** (à droite) signalent ce qui empêcherait de jouer : lieu manquant, lieu inaccessible
depuis le départ, deux objets sur la même case.

## Essayer puis rendre officiel

1. **▶ Tester dans le jeu** : la carte est gardée dans ce navigateur seulement et le jeu s'ouvre avec.
   Un bandeau « 🧪 Carte d'essai » le rappelle sur la carte ; « revenir à l'officielle » l'annule.
2. **💾 Télécharger** : enregistre `monde1.json`.
3. Pour la rendre officielle pour tout le monde : sur GitHub, ouvrir `src/data/`, « Add file → Upload files »,
   déposer `monde1.json` (il remplace l'ancien), puis « Commit changes ». Le site se met à jour tout seul.

Le travail en cours est gardé automatiquement dans le navigateur (on peut fermer la page et revenir).
« 📄 Carte officielle » recharge la carte publiée ; « 📂 Importer » ouvre un fichier `monde1.json`.

Les villageois, cochons, buissons animés et maisons de couleur viennent des images privées :
ils n'apparaissent dans l'éditeur que sur le site publié.
