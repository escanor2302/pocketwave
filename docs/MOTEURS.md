# Choix du moteur d’émulation

La PWA utilise **binjgb en WebAssembly**. Ce cœur fournit déjà une interface pour le navigateur, une sortie vidéo et audio, des commandes et deux formats de sauvegarde. Ces éléments permettent de livrer une application statique dont le moteur reste disponible en mode avion. Le choix privilégie la facilité d’intégration et la maîtrise des dépendances. Aucun essai comparatif sur iPhone ne permet de classer ces moteurs par vitesse ou par consommation.

## Comparaison des moteurs

| Moteur | Compatibilité et maturité | Intégration dans Safari | Licence |
| --- | --- | --- | --- |
| [SameBoy](https://github.com/LIJI32/SameBoy#readme) | GB et GBC, horloge temps réel, sauvegardes et [campagne de tests publiée par le projet](https://sameboy.github.io/automation/). Bon candidat si la précision devient prioritaire. | Le cœur C portable nécessite une compilation WebAssembly et une interface avec le navigateur. La version native iOS dépend d’une autre chaîne de déploiement. | [Expat, équivalente à MIT, pour le cœur](https://github.com/LIJI32/SameBoy/blob/master/LICENSE). Les répertoires iOS et HexFiend ont des conditions distinctes. |
| [Gambatte, branche libretro](https://github.com/libretro/gambatte-libretro#readme) | GB et GBC, cœur C++ fondé sur de nombreux tests matériels. Le projet indique que l’interface interne de sa bibliothèque peut changer. | Il faudrait intégrer une cible Web de libretro ou maintenir un pont vers le cœur C++. | [GPL version 2](https://github.com/libretro/gambatte-libretro/blob/master/COPYING). La redistribution du binaire impose notamment de prévoir la fourniture du code source correspondant selon les modalités de la licence. |
| [GameBoy-Online](https://github.com/taisel/GameBoy-Online#readme) | GB et GBC en JavaScript. Le projet a signalé des difficultés historiques avec Safari mobile. Cette observation ancienne ne renseigne pas sur les performances des versions actuelles. | Canvas et audio déjà présents. L’intégration demanderait de réévaluer les anciennes interfaces audio et leur comportement après une suspension iOS. | [MIT, texte inclus dans le README](https://github.com/taisel/GameBoy-Online/blob/master/README.md). |
| [binjgb](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/README.md) | GB et GBC, contrôleurs MBC1, MBC1M, MBC2, MBC3, MBC5, MMM01 et HuC1 annoncés. L’auteur signale des limites en mode couleur et publie ses [résultats de tests](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/test_results.md). | Le dépôt contient déjà le module WebAssembly et le chargeur JavaScript. Les appels du navigateur peuvent être regroupés par image et par bloc audio. | [MIT, Ben Smith, 2016](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/LICENSE). Conserver la notice et le texte de la licence avec la distribution. |

Les résultats publiés par ces projets décrivent leurs propres essais. Ils ne valident ni la PWA, ni un modèle d’iPhone, ni un jeu particulier.

## Architecture retenue

Une application native compilée pour iOS sortirait du cadre de l’installation depuis Safari. Une implémentation en JavaScript pur éviterait la compilation du cœur, mais demanderait de valider à nouveau le coût de la boucle d’émulation et la stabilité de l’audio. Le module WebAssembly déjà publié par binjgb permet de conserver la boucle processeur dans le cœur C et de limiter les échanges avec JavaScript.

La couche Web s’organise autour de responsabilités séparées.

- **Moteur** — L’adaptateur charge le module local, fournit les octets de la cartouche et transmet les commandes. Il avance le processeur selon les cycles écoulés. Le rapport de 4 194 304 cycles par seconde à 70 224 cycles par image donne une cadence théorique de 59,73 images par seconde, indépendante du taux de rafraîchissement de l’écran.
- **Image et son** — Canvas 2D affiche une image de 160 × 144 pixels. Web Audio prend en charge les blocs stéréo. Les interruptions, les changements de vitesse et la reprise du son doivent être vérifiés sur l’appareil cible.
- **Persistance** — IndexedDB garde les fichiers importés et les sauvegardes par jeu. La mémoire de la cartouche et les instantanés du moteur sont des données de nature différente. Le service worker conserve les ressources de l’application dans Cache API, séparément des jeux.
- **Distribution** — Un hébergement statique HTTPS suffit pour l’installation et les mises à jour. Le chargement du cœur ne dépend d’aucun CDN. Une fois les ressources mises en cache, la PWA peut démarrer sans solliciter un serveur de calcul.

## Version épinglée et limites

La révision de référence est [`666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447`](https://github.com/binji/binjgb/tree/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447). Les valeurs ci-dessous identifient les deux fichiers amont de la version 1.1. La version 2.0 emploie la [paire recompilée avec la trace vidéo](HD.md). Toujours mettre à jour les deux fichiers ensemble.

| Fichier amont | Taille | Empreinte SHA-256 du fichier amont |
| --- | ---: | --- |
| [`docs/binjgb.js`](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/docs/binjgb.js) | 13 029 octets | `85a2dd96d3664f380b068b38d0ef56b268fc1687b5cf3687bbd1f8503a012e84` |
| [`docs/binjgb.wasm`](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/docs/binjgb.wasm) | 88 652 octets | `53115a4b2915c71b188923238326816a48567f0a5d87a804ee266bb30602a3a6` |

Le [cœur C](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/src/emulator.c), le [pont Emscripten](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/src/emscripten/wrapper.c) et la [liste des fonctions exportées](https://github.com/binji/binjgb/blob/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447/src/emscripten/exported.json) permettent d’auditer le comportement de cette version.

- Le chargeur crée des vues `BigInt64Array` et `BigUint64Array`. La compatibilité dépend aussi de ces interfaces JavaScript. La taille des fichiers téléchargés ne mesure pas la mémoire consommée en cours de jeu.
- La sauvegarde native contient les octets de RAM de la cartouche à batterie. Les données d’horloge des cartouches équipées d’un minuteur exigent une attention particulière lors d’un transfert entre émulateurs.
- Un instantané sérialise la structure interne du cœur. Sa compatibilité entre versions reste à vérifier avant toute mise à jour. Exporter aussi la sauvegarde native avant de changer de version.
- Le support annoncé d’un contrôleur de cartouche ne garantit pas la compatibilité avec tous ses jeux.
