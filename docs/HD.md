# Pocketwave HD 2.0

Pour activer le rendu, importer une archive ou préparer un dessin, suivre le [guide des packs](PACKS.md). Le réglage initial est **Normal** pour chaque ROM. Le changement de mode relit la scène en pause, sans nouvelle instance du jeu. Les trois modes utilisent le même cœur et les mêmes appels de sauvegarde.

## Origine des données

La sortie vidéo de binjgb ne contenait que les couleurs finales. Lire les deux banques de VRAM après une image aurait perdu les changements en cours de balayage. Le point de capture retenu est donc `ppu_mode3_synchronize` dans [emulator.c](../source/binjgb/src/emulator.c). Il associe à chaque échantillon le motif réellement lu et sa palette à cet instant. Pour les formats et priorités, voir les chapitres de Pan Docs sur les [données de tuile](https://github.com/gbdev/pandocs/blob/master/src/Tile_Data.md), les [attributs CGB](https://github.com/gbdev/pandocs/blob/master/src/Tile_Maps.md) et les [objets OAM](https://github.com/gbdev/pandocs/blob/master/src/OAM.md).

Le cœur calcule les règles de superposition, le déplacement de la fenêtre, le défilement, la sélection des objets visibles, les moitiés des objets 8 × 16, les retournements et les indices transparents. Le module enregistre la provenance du gagnant et celle du fond avant les objets. Un pack ne reçoit aucun accès à la mémoire. L’importateur accepte des données RGBA et une description stricte, sans script, URL, compression, répertoire ni extraction sur disque.

### Interface entre WebAssembly et JavaScript

`_emulator_trace_video(handle)` alloue à la demande un bloc distinct de `EmulatorState`. Le lecteur démarre cette trace au chargement, même en mode Normal, pour pouvoir inspecter une image déjà en pause. Le mode Normal envoie le tampon d’origine directement au canevas. Si la trace ne peut pas être allouée, le jeu peut continuer en Normal.

| Champ | Représentation |
| --- | --- |
| Génération et nombre d’entrées | Deux entiers non signés de 32 bits |
| Provenance visible puis provenance du fond | Deux plans de 23 040 entiers. Le numéro d’entrée est au-dessus des 8 bits bas. Les bits 7 et 6 indiquent les inversions Y et X. Les six autres donnent les coordonnées Y puis X dans le motif non retourné. |
| Dictionnaire | 2 048 entrées de 36 octets. Identité sur 32 bits, 16 octets de plans binaires et 4 couleurs RGBA. L’identité code l’index physique sur 9 bits, la banque sur 1, la palette sur 3 puis la couche. |
| Cache C interne | Dernière entrée par combinaison de couche, palette et index. Comparaison exacte des plans et couleurs avant réutilisation. |

La case 0 représente une provenance indisponible. Une table pleine conserve les pixels natifs jusqu’à son renouvellement. Le dictionnaire est réinitialisé en début d’image après 1 536 entrées, lors d’un effacement ou d’une lecture d’état. La génération invalide les caches associés. Cette trace occupe 307 208 octets par cœur actif. Elle se libère avec le cœur. Le format d’état reste de 199 608 octets dans les essais de migration.

## Composition

- `HDRenderer` installe les paramètres et le compositeur, redimensionne le canevas sans changer le format 10/9 et gère le retour à `NativeFallbackRenderer`.
- `RenderLayerManager` repère les ressources visibles, y compris derrière les objets. Il réutilise le tampon de sortie et les textures préparées. Pour chaque point modifié, il retourne les sous-pixels dans la direction de lecture réelle. L’alpha d’un objet révèle le fond. Le masque natif reste souverain en dehors des pixels de l’objet.
- `TileReplacementEngine` gère les priorités. Un pack cherche les 16 octets exacts et la couche, puis vérifie les contraintes facultatives. En mode personnalisé, l’absence de règle laisse la ressource native. Le mode intégré utilise les profils SHA-256 de `RomProfileRegistry`, la position de la tuile, sa fonction et, pour les motifs dessinés, une signature du contenu. Une couleur à l’écran ne suffit jamais à choisir une ressource.
- `Artwork` dessine les paysages, les plateformes, les vignettes, une partie des décors, les jauges et les cadres. `BattleScene` produit le fond étendu quand le profil 1.1, le mode de combat et la première tuile d’horizon de la fenêtre concordent. Les effets détaillés activent cette couche. La scène est masquée sous les fenêtres de commande. Les ombres sont stylisées et liées aux appuis.
- `SpriteReplacementEngine` calcule le relief des objets OAM et les contours des portraits locaux. Les deux ensembles de 7 × 7 tuiles en banque 0 sont assemblés par colonnes. Un parcours des zones d’indice zéro depuis les bords différencie l’extérieur et les reflets enclavés. Une évolution de la pose ou de la palette invalide les textures concernées. Les animations, déplacements et variations de palette restent pilotés par le jeu.
- `PaletteManager` prépare les blocs RGBA, la netteté, l’échantillonnage et la correction de couleur. `GraphicsSettings` et `TexturePackManager` conservent les préférences et archives dans le magasin IndexedDB existant, par SHA-256.
- `PerformanceMonitor` examine les fenêtres de 120 présentations. Les raisons de baisser l’échelle d’un cran sont une moyenne supérieure à 7 ms, au moins 24 rendus de plus de 9 ms ou des intervalles tardifs fréquents avec une moyenne supérieure à 2 ms. Le choix enregistré reste intact. Le mode économie limite l’échelle à ×2, simplifie les effets et désactive les ombres facultatives.

Les surfaces sont limitées à 640 × 576. Les textures ne sont calculées qu’à leur première utilisation pour la configuration active. Une image inchangée n’entraîne pas de nouvelle copie vers le canevas. La voie de présentation retenue est Canvas 2D avec tableaux typés. Elle permet de conserver un unique canevas, la prévisualisation et la reprise native sans transfert d’un atlas vers un second contexte. Un moteur WebGL distinct apporterait aussi une gestion des pertes de contexte et de la synchronisation, détaillée dans les [recommandations WebGL de MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices). Ce choix est fondé sur les mesures de la voie 2D sur ordinateur. Aucune comparaison chiffrée WebGL sur iPhone n’est revendiquée.

## Couverture et limites

L’édition 1.1 française bénéficie des sept scènes. Les éditions françaises 1.0 et originale utilisent les traitements compatibles avec leur disposition. Pour les autres jeux, les objets OAM peuvent recevoir un relief générique et les packs suivent les signatures du jeu ouvert. Le Super Game Boy et les images masquées utilisent le repli natif. Une situation non reconnue ou un effet très transitoire peut conserver des pixels natifs. Les portraits et les personnages sont améliorés par calcul à partir des données locales. Leur dessin et leurs poses restent ceux de la cartouche. La lumière des effets de combat dépend de leurs palettes et des motifs présents. Les poses et changements de statut n’ont pas tous une illustration dédiée.

Les archives personnalisées ont des couleurs fixes. Une variation de palette utilisant la même entrée peut ne pas se voir dans un dessin importé. Les motifs doivent respecter l’emprise logique et les zones transparentes. Conserver les références réversibles exportées, les packs et les captures hors du dépôt public.

## Construction et validation

Depuis la racine, avec le SDK Emscripten 4.0.10 activé et Node.js 24, la commande `node scripts/wasm.mjs` produit les deux artefacts. Le script normalise les fins de ligne du chargeur. Le déploiement statique utilise ces fichiers précompilés. Les empreintes vérifiées sur le banc de compilation sont les suivantes.

| Fichier | Octets | SHA-256 |
| --- | ---: | --- |
| binjgb.js | 14 489 | `14f8374f0d2a5de55ec779bb41f2eadd674bbdae5efe332b990aae011e0dbae2` |
| binjgb.wasm | 89 640 | `2d0f16e0b91b0ba7efc18c55d2136c088064b00cb0b38c1b327929bd5838d971` |

Lancer `npm run check` après installation des outils de test et des navigateurs, puis `npm run test:pages`. Les tests publics utilisent Pulse, générée sous CC0, et des ressources synthétiques. La reconstruction doit être auditée avant toute modification de l’empreinte binaire dans `scripts/policy.mjs`. Le cache du service worker est calculé par `node scripts/build.mjs`. La base de données des jeux reste en version 1. L’application recharge ses réglages et ses packs depuis le stockage local après la mise à jour.
