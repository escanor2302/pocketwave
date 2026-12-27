# Pocketwave HD 2.0

[Ouvrir Pocketwave](https://escanor2302.github.io/pocketwave/) · [Installer sur iPhone](docs/INSTALLATION.md#2-installer-sur-iphone)

Pocketwave émule les jeux Game Boy et Game Boy Color dans le navigateur. Le dossier [public](public/) contient le site prêt à publier, avec son moteur WebAssembly, ses illustrations, sa police et les licences. **Aucune ROM commerciale ni sauvegarde personnelle n’est distribuée.**

## Utiliser l’application

En cours de partie, ouvrez **Réglages → Graphismes** et choisissez **HD**. La 2.0 remplace les textures reconnues jusqu’en 640 × 576. Pour gérer des dessins personnalisés ou essayer Crépuscule dans Jaune Enhanced FR 1.1, consultez le [guide des packs](docs/PACKS.md). Le [fonctionnement du moteur](docs/HD.md) précise la couverture selon le jeu, les limites et les contrôles du rendu.

Le tutoriel se relance dans **Réglages → Aide**. Pendant une partie, touchez l’éclair **Triches** pour gérer vos codes ou retrouver une copie de secours. Le [guide des triches et des combats](docs/TRICHES.md) détaille les outils de Pokémon Jaune en français et leurs limites.

1. Suivez le [guide d’installation sur iPhone et de publication HTTPS gratuite](docs/INSTALLATION.md). Le workflow GitHub Actions publie uniquement les fichiers du dossier `public/` à chaque envoi sur `main`.
2. Lancez l’icône de l’écran d’accueil en ligne une première fois et attendez le voyant vert **Hors ligne prêt** en portrait. Si vous avez une archive ZIP, décompressez-la dans Fichiers.
3. Touchez **Importer une ROM** et sélectionnez votre fichier `.gb` ou `.gbc`. L’app détecte le mode couleur dans l’en-tête du jeu, même si son nom se termine par `.gb`.
4. Pour changer de jeu, ouvrez **Bibliothèque**. Pour revenir à un instant précis, ouvrez **Sauvegardes**. Enregistrez aussi depuis le menu du jeu et exportez régulièrement un fichier `.sav`.

Les données de l’app installée et de l’onglet Safari peuvent être séparées.

## Lancer sur ordinateur

Avec Node.js 22.12 ou ultérieur, depuis la racine du projet, exécutez la commande suivante.

```sh
node scripts/serve.mjs
```

Ouvrez [la console locale](http://127.0.0.1:4173/) sur cet ordinateur. L’outil écoute uniquement sur l’interface locale. L’ouverture directe de `index.html` depuis le disque ne permet pas l’installation. Une adresse HTTP du réseau local ne suffit pas pour l’iPhone.

## Reproduire les essais

Les contrôles du cœur et la reconstruction du cache ne nécessitent aucune installation de bibliothèque.

```sh
node scripts/build.mjs
node tests/fixtures/build-rom.mjs
node --test tests/*.test.mjs
```

Pour les navigateurs de test, utilisez npm et une connexion lors de l’installation des outils de développement.

```sh
npm ci
npx playwright install chromium webkit
npm run check
npm run test:pages
```

Les deux [cartouches Pulse](tests/fixtures/README.md) sont générées localement sous CC0. Elles servent aux tests et peuvent être importées manuellement. Aucun accès à votre bibliothèque personnelle n’est nécessaire. Les profils de test sont temporaires.

Après tout changement dans `public/`, relancez `node scripts/build.mjs`, puis les tests. La commande facultative `python scripts/package.py` produit les deux archives dans `dist/`. Le site est statique et son exécution ne requiert ni Node, ni Python, ni npm.

## Documentation

- [Comparaison des moteurs et choix de binjgb](docs/MOTEURS.md)
- [Architecture, données et maintenance](docs/TECHNIQUE.md)
- [Inventaire des dépendances et des licences](docs/LICENCES.md)
- [Déploiement continu, contrôle et mises à jour](docs/DEPLOIEMENT.md)
