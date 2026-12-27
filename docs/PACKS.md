# Graphismes et packs locaux

## Comparer les modes

1. Ouvrez un jeu dans Pocketwave, puis **Réglages → Graphismes**. La partie se met en pause et un aperçu de la scène s’affiche.
2. Choisissez **Normal** pour retrouver l’image du jeu en 160 × 144. Choisissez **HD** pour essayer les remplacements intégrés. Choisissez **HD personnalisé** pour afficher les ressources de vos packs cochés.
3. En HD, sélectionnez une résolution de sortie. L’échelle change le nombre de pixels disponibles pour les dessins. La géométrie des cartes, la vitesse logique et les commandes restent celles du jeu.
4. Fermez la fenêtre avec la croix. Une partie en cours reprend, une partie déjà en pause reste en pause.

| Échelle | Dimensions |
| --- | --- |
| Native | 160 × 144 |
| ×2 | 320 × 288 |
| ×3 | 480 × 432 |
| ×4 | 640 × 576 |

Une netteté de 100 % garde les texels francs. Réduisez-la pour atténuer les écarts entre pixels voisins des textures. La correction des couleurs agit sur les remplacements. La qualité des effets et les ombres concernent les dessins intégrés qui en tiennent compte. Une ombre déjà dessinée dans un fichier importé fait partie de son image. En cas de ralentissement, commencez par ×2 ou l’économie de batterie. L’application peut abaisser la résolution effective pour maintenir la fluidité. La taille indiquée dans l’aperçu permet de la contrôler.

Les préférences et la liste des packs dépendent de l’empreinte SHA-256 exacte de chaque ROM. Les éditions restent indépendantes sur le même appareil. La suppression d’un jeu retire aussi ses packs. Conservez une copie des fichiers importants dans Fichiers. Une suppression des données du site ou une purge du stockage peut vider la bibliothèque locale.

## Essayer la démonstration

Dans **Jaune Enhanced FR 1.1**, ouvrez **Réglages → Graphismes → Packs graphiques**. Touchez **Ajouter la démo Crépuscule**, puis cochez **Les sept horizons · Crépuscule**. Lancez ou reprenez un combat où le sol et l’horizon sont visibles. Comparez **Normal**, **HD** et **HD personnalisé**. La démo vise les décors de combat des sept environnements. En exploration, l’absence de correspondance avec ces tuiles est normale.

La démo est fabriquée sur l’appareil avec les motifs originaux du projet et les identifiants lus dans la copie locale vérifiée. Le téléchargement d’une ROM ou d’une archive distante n’est jamais nécessaire. Utilisez **Exporter** pour conserver le pack local dans Fichiers.

## Gérer une collection

- **Importer un pack** ouvre le sélecteur de fichiers de l’appareil. Choisissez une archive `.pwhd`. La compatibilité et l’intégrité sont vérifiées avant installation. Un nouvel import reste décoché.
- Chaque fiche affiche le nom, la version, la taille, le nombre de tuiles, un échantillon et les empreintes. Cochez la fiche pour activer le mode personnalisé. Les coches sont mémorisées même en revenant au mode Normal ou HD intégré.
- Les flèches changent la priorité. La première règle compatible de la première fiche cochée l’emporte. Les autres fiches peuvent compléter les zones manquantes. En l’absence de remplacement, Pocketwave garde la ressource native. Les packs personnalisés remplacent la sélection intégrée.
- Pour désactiver toutes les modifications immédiatement, choisissez **Normal**. Pour retirer un seul pack, décochez sa fiche ou touchez **Supprimer**. Si vous décochez le dernier pack actif en mode personnalisé, le rendu repasse au mode Normal.
- Si un fichier ne s’ouvre pas, vérifiez l’extension, l’édition de la ROM et la taille. Si une archive enregistrée est endommagée, supprimez-la de ce jeu et importez une copie intacte. Une somme de contrôle détecte une altération accidentelle. Elle ne certifie ni l’auteur ni les droits associés au dessin.

## Créer un pack sur ordinateur

Le programme `scripts/pack.mjs` fonctionne avec Node.js 22.12 ou ultérieur. Il utilise les modules intégrés à Node.js. Les outils de dessin restent au choix du créateur.

1. Affichez la scène visée. Au besoin activez HD, fermez les réglages pendant quelques images puis revenez dans Graphismes.
2. Sous **Créer un pack**, touchez **Exporter les tuiles en JSON**. Gardez cette référence en local. Les identifiants sont réversibles et peuvent contenir des motifs du jeu. Utilisez uniquement des ressources et des références que vous êtes autorisé à employer. Placez vos essais dans un dossier privé ignoré par Git, par exemple `dist`.
3. Depuis la racine du dépôt, initialisez un atelier dans un nouveau dossier.

```sh
node scripts/pack.mjs init dist/scene.json dist/atelier 4
```

Le dernier argument choisit l’échelle de dessin (2, 3 ou 4). L’atelier contient les fichiers suivants.

| Fichier | Utilisation |
| --- | --- |
| `reference.png` | Aperçu en niveaux de gris des tuiles d’origine dans l’ordre du manifeste. À conserver en privé. |
| `textures.png` | Planche transparente de mêmes dimensions. Dessinez ici vos créations originales. |
| `manifest.json` | Nom, version, ROM compatibles, échelle et ordre des tuiles. |

