# Yahya Number Reader

<img width="160" alt="Yahya Number Reader logo" src="https://github.com/user-attachments/assets/6e512030-1bb9-4bd3-981a-d0ffdc7e2885" />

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
- Autres sports (onglet Sports, bouton « Charger les matchs ») : NBA, NHL, MLB et NFL via ESPN ; volley-ball via le service public [FIVB VIS](https://www.fivb.org/VisSDK/) (Ligue des nations, championnats du monde, Championnat du monde des clubs, ligues européennes, championnats d’Italie, de Pologne, du Japon, du Brésil…) et via ESPN pour le volley universitaire américain (NCAA) ; rugby via ESPN (Top 14, Champions Cup, Challenge Cup, Six Nations, Premiership, United Rugby Championship, tests, Coupe du monde ; pas de Pro D2 dans la source). Ces sports restent hors des vues football et des modèles de prédiction football. Handball et tennis de table : pas de source gratuite fiable, saisie manuelle.
- Effectifs football saisis manuellement ou importés depuis le modèle CSV téléchargeable (équipe, nom, numéro); les lignes invalides empêchent l'import complet. Les effectifs restent enregistrés sur cet appareil et alimentent les filtres et l'analyse existants.
- Analyse des joueurs : score de coïncidence existant conservé, plus une lecture de nom séparée sur les six ciphers (points relatifs sur 36). Les maillots qui correspondent à une clé ou se réduisent à la racine de la date, par exemple 51 → 6 quand la racine vaut 6, sont explicitement signalés; 16 → 7 ne correspond pas à 6.
- `fixtures.json`, `openligadb.json` et `history.json` contiennent les équipes, dates et résultats, mais pas les joueurs, compositions, numéros de maillot ni statistiques individuelles. Ces informations doivent être saisies manuellement. `openligadb.json` est le jeu de données séparé diffusé sous ODbL 1.0.
- Aucun compte ni clé API n'est requis pour consulter le site. Les calendriers et cotes sont téléchargés par les workflows planifiés; les données saisies, historiques de cotes CSV et préréglages restent conservés dans le stockage local du navigateur.

## Picks cotes : méthode et précision

- **Probabilités sans marge** : pour chaque bookmaker, seule sa dernière cote complète (toutes les issues au même instant) est utilisée; la marge est retirée par la méthode *power* (Σ(1/cote)^k = 1), plus juste que la normalisation proportionnelle qui surestime les outsiders.
- **Consensus robuste** : médiane entre bookmakers (un bookmaker aberrant ne déplace pas le résultat); les cotes ayant plus de 24 h de retard sur la plus récente sont écartées.
- **Cote juste et meilleure cote** : chaque pick affiche la cote juste (1 ÷ probabilité) et la meilleure cote disponible avec son bookmaker.
- **Bilan de précision mesuré** : `closing.json` conserve la dernière probabilité de consensus de chaque match (deux ans d'historique), mise à jour par le workflow quotidien. Le site la compare aux scores finaux (`fixtures.json`, `history.json`, `openligadb.json`) et affiche le taux de réussite, la confiance moyenne, le score de Brier (0 = parfait, 0,667 = au hasard sur trois issues) et un tableau de calibration.
- Les ajustements « tendance » et « numérologie » restent disponibles mais sont désactivés par défaut : les dernières cotes intègrent déjà la tendance, et la numérologie n'a aucun effet démontré.
- Le calcul est dans `picks-math.js`, partagé par le site et par `fetch-odds.mjs`, et couvert par `test/picks-math.test.js`.

## Courses : méthode Bill Benter + critère de Kelly

- L’ordre numérologique du Quinté+ et tous ses réglages restent en place; la méthode Benter s’ajoute en dessous et se calcule automatiquement pour la course choisie.
- **Modèle fondamental** (`benter.js`) : logit conditionnel sur 16 variables d’avant-course, centrées-réduites dans chaque course : forme tirée de la musique (5 dernières courses pondérées), meilleure place récente, disqualifications, taux de victoires et de places en carrière, gains par course et de l’année, âge, sexe, recul, ferrure, avis de l’entraîneur, réussite du jockey/driver et de l’entraîneur, inédit.
- **Combinaison Benter** : p ∝ exp(α·score + β·log(probabilité du marché)), α et β estimés sur des courses différentes de celles du modèle fondamental (découpage chronologique 60/20/20). Mode manuel λ disponible (mélange logarithmique, 0,30 par défaut, comme `hippique-benter-kelly`).
- **Kelly** : f = (p·cote − 1)/(cote − 1) × fraction (25 % par défaut), total plafonné à 25 % de la bankroll par course, avantage minimum réglable.
- **Données** : `fetch-race-history.mjs` archive chaque jour les courses françaises terminées (partants, données d’avant-course, cote de référence, cote finale, arrivée) dans `races-history/AAAA-MM.json`; `train-benter.mjs` recalibre `benter-model.json` (workflow `race-history.yml`, 06:15 UTC). `fetch-races.mjs` ajoute les mêmes données aux partants du jour.
- **Précision mesurée** (5 504 courses, juillet → décembre 2026; test sur 881 courses jamais vues) : gagnant trouvé 28,7 % contre 28,1 % pour le favori et 9,1 % au hasard; pseudo-R² 0,157 contre 0,153 pour les cotes seules (le critère de Benter est rempli); simulation Kelly 25 % : 63 paris, rendement −0,3 %. Le prélèvement PMU (15 à 25 %) rend un rendement positif durable rare.
- Les tickets Benter s’enregistrent dans le Journal avec leur course; « Vérifier les résultats automatiquement » remplit l’arrivée depuis l’archive. Le Journal compte les tickets Benter séparément.

## Meilleurs paris ($)

- Onglet « $ Meilleurs paris » (`best-picks.js`) : pour chaque compétition, tous sports confondus, le match dont l’issue la plus probable a la plus forte probabilité sur trois jours à partir de la date choisie (consensus des bookmakers quand il existe, sinon modèle Elo; autres sports : consensus des cotes chargées).
- Pour chaque course hippique de la date, le premier de l’ordre Benter est marqué **$**; **\*** signale en plus une valeur positive (probabilité Benter × cote > 1,05). Le bouton « Ouvrir » affiche la course dans l’onglet Courses.
- Le même **$** apparaît sur le meilleur match de chaque compétition dans Analyse / Numérologie et sur le premier cheval du tableau Benter.
- Ce sont les issues les plus probables selon les modèles mesurés, pas des certitudes ni des conseils de paris.

## Ergonomie

- **Menu groupé** (`ui.js`) : Accueil · Paris · Football · Courses · Plus ; les onglets existants deviennent des sous-onglets. Sur téléphone, le menu est une barre fixe en bas.
- **Date rapide** : Hier · Aujourd’hui · Demain et le jour en toutes lettres.
- **Accueil** : fraîcheur des données, Quinté+ du jour avec son $, les 3 paris les plus sûrs, le cheval le plus sûr et le bilan d’hier (football : prédictions justes et $ par compétition ; chevaux $ gagnants et placés, d’après les arrivées archivées).
- **Couleurs de confiance** : vert ≥ 65 %, orange 50–65 %, gris < 50 % (chevaux : ≥ 40 %, 25–40 %, < 25 %).
- **Comparaison des signaux** sous chaque $ : logique du marché/modèle, variation des cotes (où vont les mises) et numérologie/gématrie, avec le nombre de signaux d’accord.
- **Pourquoi ce pari ?** : forces Elo, forme sur 5 matchs, écart avec l’issue suivante, score probable ; pour les chevaux, points forts Benter, musique, cote contre cote juste, mouvement de cote, plus forte baisse de la course ; gématrie sur les six systèmes et numéro comparés aux clés du jour (à titre indicatif, sans effet sur le choix).
- Français et anglais restent disponibles partout.

## Précision mesurée (tests sur l’historique, 6 décembre 2026)

Chaque test prédit avec les seules données antérieures au match ou à la course.

**Football** (7 523 matchs de test, NBA/NHL/MLB exclus) :

| Modèle | Vainqueurs trouvés | Log-loss | Brier |
|---|---|---|---|
| Elo seul (ancien) | 50,2 % | 1,013 | 0,606 |
| **Elo 60 % + modèle de buts 40 % (actuel)** | **50,7 %** | **1,010** | **0,604** |
| Toujours domicile | 44,3 % | — | — |
| Numérologie seule (équipe avec le plus de clés) | 35,1 % | — | — |

- Le modèle de buts (attaque/défense par équipe, lissage exponentiel α = 0,05, loi de Poisson) améliore aussi la moitié de validation non utilisée pour le réglage (50,7 → 51,2 %).
- Sans gain mesurable : K, avantage du terrain, paramètres du nul, retour à la moyenne entre saisons, note de départ par ligue, correction Dixon-Coles.
- Numérologie / gématrie ajoutée au modèle (−20 à +20 Elo par clé) : aucun gain ; le modèle a raison 50,6 % du temps quand elle est d’accord, 49,9 % sinon. Elle reste affichée à titre indicatif.
- Variation des cotes : seulement 13 matchs terminés avec historique de cotes à ce jour, trop peu pour conclure.

**Courses** (5 226 courses archivées ; Benter sur ses 900 courses de test) :

| Signal | Gagnant |
|---|---|
| Hasard | 10,5 % |
| Favori (cote du matin) | 28,3 % |
| Benter (premier de l’ordre) | 28,7 % |
| **Favori qui a aussi la plus forte baisse de cote** | **41,1 %** (440 courses) |
| Favori sans la plus forte baisse | 27,1 % |
| Favori au meilleur score numérologique | 26,9 % (contre 28,5 % sinon : aucun effet) |
| Benter $ + plus forte baisse (test) | 40,0 % (89 courses) contre 27,5 % |

- La baisse est mesurée entre la cote de référence du matin et la cote finale ; sur le site, la dernière cote PMU disponible s’en approche au fil de la journée.
- **Cotes en direct** : le modèle Benter a maintenant deux réglages, cotes du matin et cotes du moment (calibrées sur la cote finale). Avec la cote du moment : **29,9 %** de gagnants trouvés sur 1 040 courses de test (favori : 29,6 %), contre 28,7 % avec les cotes du matin. Le site choisit le réglage automatiquement pour chaque course.
- Essayés sans gain et non retenus : numéro ≥ 10 comme variable du modèle (28,72 → 28,72 %), mouvement de cote comme variable en plus des cotes du moment (29,9 → 30,0 %).
- **Équation numérologique /19** (cheval, driver, entraîneur sur 6 systèmes + numéro) affichée pour chaque course de chaque réunion : le meilleur score gagne 12,6 % du temps contre 13,4 % au hasard (5 239 courses).
- **Numéros et paires** (`numberStats` dans `train-benter.mjs`, recalculés chaque jour) : effet de position réel par discipline (attelé : n° 1 ×0,71 ; plat : petits numéros ×1,1–1,26) mais presque entièrement intégré aux cotes ; les paires les plus fréquentes d’une période retombent de ×1,4–2,5 à ×1,15 (couplé) et ×1,06 (trio) sur la suivante : pas de paire fiable.
- Dans la comparaison des signaux, le badge « ★ signaux prouvés alignés » ne compte que les signaux à effet mesuré (logique du marché/modèle et mises) ; la numérologie est marquée « effet non prouvé ».

**Sports sans match nul** (modèle Elo victoire/défaite, `winModel` dans `picks-math.js`). Réglages choisis sur 30 à 65 % de l’historique, puis vérifiés sur les 35 % suivants, jamais vus pendant le réglage :

| Sport | Matchs de vérification | Vainqueurs trouvés | Quand le modèle dépasse 85 % |
|---|---|---|---|
| Volley-ball (FIVB + NCAA) | 3 538 | 73,1 % | 93,7 % (631 matchs) |
| NBA | 1 475 | 66,2 % | 87,9 % (91 matchs) |
| NFL | 323 | 63,5 % | trop peu de matchs |
| NHL | 1 605 | 56,2 % | jamais atteint |
| MLB | 2 421 | 54,3 % | jamais atteint |
| Rugby (une note par club, toutes compétitions) | 670 | 72,2 % | 90,3 % (134 matchs) |

Un pari $ n’est proposé dans ces sports que si les deux équipes ont au moins 5 matchs connus et si le modèle a eu raison au moins 70 % du temps à ce niveau de confiance. Le hockey et le baseball, trop proches du hasard, n’atteignent presque jamais ce seuil. Les clubs d’un championnat absent de la source (par exemple la Turquie) sont inconnus du modèle : pas de $ pour eux.

**Numérologie et paires dans les courses** (4 951 courses). Utilisée seule, la numérologie /19 trouve le gagnant 10,4 % du temps, contre 9,7 % au hasard. Pour départager deux favoris serrés (moins de 15 % d’écart), elle trouve 21,4 % contre 20,6 % pour le modèle seul, sans gain prouvé. Couplé placé avec le favori : la meilleure paire historique donne 19,0 %, contre 17,6 % au hasard et 24,9 % avec les deux premiers du modèle. Chaque course affiche donc un « Scénario combiné » : l’ordre du modèle, où la numérologie et les paires ne départagent que les chevaux que le modèle juge presque à égalité. Le pari $ reste celui du modèle.

**Journal automatique** : à l’ouverture du site, toutes les 30 minutes et au retour sur l’onglet, les résultats des matchs terminés et les arrivées archivées sont reportés dans le Journal. Le robot archive les courses du jour à 23 h 45 (heure de Paris en hiver).

## Application installable

- `manifest.webmanifest`, `sw.js` et `assets/icons/` rendent le site installable (Android, ordinateur, iPhone via « Sur l’écran d’accueil ») et consultable hors connexion. Le service worker passe par le réseau d’abord : les données restent toujours à jour en ligne.

## Analyse / Numérologie automatisée

- À l’ouverture de l’onglet, chaque match de football de la date choisie est analysé automatiquement, trié par confiance et filtrable par compétition.
- **Prédiction** : consensus des bookmakers quand des cotes existent (`closing.json` ou cotes chargées), sinon modèle Elo appris sur `history.json` et les résultats récents, uniquement avec les matchs antérieurs à la date (pas de fuite du résultat). Paramètres calibrés : K = 15, avantage domicile 40 points, modèle de nul gaussien. Mesure : environ 50 % de vainqueurs trouvés sur plus de 7 000 matchs de test, contre 44 % pour « toujours domicile » et 33 % au hasard. Les matchs terminés affichent ✓/✗ et le bilan du jour.
- **Coïncidences** : coïncidences numérologiques d’équipe et des joueurs de l’effectif enregistré, affichées à part ; elles ne modifient pas la prédiction.
- Les prédictions s’enregistrent dans le Journal, qui les compte séparément (« Taux de réussite des prédictions du modèle ») avec le taux attendu.
- La recherche sportive se lance automatiquement pour la date choisie; filtres et fiches manuelles sont repliés.
- La fiche de décodage liste immédiatement tous les matchs avec leur prédiction, puis calcule toutes les fiches automatiquement en arrière-plan sans figer la page. Le score cible de chaque fiche est le score le plus probable du match (loi de Poisson ajustée sur la prédiction et la moyenne de buts de la compétition; environ 11 % de scores exacts mesurés), sauf si un score est saisi à la main.
- Les outils Numérologie des noms, Nombres angéliques, Grille Lo Shu, Sigil, Nombres premiers et PGCD ont été retirés de l’onglet.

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

Les interprétations de numérologie sont facultatives et ne garantissent aucun résultat. Pour lancer tous les tests : `node --test test/`.

## Auteur

Yahya67330
