# Publication de Pocketwave

Le site est servi par GitHub Pages sous `/pocketwave/`. Le [workflow](../.github/workflows/pages.yml) s’exécute après chaque envoi sur `main` et peut être relancé manuellement sur cette branche. Il utilise un [dépôt public compatible avec GitHub Free](https://docs.github.com/fr/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) et les [exécuteurs Linux standard](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Il ignore les dépôts privés. Aucun jeton personnel à ajouter aux secrets du dépôt.

## Mettre à jour le site

1. Modifier les sources. Pour une nouvelle ressource publique, examiner et compléter l’inventaire de `scripts/policy.mjs`. Pour un fichier supplémentaire dans le dépôt, examiner la liste de `scripts/audit.mjs`.
2. Exécuter `npm run check` et `npm run test:pages` après installation des outils décrite dans le [README](../README.md). La commande de compilation est `npm run build`. Elle reconstruit les illustrations, contrôle le contenu de `public/` et calcule une version de cache propre à ce contenu.
3. Ajouter uniquement les fichiers voulus à l’index. Vérifier `git diff --cached` et lancer `npm run audit:git`. Créer le commit, relancer l’audit puis publier avec `git push origin main`. L’audit doit précéder l’envoi. Un contrôle exécuté sur GitHub n’empêche pas un secret déjà envoyé de figurer dans l’historique.
4. Suivre **Actions → Pocketwave Pages**. Le job de construction lit le dépôt, contrôle son historique, exécute les tests du moteur sur des ROM de test générées puis publie uniquement `public/` dans l’artefact Pages. Le job de déploiement utilise les droits Pages et OIDC. Il ne dispose pas d’autorisation d’écriture dans le code.
5. Attendre la fin du déploiement et ouvrir l’adresse HTTPS de l’environnement **github-pages**. En cas d’erreur de publication, corriger la cause et relancer depuis **Actions**. Pour revenir à une version précédente, créer un commit d’annulation avec `git revert`, reconstruire et tester avant l’envoi.

Pour une nouvelle copie du projet, choisir **Settings → Pages → Source → GitHub Actions**. Garder la branche par défaut `main`, le nom du dépôt `pocketwave` et HTTPS activé. L’hébergeur peut journaliser les requêtes de consultation selon sa [politique GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection). Pocketwave ne transmet pas les jeux ni les sauvegardes.

## Vérifier la version publiée

Exécuter les commandes suivantes depuis le commit publié, en remplaçant le compte de l’exemple.

```sh
node scripts/build.mjs
node tests/fixtures/build-rom.mjs
node tests/pages.mjs https://votre-compte.github.io/pocketwave/
node tests/install.mjs https://votre-compte.github.io/pocketwave/
```

Le premier test navigateur compare les empreintes des fichiers avec le contenu local, vérifie le manifeste, les icônes et le WebAssembly, puis importe la cartouche libre Pulse GBC. Il vérifie la relance à froid sans réseau, la sauvegarde automatique et la restauration d’un état rapide dans des profils temporaires Chromium et WebKit. Le second teste l’installation et la relance en fenêtre autonome dans Chrome pour les tests, puis désinstalle cette copie. L’outil nécessite la version complète de Chromium, installée par `npx playwright install chromium`.

Le test local `node tests/update.mjs` simule deux publications successives. La nouvelle version du service worker prend le relais quand les fenêtres de l’ancienne sont fermées. Seuls les caches obsolètes de cette application sont supprimés. Les quatre magasins IndexedDB sont conservés. Une modification du domaine, du protocole ou du chemin peut isoler les anciennes données. Avant tout changement du moteur, vérifier la compatibilité des états et exporter les sauvegardes natives.

Le [guide iPhone](INSTALLATION.md) décrit le lancement depuis l’écran d’accueil et la vérification en mode avion sur un appareil physique.
