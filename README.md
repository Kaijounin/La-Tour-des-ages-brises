# La Tour des Âges brisés

RPG tactique au tour par tour en vue isométrique. Vous êtes mort, le temps s'est fracturé :
montez la tour étage par étage, d'époque en époque, avec votre héros et vos compagnons.

Le prototype jouable complet se trouve dans [`reference/Arenes d Ombrebois.html`](reference/)
(un seul fichier, ouvrable dans un navigateur). Ce dépôt en est la version « projet » :
TypeScript + [Phaser](https://phaser.io) + [Vite](https://vitejs.dev).

## Jouer en ligne (sans rien installer)

**https://kaijounin.github.io/La-Tour-des-ages-brises/**

Le jeu est republié automatiquement à chaque mise à jour de `main` (onglet *Actions* du dépôt : « Publier le jeu »). Les sauvegardes restent dans le navigateur de chaque joueur. Pour la coop en ligne, chacun ouvre l'adresse, l'un clique « Héberger » et donne le code à l'autre.

## Rapports de bug des testeurs

Le bouton 🐞 (en haut à droite) envoie un rapport dans la feuille Google « La Tour des Âges brisés : rapports de bug » via le script `tools/rapports-google-apps-script.js`. Chaque rapport contient la description, l'appareil, la version, les erreurs, les dernières actions et l'état de la partie (colonnes J et suivantes : le JSON complet, découpé en morceaux).

Rejouer une partie signalée : `npx vite-node tools/replay.ts rapport.json` (même graine, mêmes actions).

## Mettre à jour et jouer (une seule commande)

```
npm run jouer
```

Elle se place sur `main` (la dernière version), récupère les nouveautés, installe exactement les bonnes dépendances, puis lance le jeu sur http://localhost:8080.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm install` | Installe les dépendances (une fois) |
| `npm run dev` | Lance le jeu en local avec rechargement automatique |
| `npm test` | Lance les tests des règles (comparaison avec le prototype) |
| `npm run build` | Vérifie les types et prépare la version à mettre en ligne dans `dist/` |
| `npm run extract-data` | Régénère `src/data/*.generated.ts` depuis le prototype |

## Organisation

```text
src/
  core/      règles du jeu, sans aucun affichage (tournent aussi sur un serveur)
    rng.ts         hasard à graine, identique au prototype (coop en ligne)
    grid.ts        grille, coûts de déplacement, chemins, ligne de vue
    entity.ts      création des combattants
    spells.ts      portée, ciblage et zones des sorts
    combat.ts      dégâts et soins (les effets visuels sont des événements)
    items.ts       équipement, rangs ★, fusion
    progression.ts XP, niveaux, choix et reconstruction d'un héros
    rooms.ts       portes à embranchements du donjon
    battle.ts      déroulement d'un combat : tours, effets des sorts, morts, IA, intentions
    room.ts        génération d'une salle : carte, placement, monstres
  data/      contenu du jeu
    *.generated.ts extrait automatiquement du prototype (ne pas modifier à la main)
    progression.ts, events.ts, modtext.ts : contenu qui contient du comportement
    types.ts       forme de chaque donnée
  game/      affichage Phaser
    scenes/Battle.ts  combat jouable : rejoue les événements du moteur
tests/       tests de parité avec le prototype et tests des règles
tools/       lecture du prototype et extraction des données
reference/   prototype HTML d'origine
```

## État de la migration

- [x] Données extraites et typées (sorts, combattants, objets, donjons, salles, monde, compagnons, histoire)
- [x] Règles de base : hasard, grille, chemins, ligne de vue, ciblage, dégâts, soins, équipement, progression, portes
- [x] Tests : chaque règle portée donne exactement les mêmes résultats que le prototype
- [x] Effets des sorts (poussée, attraction, invocation, statuts…) et déroulement des tours
- [x] IA des monstres et des compagnons (intentions, postures), combats simulables de bout en bout
- [x] IA : achever les têtes d'Hydre au feu (corrigé aussi dans le prototype)
- [x] Première scène Phaser : combat jouable salle après salle (formes simples, en attendant les sprites)
- [x] Expédition complète : salles, portes à indices, niveaux, feu de camp, événements, forgeron itinérant, équipement, victoire/défaite
- [x] Caméra : zoom (molette, + −) et rotation (R, T) ; IA sur le héros (P) ; vitesse ×2,5 (V)
- [x] Accueil (Jouer, Paramètres), prologue et création du héros
- [x] Monde extérieur : hameau, récolte avec repousse, Alchimiste, Coffre, Caserne (recrues, équipe, postures), Forgeron, portails et sac d'expédition
- [x] Sauvegarde : niveaux, choix, équipement, matériaux et consommables gardés entre les expéditions
- [x] Combat : ordre des tours, barre d'énergie, consommables, fiches au clic droit, infobulles, icônes d'état, menace, pause, projectiles, décors par donjon
- [x] La Faille : Ascension (plateformes rythmées), Gardien des Âges à 3 formes, voix de l'étage 2, monde Néo-Ombre, faille descendante
- [x] Tutoriel du Mannequin (12 étapes guidées)
- [x] Score, statistiques et analyse des parties, victoire avec mode sans fin, accès direct (classe et donjon)
- [x] Coop locale (même écran) et en ligne (PeerJS, code à 4 caractères, actions validées par l'hôte, empreinte vérifiée), Pigeonnier
- [ ] Sons
- [ ] Sprites

## Commandes en jeu

| Touche | Effet |
|---|---|
| Clic sur une case éclairée | se déplacer |
| 1 à 9, puis clic | lancer un sort (clic droit ou Échap pour annuler) |
| E ou Espace | finir le tour |
| Molette, + et − | zoom |
| R et T | tourner la carte |
| P | l'IA joue aussi votre héros (mode test) |
| V | animations ×2,5 |
| 1 à 9, Entrée, Échap | choisir sur les écrans entre les salles |
| Échap (dans le monde) | retour à l'accueil |
| Échap (en combat) | pause : reprendre, IA, vitesse, abandonner |
| Clic droit (en combat) | fiche du combattant ou de la case (4 fenêtres au plus, déplaçables) |

Coop en ligne : le serveur de mise en relation de PeerJS est utilisé par défaut. Pour un serveur à vous : `?peerhost=…&peerport=…&peerpath=/`.

Les réglages du mode test (IA sur le héros, vitesse, choix automatiques entre les salles) et l'accès direct aux donjons sont dans ⚙️ Paramètres.

## Images (pixel art)

Les décors, héros et monstres viennent de packs libres (voir `public/assets/CREDITS.md` et l'écran
Paramètres → Crédits). Les planches de `public/assets/` sont fabriquées par
`python3 tools/assets/build_sprites.py` (Pillow), qui réduit, recolore et cerne les monstres Flare pour
les accorder au style Tiny Tactics. Pour donner une image à un monstre : l'ajouter dans ce script, puis
dans `KIND_SPRITE` (`src/game/sprites.ts`). Les monstres sans image gardent leur émoji.

## Éditeur de carte

La carte de l'étage 1 se modifie sans programmer avec **editeur.html** (lien dans les paramètres du jeu). Mode d'emploi : [docs/EDITEUR.md](docs/EDITEUR.md).