4. Dessinez sur la planche transparente sans changer sa taille ni décaler les cases. Laissez les emplacements inutilisés entièrement transparents. La grille utilise 16 colonnes au maximum, remplies ligne par ligne sans marge. À l’échelle 4, chaque case mesure 32 × 32 pixels. Exportez en PNG RGBA 8 bits par canal non entrelacé. Gardez la référence sur un calque invisible à l’export.
5. Modifiez le nom et la version du manifeste puis construisez une archive. Le programme refuse de remplacer un fichier existant et ignore les cases totalement transparentes.

```sh
node scripts/pack.mjs build dist/atelier dist/mon-pack.pwhd
node scripts/pack.mjs check dist/mon-pack.pwhd
```

La commande `check` accepte en dernier argument une empreinte de ROM en hexadécimal pour contrôler la compatibilité. Transférez ensuite le fichier `.pwhd` dans Fichiers et importez-le dans Pocketwave. Ne publiez aucun fichier contenant des motifs extraits sans autorisation.

## Format PWHD version 1

L’archive est une suite d’octets sans compression, chemins, dossiers, scripts, URL ni références externes. Le lecteur ne décompresse rien et n’extrait aucun fichier. Les archives ZIP sont refusées.

| Position | Longueur | Contenu |
| --- | ---: | --- |
| 0 | 4 | ASCII `PWHD` |
| 4 | 1 | Version binaire 1 |
| 5 | 3 | Réservé, trois zéros |
| 8 | 4 | Taille N du manifeste UTF-8 en octets, entier non signé petit-boutiste |
| 12 | N | JSON compact sans BOM, sérialisé par `JSON.stringify` |
| 12 + N | variable | Blocs RGBA contigus dans l’ordre de `tiles` |
| Fin − 32 | 32 | SHA-256 binaire de tous les octets précédents |

Exemple synthétique de manifeste binaire, présenté ici avec indentation pour la lecture.

```json
{
  "name": "Aube",
  "version": "1.0",
  "roms": ["abcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcd"],
  "tiles": [
    { "layer": "bg", "key": "f001f001f001f001f001f001f001f001", "scale": 3, "bank": 1, "index": 300, "palette": 4 }
  ]
}
```

Le nom et la version occupent au maximum 48 et 16 unités UTF-16. Les caractères de contrôle et séparateurs de chemin sont interdits. La liste `roms` contient de 1 à 32 empreintes SHA-256 distinctes en hexadécimal minuscule. Chaque tuile a sa propre échelle dans l’archive. Le programme de création utilise une seule échelle pour la planche de travail. Pour assembler directement un ensemble d’échelles, utilisez `await buildPack({ name, version, roms, resources })` du module `public/js/hd/TexturePackManager.js`. Chaque objet de `resources` fournit les champs d’une tuile et un champ `rgba` de type `Uint8Array`.

- `layer` est obligatoire. `bg` désigne le fond, `win` la fenêtre matérielle et `obj` les objets OAM. Un personnage peut être composé de nombreuses tuiles. Un portrait de combat peut utiliser le fond ou la fenêtre.
- `key` représente exactement les 16 octets bruts d’une tuile 8 × 8 en 2 bits par pixel, dans l’ordre de la VRAM avant retournement. Chaque octet est représenté par deux chiffres hexadécimaux minuscules. Ne sélectionnez jamais une ressource à partir de la seule couleur d’écran.
- `bank` (0 ou 1), `index` (0 à 383) et `palette` (0 à 7) sont facultatifs. Une contrainte omise accepte toute valeur de ce champ. Placez les règles précises avant les plus générales. Deux règles de même identité exacte sont interdites dans un pack.
- `scale` vaut 2, 3 ou 4. Chaque bloc contient exactement `(8 × scale)² × 4` octets, en lignes de gauche à droite et de haut en bas, canaux rouge, vert, bleu, alpha sur 8 bits, sans prémultiplication. L’alpha de la texture de fond révèle la tuile native. Sur un objet, il révèle le fond résolu. Les retournements et les priorités sont ceux du jeu. Les remplacements restent dans les pixels attribués à chaque couche par le moteur.
- Pour couvrir plusieurs poses ou phases d’une animation, capturez les références de chaque étape et créez les tuiles correspondantes. Les autres poses conservent leur aspect d’origine. Un dessin RGBA importé est fixe, il ne déduit pas de nouvelles couleurs des changements internes de la palette.

### Limites appliquées avant utilisation

| Portée | Limites |
| --- | --- |
| Archive | 12 Mio, manifeste de 512 Kio maximum, de 1 à 4 096 tuiles |
| Jeu | 24 packs et 48 Mio |
| Packs cochés par jeu | 16 Mio et 8 192 tuiles |

Le catalogue des packs et leurs aperçus réduits restent séparés des archives dans IndexedDB. Seules les archives cochées sont lues pour activer le mode personnalisé. Les importations et suppressions écrivent l’index et le contenu dans la même transaction. Les champs inconnus, les identités dupliquées et les octets manquants ou excédentaires sont refusés. Une évolution incompatible nécessitera une autre version binaire.
