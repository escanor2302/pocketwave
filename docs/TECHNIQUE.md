# Architecture de Pocketwave

## Environnement et distribution

Le site distribué n’utilise aucun gestionnaire de paquets à l’exécution. Le [workflow GitHub Actions](DEPLOIEMENT.md) construit le site sous Node.js 24.

La cible est Safari sur iOS récent, de préférence iOS 17 ou ultérieur pour les API de persistance. Les tests sous WebKit sur ordinateur ne couvrent pas les comportements de l’iPhone physique.

## Du fichier à l’écran

| Fichier | Responsabilité |
|---|---|
| `public/index.html`, `style.css` | Console, commandes, fenêtres modales natives, format 10/9, zones sûres iOS, plein écran et repli CSS. |
| `public/js/app.js` | Bibliothèque, sélecteurs de fichiers, sauvegardes, préférences, contrôle du cache. |
| `public/js/core.js` | Contrôles de cartouche, empreinte SHA-256, adaptation du moteur C et de ses tampons. |
| `public/js/player.js` | Cycle de vie du jeu, horloge, affichage, sauvegarde automatique, arrêt en cas d’erreur. |
| `public/js/input.js` | Agrégation des contacts, du clavier et des manettes. |
| `public/js/audio.js` | Programmation des blocs stéréo, gain, filtre et vidage des files d’attente. |
| `public/js/storage.js` | Transactions IndexedDB, intégrité des états, demande de persistance et estimation de l’espace. |
| `public/js/cheats/` | [Codes, profils, édition, entraînement et secours](TRICHES.md). |
| `public/js/hd/` | [Rendu HD, composition et retour au natif](HD.md), [packs locaux](PACKS.md), préférences graphiques par jeu. |
| `public/js/tutorial.js`, `public/tutorial.css` | Tutoriel hors ligne, mise en évidence des contrôles et guide facultatif. |
| `scripts/worker.js`, `scripts/build.mjs` | Modèle du service worker et génération de `public/sw.js` avec inventaire des fichiers et version du cache. |
| `scripts/art.mjs` | Paysage et icônes générés de façon déterministe sans ressource externe. |

L’import commence par le nom et la taille, avant toute lecture en mémoire. Le sélecteur n’applique pas de filtre de type MIME afin de laisser sélectionner les extensions inconnues de Fichiers. Le lecteur valide les tailles annoncées, la somme de contrôle de l’en-tête et le type de cartouche. Une somme globale différente et non nulle déclenche une demande de confirmation pour les éditions modifiées. L’absence de logo de démarrage n’empêche pas les créations originales de fonctionner.

Les codes de ROM acceptés vont de 0 à 8, soit de 32 Kio à 8 Mio par puissances de deux. Les codes RAM vont de 0 à 5. Les contrôleurs exposés sont les cartouches simples, MBC1, MBC2, MBC3, MBC5 et HuC1 selon le type précis. Les accessoires, la liaison entre consoles, les cartouches spéciales et les bordures Super Game Boy ne sont pas pris en charge par l’interface. Les ZIP doivent être extraits avant import.

Chaque session dispose de sa propre instance WebAssembly pour isoler les variables globales du pont C. Le module compilé peut être réutilisé. Le pointeur de ROM appartient au moteur après la création. L’interface alloue une seule fois les deux tampons de sérialisation, en copie les octets avant écriture et renouvelle l’historique des commandes avant qu’il ne grossisse indéfiniment. Au changement de cartouche, le nouveau moteur démarre avant l’abandon du précédent. Deux mémoires WebAssembly peuvent donc coexister temporairement.

### Vidéo, audio et énergie

La boucle utilise `requestAnimationFrame` et le temps écoulé, indépendamment de la fréquence de l’écran. La cadence nominale est 4 194 304 / 70 224 soit environ 59,7275 images par seconde. Une reprise tardive est plafonnée à 100 ms à rattraper. À ×2 et ×4, le moteur avance plusieurs images et affiche la dernière disponible. Le compteur FPS indique les images produites par le moteur, même si l’écran ne les présente pas toutes. Le tampon RGBA 160 × 144 est copié dans un `ImageData` réutilisé.

Le son provient du même calcul de cycles. Des blocs de 1 024 trames à 48 kHz alimentent un filtre passe-haut et un gain Web Audio. La première lecture est programmée avec 65 ms d’avance. Une file trop en retard ou trop en avance est recalée. Les compteurs de diagnostic restent en mémoire, sans envoi réseau. À vitesse accélérée, le son est coupé. La pause arrête la boucle et suspend le contexte audio. Les interruptions audio iOS peuvent nécessiter une nouvelle action tactile.

