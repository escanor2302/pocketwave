# Pulse, cartouches de vérification

Depuis la racine du projet, `node tests/fixtures/build-rom.mjs` produit deux ROM de 32 Kio à partir du seul script. `pulse.gb` cible la Game Boy classique et `pulse.gbc` requiert le mode Color. Chacune utilise un contrôleur MBC1 avec 8 Kio de RAM sauvegardée par pile.

Le programme démarre au point d’entrée `0x0100`. La zone du logo est vide et les deux sommes de contrôle sont calculées. Il faut donc un émulateur configuré pour démarrer directement la cartouche. Ces fichiers ne démarrent pas avec le contrôle du logo de la ROM de démarrage d’origine.

## Vérifications

- Laisser passer au moins 15 périodes de 70 224 cycles à l’initialisation. Le titre **PULSE** surplombe des montagnes et une montgolfière animée. Le mode classique affiche quatre nuances et le mode Color plus de quatre couleurs.
- La croix déplace la montgolfière. Les huit voyants du bas indiquent les touches enfoncées, de gauche à droite **← ↑ ↓ → A B S T**. S correspond à Select et T à Start. Pour observer deux touches simultanées, maintenir droite et A pendant plusieurs images. Les deux voyants s’allument puis s’éteignent au relâchement.
- À vitesse normale, le canal 1 produit une onde carrée continue proche de 440 Hz sur les deux sorties. Commencer à faible volume.
- Une sauvegarde native neuve commence par les octets `50 00 00` en hexadécimal. Le deuxième octet s’incrémente modulo 256 à chaque image où au moins une nouvelle touche est détectée. Le troisième conserve le dernier masque non nul. Les bits 0 à 7 représentent respectivement droite, gauche, haut, bas, A, B, Select et Start. Droite + A donne `11` en hexadécimal. Après export, redémarrage et réimport, les compteurs doivent rester identiques si aucune touche n’a été pressée.
- Une sauvegarde rapide doit aussi restaurer la position du ballon. La sauvegarde native seule conserve les octets de RAM et le ballon repart du centre au redémarrage.

Le générateur, les graphismes, le son et les deux ROM originales de ce dossier sont placés sous [CC0 1.0 universel](https://creativecommons.org/publicdomain/zero/1.0/deed.fr). Ils peuvent être copiés, modifiés et redistribués. Aucune ROM commerciale ni ROM de démarrage n’est incluse.
