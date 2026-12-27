# Pocketwave 1.1 • Triches, entraînement et secours

Ouvrez [Pocketwave](https://escanor2302.github.io/pocketwave/) depuis l’icône habituelle. Le chemin de l’application et la base locale restent identiques. Pour mettre à jour, ouvrez en ligne, laissez le chargement finir, fermez les fenêtres Pocketwave puis rouvrez. Vérifiez **Pocketwave 1.1** dans **Réglages** et le voyant vert en portrait. Gardez l’icône et les données du site.

## Premiers pas

Le parcours interactif surligne les vraies commandes. Touchez chaque rubrique pour déplacer le surlignage. **Précédent**, **Suivant**, **Passer** et **Terminer** permettent de naviguer. L’étape iPhone est omise en affichage installé. Les choix sont conservés dans IndexedDB sur cet appareil. Retrouvez le parcours et le mini-guide dans **Réglages → Aide**. Le guide de démonstration garde le jeu en pause et ne simule aucun appui. Pendant un combat détecté sur Jaune FR, la relance manuelle attend la fin du combat.

**Avant toute triche**, sauvegardez depuis le jeu et gardez une copie via **Sauvegardes → Exporter .sav** dans Fichiers. Les sauvegardes rapides et les points de secours restent locaux. Évitez de jouer simultanément dans plusieurs fenêtres.

## Codes universels

1. Lancez votre jeu, puis touchez l’éclair **Triches** en haut de la console. Sortez du plein écran si nécessaire.
2. Dans **Codes**, choisissez **Ajouter un code**. Donnez-lui un nom et placez chaque code sur une ligne.
3. Vérifiez la langue et la révision du jeu. L’interrupteur permet une activation individuelle. Le bouton **Tout désactiver** arrête les écritures et rétablit les octets modifiés de la copie ROM. Une modification déjà appliquée en mémoire peut persister. Utilisez **Secours** pour revenir en arrière.
4. **Exporter** crée un JSON Pocketwave. **Importer** ajoute les entrées désactivées, après vérification de la version et de l’empreinte de la ROM. Limites de 128 entrées, 256 lignes et 256 Kio par fichier.

Les codes GameShark de type 01 écrivent en RAM de travail entre C000 et DFFF. Les types 90 à 97 sélectionnent une banque GBC dans D000 à DFFF. Les codes Game Genie de 6 ou 9 chiffres hexadécimaux ciblent les banques ROM, avec contrôle de l’octet antérieur pour le format long. Des adresses incompatibles, des comparaisons sans correspondance et des conflits directs entre écritures bloquent l’activation. Un code correctement formé peut néanmoins perturber le jeu. Les incompatibilités logiques entre codes distincts ne sont pas toutes détectables.

## Profil Pokémon Jaune français

Pocketwave vérifie le SHA-256 des octets de la cartouche locale. Les outils Pokémon reconnaissent l’édition française, Jaune Enhanced FR 1.0 et 1.1 ainsi que le pilote graphique. Les empreintes admises sont dans le [registre des profils](../public/js/cheats/RomProfileRegistry.js). Les autres ROM restent accessibles avec les codes universels. Noms, index internes des 151 espèces, attaques et statistiques de base proviennent de la cartouche importée. Les profils vérifiés partagent la disposition mémoire de l’édition française.

Pour passer à la 1.1, sauvegardez dans le jeu puis exportez le fichier natif `.sav`. Appliquez le correctif 1.1 à l’original français depuis la bibliothèque. Ouvrez la nouvelle entrée et importez une copie du fichier `.sav`. Chaque édition conserve ses propres sauvegardes. Les états rapides doivent rester associés à leur édition de départ.

### Appliquer un correctif local

1. Exportez votre sauvegarde native depuis le jeu original et conservez-la dans Fichiers. Ouvrez **Bibliothèque**. Si le jeu source est actif, utilisez **Fermer le jeu** pour terminer sa sauvegarde.
2. Sous l’original, touchez **Appliquer un correctif BPS ou IPS**. Choisissez un fichier local de confiance. Pour Jaune FR, seules les éditions graphiques reconnues peuvent être créées. Pocketwave ne fournit aucun jeu ni correctif.
3. Vérifiez le nom et l’empreinte de destination avant de confirmer. Le format BPS vérifie les CRC de la source, du résultat et du correctif. IPS ne permet pas de vérifier la source attendue. Pocketwave vérifie aussi les en-têtes et les sommes globales des cartouches.
4. Ouvrez la nouvelle entrée dans **Bibliothèque**. Ses sauvegardes et ses codes sont indépendants. Pour continuer une partie compatible, importez une copie du fichier natif `.sav` dans cette entrée. Gardez les états rapides et les listes de codes dans leur édition respective. Un code Game Genie ciblant des octets graphiques peut être incompatible.
5. Pour revenir à la version précédente, ouvrez simplement l’original dans la bibliothèque. Aucune suppression n’est nécessaire.

### Rencontres et préréglages

- **Rencontres** remplace le prochain tirage sauvage dans l’herbe ou sur l’eau. Cherchez une espèce par nom ou numéro, choisissez le niveau de 2 à 100 et le mode **Unique** ou **Permanente**. Le rythme des tirages du jeu, le Repousse et les conditions du terrain s’appliquent toujours. Personnalisez les attaques dans l’éditeur après capture.
- **Préréglages** propose argent maximum, maintien des PV et des PP en combat, capture garantie avec une Ball pour les cibles capturables, suppression des rencontres aléatoires, expérience ×7 avant arrondi, consommables déjà présents dans le sac à 99 et adversaire à 1 PV. Les effets sur les PV sont appliqués à chaque image. Un K.O. traité dans la même image reste possible.
- La traversée des murs est **expérimentale**. Elle contourne le contrôle du terrain à pied. Évitez les limites des cartes, les événements scriptés et toute sauvegarde dans un obstacle.
- Ces outils restent actifs pour la session en cours. Les codes manuels et leur état d’activation sont enregistrés par ROM. Pour les rencontres, le mode permanent dure jusqu’à la désactivation ou au changement de session.

### Équipe, PC et inventaire

Utilisez **START → SAUVER** dans le jeu, laissez l’écriture se terminer puis ouvrez **Triches → Pokémon** ou **Inventaire**. Les éditeurs travaillent sur cette sauvegarde native de 32 Kio. Après confirmation, l’application redémarre avec la copie modifiée. Choisissez **CONTINUER**. Les changements survenus depuis la dernière sauvegarde du jeu restent récupérables via **Secours**.

- L’équipe contient jusqu’à six membres. Les douze boîtes contiennent vingt Pokémon chacune. Le dernier membre de l’équipe est protégé. Les changements d’espèce et les ajouts ne modifient pas le Pokédex ou les événements.
- L’éditeur gère le surnom, le niveau, l’expérience, les quatre attaques, les PP et PP Plus, les DV, les expériences de statistiques et le soin. Les DV des PV sont déduits des quatre autres DV. La première génération partage le Spécial entre attaque et défense spéciales.
- Le mode **Normal** applique des seuils d’évolution et de rencontres fixes, les attaques de départ ou apprises par niveau et les CT/CS compatibles. Il ne certifie pas tous les parcours d’échange, de préévolution et d’événement. Le mode **Libre** permet des combinaisons supplémentaires sous contraintes de format. Les niveaux commencent à 2 pour éviter les anomalies d’expérience du niveau 1.
- Le sac accepte 20 piles et le PC 50. Une pile ordinaire contient 1 à 99 objets. L’argent est plafonné à 999 999. Les objets de quête et les CS déjà présentes sont protégés. Les ajouts de CS sont limités à un exemplaire.

### Combats de dresseurs

1. Désactivez les autres triches et les rencontres personnalisées. Restez immobile sur une carte avec une équipe apte au combat. Fermez les dialogues et menus du jeu.
2. Ouvrez **Triches → Combats de dresseurs**. Choisissez une des huit classes proposées. Le mode **Personnalisé** accepte un à six Pokémon, les doublons, des niveaux individuels et quatre emplacements d’attaque par membre. Le mode **Aléatoire** tire une composition autour du niveau moyen. **Entraînement** reprend les niveaux de votre équipe. **Revanche** recharge les réglages du dernier combat.
3. Réglez l’expérience ×1, ×2, ×5 ou ×10, la récompense facultative et le soin après victoire. **Survie** augmente les niveaux de deux par manche et ajoute un adversaire aux manches paires, jusqu’à six adversaires de niveau 100.
4. Touchez **Lancer le combat**. Le jeu prend en charge les tours, les attaques, les gains d’expérience, les montées de niveau et les évolutions. Le gain après bonus est plafonné à 65 535 par attribution. Le montant en argent s’ajoute à la victoire dans la limite du portefeuille.
5. Pour interrompre la manche, rouvrez l’éclair puis **Annuler le combat**. La défaite ou l’annulation rétablit l’état de départ. Après une victoire, seuls l’équipe et l’argent sont transférés dans cet état. La carte, les drapeaux de progression, les badges, le Pokédex et le stock d’objets retrouvent leurs valeurs initiales. L’état automatique enregistre cette reprise. Pour exporter les gains, sauvegardez ensuite dans le jeu.

La bibliothèque et les sauvegardes manuelles sont bloquées pendant le duel. Une fermeture forcée peut abandonner la manche en cours. Une copie est créée avant chaque manche. Certaines zones ou séquences restent volontairement indisponibles lorsque le jeu ne présente pas les signes de repos vérifiés.

## Protection et architecture

- **Triches → Secours → Restaurer** rétablit l’état du cœur et la mémoire de cartouche associée, en désactivant les codes. Le premier point et les sept derniers sont conservés par jeu. Leur CRC32 est vérifié. Les sauvegardes natives du profil vérifient aussi les sommes du bloc principal et des banques de boîtes initialisées.
- `SaveBackupManager` termine l’écriture de secours avant toute mutation importante. Le remplacement de la partie valide un second cœur et écrit l’état automatique et la mémoire native dans une même transaction IndexedDB. Un manque de place peut empêcher la modification. Les copies locales disparaissent si les données du site sont effacées.
- Le cœur binjgb reste à la révision `666cb0c8cd52b9a34fcea8f4b3ff00f26dcba447`. L’interface WebAssembly de cette compilation expose la mémoire et le processeur, sans gestionnaire de triches dédié. `MemoryAdapter` utilise les accès du moteur et limite les correctifs à la copie active de la ROM. `CheatEngine` calcule le plan complet avant tout changement. `Core` déclenche le traitement une fois par image émulée, y compris en accéléré.
- `RomProfileRegistry` sélectionne le profil par empreinte. `FieldGate` exige trois interruptions consécutives dans la boucle de la carte avec alternance des adresses de retour, et vérifie les indicateurs de mouvement et de scripts. `TrainerBattle` fait charger le dresseur par le jeu, puis remplace son équipe avant son envoi. Le retour charge l’état antérieur intégral avant le transfert limité des gains. Chaque autre édition nécessitera son propre profil et ses propres tests.
- `npm run check` couvre les données synthétiques, Pulse GB/GBC, les codes, les protections et les parcours du tutoriel. `npm run test:pages` vérifie la distribution, l’installation Chromium et le renouvellement du cache. Les contrôles privés sur une ROM commerciale ne font pas partie de la CI.

## Références techniques

Le traitement des codes a été confronté à [SameBoy](https://github.com/LIJI32/SameBoy/blob/master/Core/cheats.c) et à la [description du Game Genie](https://www.devrs.com/gb/files/gg.html). Le format des données a été comparé aux structures de [PKHeX](https://github.com/kwsch/PKHeX/blob/master/PKHeX.Core/Saves/SAV1.cs) et à la [structure des sauvegardes de première génération](https://bulbapedia.bulbagarden.net/wiki/Save_data_structure_in_Generation_I).

Les rôles des routines ont été recoupés avec les sources documentées de pret pour [la carte](https://github.com/pret/pokeyellow/tree/master/home), [les rencontres](https://github.com/pret/pokeyellow/blob/master/engine/battle/wild_encounters.asm), [l’expérience](https://github.com/pret/pokeyellow/blob/master/engine/battle/experience.asm), [la sauvegarde](https://github.com/pret/pokeyellow/blob/master/engine/menus/save.asm) et [l’inventaire](https://github.com/pret/pokeyellow/blob/master/engine/items/inventory.asm). Les modules Pocketwave sont des implémentations indépendantes. Aucun code tiers supplémentaire ni aucune ressource commerciale ne sont intégrés à la distribution.