Le mode plein écran utilise la méthode native si disponible. Sinon, l’app masque son en-tête et agrandit la console. L’ouverture depuis l’écran d’accueil évite les barres de Safari. Les orientations sont libres. Les contacts utilisent leur propre identifiant et la capture du pointeur. Le calcul de direction autorise les diagonales et annule les ordres opposés. Les manettes doivent exposer la disposition standard de la Gamepad API. Boutons 0 et 1 pour A et B, 8 et 9 pour Select et Start, 12 à 15 pour la croix, axes 0 et 1 pour le stick gauche.

## Stockage et évolution

La base IndexedDB version 1 est nommée selon le chemin de l’application. L’empreinte du contenu identifie un jeu. Renommer une ROM ne dédouble pas la progression. Deux versions de contenu différent sont indépendantes.

| Magasin | Clé et données |
|---|---|
| `games` | Empreinte, nom affiché, modèle, taille et date d’import. |
| `roms` | Empreinte vers octets du jeu. La liste des jeux n’a pas à lire les ROM. |
| `saves` | Paire empreinte et emplacement. `ram` contient la mémoire à batterie. `auto`, `1`, `2`, `3` contiennent les états du moteur. `safety` conserve le premier secours et les sept plus récents par jeu. |
| `settings` | Préférences, dernier jeu, état des tutoriels, codes et dernier adversaire par empreinte. |

Une transaction enregistre ensemble l’état automatique, la RAM disponible et l’éventuel état manuel. L’application effectue un point de reprise au lancement, environ toutes les dix secondes, dès le contrôle périodique d’une écriture RAM signalée par le cœur (environ une seconde), à la pause, sur `visibilitychange` vers l’arrière-plan et sur `pagehide`. Une interruption brutale peut empêcher le dernier enregistrement. Deux onglets actifs utilisant le même jeu risquent d’écraser la même progression.

Les états sont liés à la version du moteur, à la ROM et à la taille de structure. Un CRC32 détecte les altérations accidentelles. Une anomalie sur l’état automatique propose une reprise à partir de la RAM. La restauration d’un état ancien ramène également la mémoire de la cartouche à cet instant. Les fichiers d’état internes ne sont pas acceptés en entrée externe. La fonction de transfert accepte la RAM brute `.sav` des cartouches à batterie, de taille exacte. Elle ne contient pas l’horloge RTC ni les en-têtes ajoutés par d’autres logiciels. Un fichier de bonne taille peut appartenir à un autre jeu. Exporter une copie avant remplacement.

La demande `navigator.storage.persist()` se fait à l’import si disponible. L’avertissement de faible capacité utilise un seuil indicatif de 16 Mio restants dans le quota donné par le navigateur. Il ne mesure pas directement l’espace libre de l’iPhone. La suppression des données du site, le changement d’origine ou de chemin, la désinstallation et la pression sur le stockage peuvent rendre les parties inaccessibles. Voir les [règles de persistance de WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/).

## Cache et mises à jour

Le service worker installe le lot complet dans un cache dont la version dérive des chemins, des octets et du modèle du worker. Les requêtes pour les fichiers connus utilisent le cache en priorité. Une navigation dans le périmètre revient à l’entrée locale. Le témoin vert dépend du contrôle de la liste des ressources par le worker actif. Les jeux et sauvegardes restent dans IndexedDB et ne font jamais partie du cache de publication.

Après une modification, reconstruire le site, tester puis publier tout le contenu de `public/` ensemble, sans changer l’URL. Une nouvelle version attend la fermeture des anciennes fenêtres avant l’activation. Les anciens caches de cette installation sont supprimés sans toucher à la base. Pour une évolution du moteur, changer `CORE_VERSION`, tester les formats et prévoir l’export natif avant mise à jour. Pour modifier le schéma, augmenter explicitement la version IndexedDB et écrire une migration préservant les stores.

Les fichiers sont locaux, les noms de jeux sont insérés comme texte, les scripts externes et les objets embarqués sont interdits par la politique de sécurité du document. La politique réserve la compilation dynamique à WebAssembly. Aucun SDK de mesure ni service de synchronisation n’est inclus. L’hébergeur HTTPS peut naturellement voir les requêtes des fichiers du site. Utiliser une origine réservée aux pages de confiance. Les contrôles de format ne constituent pas une garantie contre toute ROM malveillante.
