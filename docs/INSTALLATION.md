# Installer Pocketwave sur iPhone

Ouvrez [Pocketwave dans Safari](https://escanor2302.github.io/pocketwave/) et passez directement à l’[installation sur iPhone](#2-installer-sur-iphone). Prévoyez une connexion pour la première ouverture depuis l’écran d’accueil. Une fois l’application mise en cache et vos jeux importés, vous pouvez jouer sans réseau.

## 1. Trouver la bonne adresse

L’adresse du site figure dans le dépôt GitHub, sous **Settings → Pages → Visit site**, et dans le dernier déploiement réussi du workflow **Pocketwave Pages**. Utilisez l’adresse HTTPS terminée par `/pocketwave/` sur votre iPhone. La page du dépôt GitHub affiche les sources.

L’[hébergement par GitHub Actions](DEPLOIEMENT.md) utilise le dossier `public/` du projet. Les autres projets servis sous le même domaine peuvent partager l’accès au stockage de l’origine. Hébergez uniquement des applications de confiance sous ce domaine. [MDN décrit cette règle](https://developer.mozilla.org/fr/docs/Web/Security/Defenses/Same-origin_policy).

## 2. Installer sur iPhone

1. Ouvrez l’adresse HTTPS dans **Safari**, dans un onglet ordinaire.
2. Touchez **Partager**, éventuellement dans le menu de la page, puis **Sur l’écran d’accueil**. Si l’action manque, cherchez-la dans **Modifier les actions**.
3. Activez **Ouvrir comme app web** si l’option apparaît, puis touchez **Ajouter**. Les intitulés varient selon iOS. Consultez au besoin le [guide illustré d’Apple](https://support.apple.com/fr-fr/guide/iphone/iphea86e5236/ios).
4. **Restez en ligne et lancez Pocketwave depuis sa nouvelle icône.** En portrait, attendez que le voyant en haut devienne vert avant de couper le réseau. Sur les grands écrans, il indique **Hors ligne prêt**.

Le guide apparaît au premier lancement. Touchez les rubriques pour localiser les commandes, puis **Suivant** ou **Passer**. Retrouvez le parcours et le mini-guide des [triches et combats](TRICHES.md) dans **Réglages → Aide**.

Importez vos jeux depuis cette icône. [WebKit sépare les données de l’app installée et de Safari](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/). Si vous avez commencé dans Safari, exportez-y votre sauvegarde, puis importez le jeu et sa sauvegarde dans l’app installée.

## 3. Importer et jouer

1. Dans **Fichiers**, placez votre copie autorisée du jeu au format `.gb` ou `.gbc` dans **Sur mon iPhone**. Si le fichier est dans iCloud Drive, assurez-vous qu’il est téléchargé. Pour une archive ZIP, touchez-la dans Fichiers pour l’extraire, puis ouvrez le dossier obtenu. L’app détecte le mode couleur dans l’en-tête du jeu, même si le nom du fichier se termine par `.gb`.
2. Depuis Pocketwave, ouvrez **Bibliothèque → Importer une ROM**. L’icône des livres est en haut à droite. Parcourez **Fichiers**, sélectionnez le jeu, puis ouvrez-le depuis la bibliothèque si nécessaire. L’import crée une copie locale du jeu. Conservez votre original.
3. Utilisez la croix et les boutons tactiles. Vous pouvez maintenir une direction et appuyer sur **A** ou **B** en même temps. Pour une manette compatible, associez-la dans **Réglages → Bluetooth** et appuyez sur un bouton une fois le jeu ouvert.
4. Pour entendre le son, choisissez **×1** et vérifiez le volume de l’app et de l’iPhone. Les vitesses **×2** et **×4** coupent le son. Après une interruption, touchez la commande de reprise pour relancer la partie et l’audio.

## 4. Protéger et restaurer ses parties

| Besoin | Geste à effectuer |
| --- | --- |
| Conserver la progression du jeu | Utilisez la fonction de sauvegarde du jeu, si elle existe. Attendez la fin de l’écriture avant de mettre en pause. |
| Revenir à un instant précis | Dans **Sauvegardes**, enregistrez un état dans l’un des trois emplacements manuels. Chargez cet emplacement pour retrouver cet instant. L’état automatique peut être remplacé pendant la partie. |
| Conserver une copie indépendante | Après avoir sauvegardé dans le jeu, ouvrez **Sauvegardes**, exportez le fichier natif `.sav` si la cartouche le permet et vérifiez sa présence dans **Fichiers**. Si iOS ouvre une feuille de partage, choisissez **Enregistrer dans Fichiers**. |
| Récupérer une progression | Ouvrez la même version du jeu, exportez d’abord la progression actuelle, puis importez le `.sav` correspondant dans **Sauvegardes**. Reprenez depuis le menu du jeu. Charger ensuite un ancien état rapide risque de rétablir l’ancienne progression. |

Un fichier `.sav` contient les données enregistrées par le jeu. Les trois états rapides et l’état automatique restent distincts. Pour vérifier votre export, conservez plusieurs copies datées et essayez la restauration dans une autre installation avant de supprimer l’original.

**Le stockage local peut être effacé.** Un manque d’espace peut empêcher de nouvelles écritures ou conduire iOS à supprimer des données. La persistance dépend des [règles de stockage de WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/). Exportez régulièrement vos parties, surtout avant de supprimer l’app, de changer de téléphone ou d’adresse du site. Gardez une copie en dehors de l’iPhone.

## 5. Vérifier le mode avion avant de partir

1. Lancez une partie, créez une sauvegarde rapide à un endroit reconnaissable et attendez la confirmation. Mettez le jeu en pause.
2. Fermez Pocketwave depuis le sélecteur d’apps. Activez le mode avion et vérifiez que le Wi-Fi est désactivé.
3. Relancez l’app par la même icône. Vérifiez que la bibliothèque affiche le jeu, ouvrez-le et chargez l’emplacement enregistré. Contrôlez l’image, les commandes et le son à **×1**.
4. Créez un nouvel état hors ligne dans un autre emplacement, fermez l’app et rouvrez-la toujours sans réseau. Vérifiez ce deuxième état.

Si l’app ne démarre pas, rétablissez la connexion et relancez-la depuis l’icône. Vérifiez l’espace disponible, l’adresse HTTPS et la présence de tous les fichiers publiés. Si seule la bibliothèque est vide, vérifiez d’abord si vous aviez importé les jeux dans Safari ou depuis une autre icône. Conservez les données existantes pendant le diagnostic.

## 6. Recevoir une mise à jour

Ouvrez Pocketwave depuis la même icône en ligne. L’application prépare les ressources de la nouvelle version. Mettez votre partie en pause, fermez toutes les fenêtres de Pocketwave, puis relancez-la. Vérifiez le témoin **Hors ligne prêt**. Ne supprimez ni l’icône ni les données du site. La nouvelle version utilise la base de jeux et de sauvegardes existante. Conservez des copies de vos sauvegardes natives dans Fichiers.
