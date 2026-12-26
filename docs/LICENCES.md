# Dépendances et licences

## Fichiers distribués avec le site

| Composant | Origine et usage | Licence et avis inclus |
|---|---|---|
| binjgb | [Révision 666cb0c8](https://github.com/binji/binjgb/tree/666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447), fichiers `docs/binjgb.js` et `docs/binjgb.wasm` non modifiés. Cœur GB/GBC et pont JavaScript. | MIT, © 2016 Ben Smith. [Texte](../public/vendor/binjgb/LICENSE). Empreintes dans la [comparaison](MOTEURS.md). |
| Emscripten et musl | Code d’exécution du projet compilé par l’amont. La version exacte de la chaîne utilisée pour les artefacts publiés n’a pas été établie. | [Avis Emscripten](../public/vendor/binjgb/EMSCRIPTEN.txt), MIT ou Illinois/NCSA. [Avis musl](../public/vendor/binjgb/MUSL.txt), MIT et précisions par composant. |
| Space Grotesk | [Police variable du dépôt Google Fonts](https://github.com/google/fonts/tree/main/ofl/spacegrotesk), fichier renommé localement, sans modification de la police. | SIL Open Font License 1.1, © 2020 The Space Grotesk Project Authors. [Texte](../public/vendor/space-grotesk/OFL.txt). |

Conserver les notices et les licences avec les fichiers. L’empreinte SHA-256 de `SpaceGrotesk.ttf` est `acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72`.

Le dossier [source/binjgb](../source/binjgb/) contient les sources de la cible Emscripten de la révision retenue, son pont, la configuration CMake et la licence. Les interfaces de bureau du dépôt amont et ses jeux de démonstration sont exclus. Le projet utilise les deux artefacts Web publiés par binjgb. La recompilation exacte du cœur n’a pas été vérifiée. Pour reconstruire la cible Web avec un SDK Emscripten et CMake déjà configurés, utiliser depuis la racine du projet les commandes suivantes.

```sh
emcmake cmake -S source/binjgb -B build/binjgb -DWASM=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build/binjgb --target binjgb
```

Le paysage, la texture et les icônes de Pocketwave sont produits par `scripts/art.mjs` ou tracés dans `index.html`. Le site ne contient ni BIOS propriétaire, ni jeu préinstallé, ni catalogue distant, ni mécanisme de téléchargement de ROM. La marque des consoles et les titres de jeux servent à identifier la compatibilité.

## Développement et tests

| Outil | Version utilisée | Rôle et licence |
|---|---|---|
| Node.js | 24.24.0 | Serveur de développement, génération des ressources, tests. [Licence de Node.js](https://github.com/nodejs/node/blob/main/LICENSE). |
| npm | 10.9.4 | Installation des outils et exécution des scripts. [Artistic License 2.0](https://github.com/npm/cli/blob/latest/LICENSE). |
| Playwright et playwright-core | 1.66.1 | Pilotage des navigateurs, [Apache 2.0](https://github.com/microsoft/playwright/blob/main/LICENSE). Versions et intégrité dans `package-lock.json`. |
| Chromium et WebKit de Playwright | 161.0.8219.4 et 27.2 | Navigateurs de test installés séparément. Licences des [composants Chromium](https://chromium.googlesource.com/chromium/src/+/main/LICENSE) et de [WebKit](https://webkit.org/licensing-webkit/). |
| Python | 3.11.9 | Création facultative des archives avec la bibliothèque standard, [PSF](https://docs.python.org/3/license.html). |
| Pulse | Sources du projet | Deux ROM originales de test GB et GBC et leur générateur sous [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr). Voir leur [description](../tests/fixtures/README.md). |

Les outils et les navigateurs de développement ne sont ni copiés sur le site ni chargés à l’exécution. Les tests ne dépendent d’aucune copie d’un jeu commercial.
