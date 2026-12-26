# Images privées (version actuelle de Tiny Swords)

La version actuelle de Tiny Swords (Pixel Frog) peut être utilisée et modifiée dans le jeu, mais pas
redistribuée. Elle ne va donc pas dans ce dépôt public : elle vit dans un dépôt **privé**,
`Kaijounin/la-tour-images`, que la publication va chercher toute seule.

## Mise en place (une seule fois)
1. **Créer le dépôt privé** : sur GitHub, « New repository », nom `la-tour-images`, cocher **Private**.
2. **Y mettre les images** : le contenu fourni (dossier `public/assets/private/` avec `manifest.json`
   et `units/`), soit par « Add file → Upload files », soit en le donnant à Claude.
3. **Créer une clé de lecture** : GitHub → photo de profil → Settings → Developer settings →
   Personal access tokens → **Fine-grained tokens** → « Generate new token ».
   - Repository access : *Only select repositories* → `la-tour-images`
   - Permissions → Repository permissions → **Contents : Read-only**
   - Durée : au choix (1 an par exemple). Copier la clé affichée (elle ne sera plus montrée).
4. **La donner au dépôt public** : `La-Tour-des-ages-brises` → Settings → Secrets and variables →
   Actions → « New repository secret » → nom **`IMAGES_TOKEN`**, valeur : la clé.
5. **Relancer la publication** : onglet Actions → « Publier le jeu » → « Run workflow ».

## Fonctionnement
- À chaque publication, si `IMAGES_TOKEN` existe, les images privées sont copiées dans le site.
- Le jeu lit `assets/private/manifest.json` : s'il est là, ces images remplacent celles de l'ancienne
  version (par exemple le Moine pour la Prêtresse, le Lancier pour le Gardien). Sinon, rien ne change.
- En local (`npm run jouer`), sans le dépôt privé, le jeu utilise seulement les images libres.
- Le dossier `public/assets/private/` est ignoré par git : impossible de le publier par erreur ici.

## Ajouter des personnages
`python3 tools/assets/build_private.py "<dossier Tiny Swords (Free Pack)>" "<copie du dépôt privé>" "<dossier Enemy Pack>" "<dossier Modern_Exteriors_32x32>" "<dossier 1_Interiors/32x32>" "<dossier Gothicvania/Characters>"`

Le 4e dossier est **Modern Exteriors** de LimeZu (acheté) : la ville d'Hautefaille de l'étage 2
(bâtiments, décors, sol), écrits dans `city/` et la rubrique `city` du manifeste. Licence : pas de
redistribution, crédit obligatoire (fait dans l'écran Crédits). Pour ne refaire que la ville :
`python3 tools/assets/build_city.py "<dossier Modern_Exteriors_32x32>" "<copie du dépôt privé>"`.
Les 5e et 6e dossiers vont ensemble : **Modern Interiors** de LimeZu (acheté, même licence) pour les
salles du Musée d'Histoire et de la Tour Ombretech (`arena/`, rubrique `arena`), les robots de la Tour (dossiers **Warped** et **TinyRPG** de la même Legacy Collection, CC0, retrouvés depuis le dossier Gothicvania), et les personnages **Gothicvania** de la Legacy
Collection d'ansimuz (CC0) pour les Échappés (`units/`). Les plans des salles sont dans `src/data/arenas.ts`.
Le plan de la ville est dans `src/data/monde2.json`, produit par `python3 tools/maps/hautefaille.py`.

Le 3e dossier est le **Tiny Swords Enemy Pack** (acheté) : golems, troll, poissons-bombes, moustiques,
lézards, chamans maudits, tortue géante et hydre du Gardien. Il ne doit, lui non plus, jamais aller dans le dépôt public.
fabrique les planches et le `manifest.json` (rubrique `kinds` : quel combattant prend quelle image).
