# Yahya Number Reader

“Outil de lecture numérique / numérologie appliquée au sports,Paris hippiques Quinté+. Calcule les valeurs des noms, les clés de date et affiche des scores relatifs en pourcentage. C’est un jeu de patterns, pas un conseil de paris.”

## Site en ligne

https://yahya67330.github.io/yahya-number-reader/

## Fonctionnalités

- Interface complète en anglais et en français, avec bascule par drapeaux et mémorisation de la langue sur l'appareil.
- Football et courses hippiques avec données locales quand elles sont disponibles. Tennis est une option du menu « Sport » dans l’onglet « Sports »; les règles propres à chaque sport sont conservées.
- Analyse / Numerology : valeurs des noms Pythagoriciennes et Chaldéennes, motifs numériques et outils de dates.
- Tools : sélection automatique des matchs locaux par date/compétition, analyse d'un match ou de tous les matchs affichés, et saisie manuelle si nécessaire. Les scores combinent les six systèmes (ordinal, réduction, ordinal inversé, sumérien, Pythagoricien et Chaldéen) selon les règles Sports existantes; le détail par système est consultable.
- Les pourcentages Tools sont des parts normalisées des points de correspondance numérologique, pas des probabilités réelles ou prédictives.
- Odds trends : relevés quotidiens The Odds API pour les huit compétitions de coupe prises en charge (Coupe de France, Copa del Rey, DFB-Pokal, Coppa Italia, FA Cup, Champions League, Europa League et Conference League), en une région (`eu`) et un marché (`h2h`). Les relevés horodatés sont publiés dans `odds.json`; le site statique ne contacte jamais l’API et ne reçoit aucune clé. Le coût prévu est de huit crédits par jour, environ 240 pour 30 jours sur les 500 crédits mensuels du forfait gratuit. Le nom de la source, la dernière collecte, la fraîcheur et les compétitions sans cotes sont affichés. L’historique conserve jusqu’aux 10 000 relevés les plus récents pour calculer les mouvements; aucune cote n’est fabriquée.
- L’import CSV horodaté reste disponible comme secours pour le football, le basket, le hockey, le tennis et les courses. Il accepte decimal (point ou virgule décimale), fractional et American, convertis en cotes décimales par les formules standard. Une cote à virgule dans le champ `odds` doit être entre guillemets CSV, par exemple `"2,10"`. Les relevés CSV sont validés puis conservés localement sur cet appareil.
- Chaque cote enregistrée reçoit une lecture numérologique distincte basée sur les chiffres de sa valeur CSV d’origine, ponctuation ignorée : `2,10` donne les chiffres `210`, somme 3, réduction 3. Pour les formats fractional et American, la lecture utilise les chiffres saisis (par exemple `5/2` donne 5), pas la cote décimale normalisée; cette lecture n’est ni une probabilité ni une prédiction.
- Les tendances de cotes affichent les sources, la période, la première/dernière cote et le mouvement en pourcentage. Une variation absolue inférieure ou égale à 0,1 % est dite stable. Une hausse correspond à une cote décimale plus élevée, pas à une probabilité accrue. Ces moyennes ne sont ni des probabilités calibrées ni des conseils de paris; les historiques manquants ne sont jamais inventés.
- Dans Football, chaque match analysé affiche séparément les tendances de marché uniquement si le sport, les deux équipes dans le même ordre et la date de l’événement correspondent exactement aux données publiées ou CSV. Les sources et horodatages sont visibles; un relevé de plus de 24 heures est signalé comme ancien. Ces mouvements restent indépendants des scores numérologiques et ne sont pas des prédictions.
- Rivalry : charge automatiquement toutes les rencontres locales de la date sélectionnée et affiche une carte d'analyse pour chacune. Ces cartes comparent les noms des équipes avec la date; aucun historique de confrontations directes n'est inventé. Les rivalités manuelles existantes restent disponibles.
- Analyse football : choisir une date, une ligue et un match local, ou saisir les équipes manuellement; les scores de coïncidence affichent chaque signal utilisé et ne sont ni des prédictions ni des conseils de paris.
- Compétitions Football : Coupe de France, Copa del Rey, DFB-Pokal, Coppa Italia, FA Cup, Champions League, Europa League et Conference League sont proposées dans les filtres. Les calendriers et résultats proviennent des flux de scores publics ESPN configurés dans `fetch-fixtures.mjs`; les menus restent disponibles sans match local, et aucun calendrier n’est fabriqué.
- ESPN reste la source principale des calendriers. OpenLigaDB est utilisé comme source secondaire uniquement pour DFB-Pokal, Champions League, Europa League et Conference League, dont les calendriers 2026 ont été vérifiés dans l’API; il n’est pas utilisé pour Coupe de France, Copa del Rey, Coppa Italia ou FA Cup, absents de la couverture vérifiée. Ses rencontres sont conservées séparément dans `openligadb.json`, fusionnées/dédupliquées à l’affichage et rafraîchies par le workflow existant (quatre appels saisonniers par exécution, toutes les trois heures). Attribution des données OpenLigaDB : [OpenLigaDB](https://www.openligadb.de), sous [ODbL 1.0](https://www.openligadb.de/lizenz). Les données communautaires peuvent être incomplètes ou différer d’ESPN.
- Effectifs football saisis manuellement ou importés depuis le modèle CSV téléchargeable (équipe, nom, numéro); les lignes invalides empêchent l'import complet. Les effectifs restent enregistrés sur cet appareil et alimentent les filtres et l'analyse existants.
- Analyse des joueurs : score de coïncidence existant conservé, plus une lecture de nom séparée sur les six ciphers (points relatifs sur 36). Les maillots qui correspondent à une clé ou se réduisent à la racine de la date, par exemple 51 → 6 quand la racine vaut 6, sont explicitement signalés; 16 → 7 ne correspond pas à 6.
- `fixtures.json`, `openligadb.json` et `history.json` contiennent les équipes, dates et résultats, mais pas les joueurs, compositions, numéros de maillot ni statistiques individuelles. Ces informations doivent être saisies manuellement. `openligadb.json` est le jeu de données séparé diffusé sous ODbL 1.0.
- Aucun compte ni clé API n'est requis pour consulter le site. Les calendriers et cotes sont téléchargés par les workflows planifiés; les données saisies, historiques de cotes CSV et préréglages restent conservés dans le stockage local du navigateur.

## Configuration des cotes The Odds API

Pour activer les collectes réelles, un mainteneur doit ajouter la clé The Odds API dans le dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**, nom exact `THE_ODDS_API_KEY`, puis coller la clé renouvelée dans le champ secret. Ne la mettez jamais dans le code, un fichier du dépôt, un ticket, une PR ou le chat. Le workflow `.github/workflows/odds.yml` l’utilise uniquement côté GitHub Actions et s’exécute chaque jour à 05:35 UTC; il peut aussi être lancé depuis **Actions → Update odds → Run workflow**. Sans ce secret, aucune collecte réelle ne peut aboutir.

Le workflow interroge uniquement ces sport keys documentés par [The Odds API](https://the-odds-api.com/sports-odds-data/sports-apis.html) : `soccer_france_coupe_de_france`, `soccer_spain_copa_del_rey`, `soccer_germany_dfb_pokal`, `soccer_italy_coppa_italia`, `soccer_fa_cup`, `soccer_uefa_champs_league`, `soccer_uefa_europa_league` et `soccer_uefa_europa_conference_league`. Il demande une seule région (`eu`) et un seul marché (`h2h`) par compétition, soit huit requêtes/crédits par exécution (environ 240 sur 30 jours); les compétitions hors saison ou sans marché affichent explicitement zéro cote. `odds.json` démarre vide jusqu’à la première collecte réussie. Si la clé n’est pas disponible pour les tests, le collecteur est vérifié avec des réponses API simulées; cela ne vérifie pas l’accès réel au compte ni aux marchés.

## Technologies utilisées

- HTML
- CSS
- JavaScript

## Comment utiliser

1. Ouvre le site et choisis la date en haut de la page.
2. Choisis 🇬🇧 ou 🇫🇷 dans l’en-tête pour changer la langue; le choix est mémorisé sur cet appareil.
3. Dans « Rivalry », charge automatiquement les rencontres locales de la date choisie; le bouton permet aussi d'actualiser la liste. Les historiques H2H ne sont pas déduits des rencontres du jour.
4. Dans « Sports », choisis Tennis ou un autre sport dans le menu « Sport ». Tennis garde ses règles à deux issues; les autres sports conservent leur option match nul selon le sport.
5. Dans « Tools », charge les matchs locaux pour la date choisie, puis sélectionne une compétition et une rencontre, ou analyse tous les matchs affichés. Tu peux saisir une rencontre manuellement si les données locales ne la contiennent pas.
6. Les pourcentages « Tools » réunissent les points des six systèmes numérologiques et affichent leur détail; ce sont des scores relatifs, pas des prédictions ni des probabilités calibrées.
7. Dans « Analysis / Numerology », charge les matchs locaux puis sélectionne une ligue et une rencontre, ou saisis les deux équipes.
8. Ajoute les joueurs manuellement ou télécharge le modèle CSV et importe l'équipe, le nom et le numéro de maillot. L'import valide toutes les lignes avant d'enregistrer quoi que ce soit. Les anniversaires, débuts et âges manuels restent facultatifs.
9. Lance l'analyse pour voir les valeurs, les coïncidences et le score additif existant expliqué, ainsi qu'une lecture séparée du nom sur les six ciphers. Les maillots sont marqués s'ils correspondent à une clé de date ou se réduisent à sa racine.
10. Utilise les filtres de correspondance et les préréglages pour rechercher des noms, dates, âges et numéros connus.
11. Dans « Odds trends », consulte les relevés publiés par The Odds API et leur état de fraîcheur; pour les données absentes ou d’autres sports, télécharge le modèle et importe un CSV contenant `timestamp,source,sport,event,market,selection,format,odds`. Utilise un horodatage ISO 8601 avec fuseau, un identifiant d’événement incluant sa date, un marché et une sélection stables entre sources, et des cotes decimal, fractional ou American. Le séparateur décimal peut être un point ou une virgule; encadre les valeurs à virgule de guillemets CSV (par exemple `"2,10"`). Les lignes invalides empêchent l’import complet; les relevés sont enregistrés sur cet appareil. Chaque source doit avoir au moins deux horodatages pour afficher un mouvement. Déplie « Numérologie de chaque cote enregistrée » pour consulter chaque relevé, son horodatage, ses chiffres, sa somme et sa réduction; cette lecture se base sur le texte saisi et non sur la cote convertie. Les cartes Football ne relient que les événements dont la date et les équipes correspondent exactement.

Les interprétations de numérologie sont facultatives et ne garantissent aucun résultat. Pour lancer les tests disponibles : `node --test test\analysis.test.js test\i18n.test.js test\odds.test.js test\odds-api.test.js test\football-competitions.test.js test\openligadb.test.js`.

## Auteur

Yahya67330



























https://yahya67330.github.io/yahya-number-reader/









































<img width="1024" height="1024" alt="6b2fb95dd8b637af-5415af39-25cd-4c1b-a202-e517c4fd1f46-1795957911" src="https://github.com/user-attachments/assets/6e512030-1bb9-4bd3-981a-d0ffdc7e2885" />























































































[index.html](https://github.com/user-attachments/files/35570935/index.html)
