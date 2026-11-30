# Yahya Number Reader

“Outil de lecture numérique / numérologie appliquée au sports,Paris hippiques Quinté+. Calcule les valeurs des noms, les clés de date et affiche des scores relatifs en pourcentage. C’est un jeu de patterns, pas un conseil de paris.”

## Site en ligne

https://yahya67330.github.io/yahya-number-reader/

## Fonctionnalités

- Interface complète en anglais et en français, avec bascule par drapeaux et mémorisation de la langue sur l'appareil.
- Football et courses hippiques avec données locales quand elles sont disponibles. Tennis et autres sports sont regroupés sous l’onglet « Sports »; le sélecteur conserve les analyses et règles propres à chaque mode.
- Analyse / Numerology : valeurs des noms Pythagoriciennes et Chaldéennes, motifs numériques et outils de dates.
- Tools : sélection automatique des matchs locaux par date/compétition, analyse d'un match ou de tous les matchs affichés, et saisie manuelle si nécessaire. Les scores combinent les six systèmes (ordinal, réduction, ordinal inversé, sumérien, Pythagoricien et Chaldéen) selon les règles Sports existantes; le détail par système est consultable.
- Les pourcentages Tools sont des parts normalisées des points de correspondance numérologique, pas des probabilités réelles ou prédictives.
- Rivalry : charge automatiquement toutes les rencontres locales de la date sélectionnée et affiche une carte d'analyse pour chacune. Ces cartes comparent les noms des équipes avec la date; aucun historique de confrontations directes n'est inventé. Les rivalités manuelles existantes restent disponibles.
- Analyse football : choisir une date, une ligue et un match local, ou saisir les équipes manuellement; les scores de coïncidence affichent chaque signal utilisé et ne sont ni des prédictions ni des conseils de paris.
- Effectifs football saisis manuellement ou importés depuis le modèle CSV téléchargeable (équipe, nom, numéro); les lignes invalides empêchent l'import complet. Les effectifs restent enregistrés sur cet appareil et alimentent les filtres et l'analyse existants.
- Analyse des joueurs : score de coïncidence existant conservé, plus une lecture de nom séparée sur les six ciphers (points relatifs sur 36). Les maillots qui correspondent à une clé ou se réduisent à la racine de la date, par exemple 51 → 6 quand la racine vaut 6, sont explicitement signalés; 16 → 7 ne correspond pas à 6.
- `fixtures.json` et `history.json` contiennent les équipes, dates et résultats, mais pas les joueurs, compositions, numéros de maillot ni statistiques individuelles. Ces informations doivent être saisies manuellement.
- Aucune API externe ni clé secrète n'est requise. Les données saisies et préréglages sont conservés dans le stockage local du navigateur.

## Technologies utilisées

- HTML
- CSS
- JavaScript

## Comment utiliser

1. Ouvre le site et choisis la date en haut de la page.
2. Choisis 🇬🇧 ou 🇫🇷 dans l’en-tête pour changer la langue; le choix est mémorisé sur cet appareil.
3. Dans « Rivalry », charge automatiquement les rencontres locales de la date choisie; le bouton permet aussi d'actualiser la liste. Les historiques H2H ne sont pas déduits des rencontres du jour.
4. Dans « Sports », choisis Tennis ou Autres sports. Le mode Tennis garde ses règles à deux issues; les autres sports conservent leur sélection et l’option match nul selon le sport.
5. Dans « Tools », charge les matchs locaux pour la date choisie, puis sélectionne une compétition et une rencontre, ou analyse tous les matchs affichés. Tu peux saisir une rencontre manuellement si les données locales ne la contiennent pas.
6. Les pourcentages « Tools » réunissent les points des six systèmes numérologiques et affichent leur détail; ce sont des scores relatifs, pas des prédictions ni des probabilités calibrées.
7. Dans « Analysis / Numerology », charge les matchs locaux puis sélectionne une ligue et une rencontre, ou saisis les deux équipes.
8. Ajoute les joueurs manuellement ou télécharge le modèle CSV et importe l'équipe, le nom et le numéro de maillot. L'import valide toutes les lignes avant d'enregistrer quoi que ce soit. Les anniversaires, débuts et âges manuels restent facultatifs.
9. Lance l'analyse pour voir les valeurs, les coïncidences et le score additif existant expliqué, ainsi qu'une lecture séparée du nom sur les six ciphers. Les maillots sont marqués s'ils correspondent à une clé de date ou se réduisent à sa racine.
10. Utilise les filtres de correspondance et les préréglages pour rechercher des noms, dates, âges et numéros connus.

Les interprétations de numérologie sont facultatives et ne garantissent aucun résultat. Pour lancer les tests disponibles : `node --test test\analysis.test.js test\i18n.test.js`.

## Auteur

Yahya67330



























https://yahya67330.github.io/yahya-number-reader/









































<img width="1024" height="1024" alt="6b2fb95dd8b637af-5415af39-25cd-4c1b-a202-e517c4fd1f46-1795957911" src="https://github.com/user-attachments/assets/6e512030-1bb9-4bd3-981a-d0ffdc7e2885" />























































































[index.html](https://github.com/user-attachments/files/35570935/index.html)
