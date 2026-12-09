# MIRA-63 : quels ascenseurs un vrai trajet exige-t-il ?

Mesures du 2026-12-09, trajets simulés le 2026-12-14 à 10:00 (heure de Paris), PRIM Navitia `v2/journeys` avec `wheelchair=true`, `traveler_type=wheelchair`, `depth=3` (les paramètres de `apps/server/src/transit/transit.ts`).

## Réponse

**Mira ne peut pas déduire les dépendances exactes depuis les données disponibles. Il faut élargir la couverture curée, et garder le repli « non vérifié » pour tout le reste.** Confiance élevée sur le constat, moyenne sur l'estimation de ce qu'une heuristique pourrait gagner.

- PRIM n'expose aucun identifiant d'ascenseur. Sur 18 trajets examinés (6 couples origine-destination, 3 propositions chacun), les `vias` ne contiennent que des points d'accès (entrée ou sortie de gare) avec `pathway_mode = 1` (cheminement à plat). Jamais de mode 5 (ascenseur), jamais de quai.
- Les transferts à l'intérieur d'une gare, ou à pied entre deux gares voisines, n'ont presque jamais de `via`. PRIM ne dit donc pas par où l'on passe.
- Le GTFS IDFM ne comble pas le trou : `pathways.txt` contient 5 074 lignes, toutes en `pathway_mode = 1`, de type entrée → gare. Aucune ligne n'utilise un ascenseur, et `stops.txt` n'a aucun `level_id`.
- L'export IDFM des ascenseurs (`etat-des-ascenseurs`) ne porte ni point d'accès, ni quai, ni coordonnée de l'ascenseur (seulement le centre de la gare, `zdcid`). Le lien se fait par du texte libre (`liftsituation`, `liftdirection`).

## Les trois trajets

Reproduire : `python3 scripts/trace-journey-passages.py <from> <to> <datetime> <index>`. Le script appelle PRIM et l'export des ascenseurs, ne modifie rien et ne lit les clés que dans `apps/server/.env`. PRIM change selon l'horaire du moment : vérifier l'heure de départ affichée, l'index peut varier.

Aucun des trois ne correspond à `DEMO_ROUTES` (stations `71264, 73626`, ligne 14 seule), donc Mira les traite aujourd'hui comme non vérifiés.

Légende : **Confirmé** = une source de donnée nomme l'ascenseur pour ce passage. **Candidat** = ascenseurs de la gare, non reliés au passage. **Inconnu** = rien dans les données. Pour ces trois trajets, aucun passage n'est **Confirmé**.

### 1. Nanterre Université → Gare de Lyon, RER A direct

`scripts/trace-journey-passages.py 70956 73626 20261214T100000 0` (départ 10:00:25, 0 correspondance).

| Passage | Ce que PRIM donne | Ascenseurs IDFM | Statut |
|---|---|---|---|
| Entrée → quai RER A, Nanterre Université (70956) | section `crow_fly` sans `via` | 4 ascenseurs RATP (`…137033-SY-ASC-ASC01` à `ASC04`), tous citent « RER A » ; `ASC03` et `ASC01` mentionnent un quai | Candidat |
| Arrivée → sortie, Gare de Lyon (73626) | section `crow_fly` sans `via` | 18 ascenseurs RATP et SNCF ; 3 citent « RER A » (`…136021-SY-ASC-PBS_1`, `PBS_2`, `ASC_9`) | Candidat |

Rien n'est connu sur l'accès choisi. Une gare à 4 ou 18 ascenseurs reste un ensemble de candidats.

### 2. Nanterre Université → Châtelet - Les Halles, RER L puis ligne 14, 1 correspondance

`scripts/trace-journey-passages.py 70956 474151 20261214T100000 0` (départ 10:01:00).

| Passage | Ce que PRIM donne | Ascenseurs IDFM | Statut |
|---|---|---|---|
| Entrée → quai L, Nanterre Université | pas de `via` | mêmes 4 candidats qu'au trajet 1 (tous citent aussi la ligne L) | Candidat |
| Correspondance L → ligne 14, Pont Cardinet (71475) | section `transfer`, `transfer_type=walking`, pas de `via`, même `stop_area` | 9 ascenseurs : 6 RATP (`…118201-SY-ASC-ASC01` à `ASC06`, ligne 14 et accès 1 rue Cardinet) et 3 SNCF sans texte utile (« QUAI B », « Quai C », « QUAI D ») | Inconnu : la fiche officielle indiquerait un trajet par la voie publique (voir plus bas), les ascenseurs entre quais et rue restent à identifier |
| Quai ligne 14 Pont Cardinet | pas de `via` ; sens « Aéroport d'Orly » | `ASC01` et `ASC02` portent « direction Aéroport d'Orly » | Candidat, réduit par le sens (non vérifié) |
| Quai ligne 14 Châtelet (71264) → sortie | `via` `access_point:IDFM:StopPlaceEntrance:50148558` « Forum - Pte Lescot », code 3, mode 1 | 2 ascenseurs seulement (`…118051-SY-ASC-ASC_1` quai 1 direction Orly, `ASC_2` quai 2), tous deux vers « accès place Sainte-Opportune » | Inconnu : aucun ascenseur ne cite l'accès 3 ; le point d'accès est rattaché à deux zones (Châtelet 71264 et Châtelet - Les Halles 474151) |

### 3. Massy-Palaiseau → Châtelet - Les Halles, RER B, RER E puis ligne 14, 2 correspondances

`scripts/trace-journey-passages.py 63244 474151 20261214T100000 2` (départ 10:00:24).

| Passage | Ce que PRIM donne | Ascenseurs IDFM | Statut |
|---|---|---|---|
| Entrée → quai RER B, Massy-Palaiseau (63244) | pas de `via` | 14 ascenseurs : RER B/C et Ligne 18 (RATP, avec niveaux), parking, voies SNCF ; 3 citent « RER B » (`…138055-SY-ASC-ASC_4`, `ASC_5`, `ASC_7`) | Candidat |
| Gare du Nord (71410) → Magenta (478733), RER B → RER E, à pied entre deux gares | `transfer` sans `via` | 17 ascenseurs à Gare du Nord (textes SNCF : hall, niveau, voies) et 6 à Magenta (passerelle, terrasse, quais 51 à 54) | Inconnu |
| Haussmann Saint-Lazare (73688) → Saint-Lazare (71370), RER E → ligne 14, à pied entre deux gares | `transfer` sans `via` | 7 et 12 ascenseurs ; ceux de la ligne 14 : `…118045-SY-ASC-ASC01`, `ASC02`, `ASC03` | Inconnu |
| Quai ligne 14 Châtelet → sortie | idem trajet 2 | idem trajet 2 | Inconnu |

### Vérification contre une carte officielle

**Partielle, et non lue par moi.** Les deux pages visées au départ (Gares & Connexions pour Pont Cardinet, Bonjour RATP pour Nanterre Université) ont répondu `403` au récupérateur de pages, et je n'ai pas contourné le blocage. Une relecture de la PR rapporte que la fiche [Gares & Connexions, Pont Cardinet → métro ligne 14](https://www.garesetconnexions.sncf/fr/gares-services/pont-cardinet/intermodalites/metro-ligne-14-ratp) confirme que la correspondance se fait **par la voie publique**. Je n'ai pas pu relire cette page moi-même (même `403` le 2026-12-09) : à confirmer depuis un navigateur. Si c'est exact, la conclusion de la note ne change pas : le trajet 2 reste « Inconnu » côté ascenseurs, car il faut encore identifier ceux entre les quais SNCF, la rue et le quai de la ligne 14. Les pages `ratp.fr/services/etat-equipement/...` (ascenseurs par gare) restent des pistes non lues.

## Ce qu'on peut tirer des données

- **Le sens** : PRIM donne `display_informations.direction` (terminus), l'export donne `liftdirection`, souvent avec « direction X » pour la ligne 14. Une correspondance textuelle pourrait réduire les candidats d'un quai. Pas de clé commune, texte français libre : à traiter comme un indice, pas une preuve.
- **Le numéro d'accès** : `access_point_code` de PRIM (p. ex. 3) correspond au numéro d'accès cité dans certains textes RATP (« Accès 1 Porte Marguerite de Navarre »). Utile pour les sorties RATP, absent pour les gares SNCF (`access_point_code` nul à Gennevilliers).
- **Les zones** : `relations-acces` lie un point d'accès à une ou plusieurs zones d'arrêt ; `50148558` est lié à Châtelet (42587, zdc 71264) et à Châtelet - Les Halles (45102, zdc 474151). Un même accès relève donc de deux ensembles d'ascenseurs.
- **Aucune règle ne justifie « sans ascenseur »** sur ces trajets. Un transfert sans `via` ne prouve pas l'absence d'ascenseur ; seul un indicateur explicite le prouverait (c'est déjà la règle de `elevatorDependencies`).

## Recommandation et prochaine étape

1. **Élargir la couverture curée**, trajet par trajet, en s'appuyant sur les cartes d'accessibilité officielles RATP et SNCF. Chaque entrée de `DEMO_ROUTES` est relue sur plan ; c'est le seul moyen de passer des passages en **Confirmé**.
2. **Prochaine étape d'implémentation** : sortir `DEMO_ROUTES` du code vers une table de passages par couple (gare, ligne, sens, accès), avec une colonne `evidence` (`confirmed`, `candidate`, `none`) et la source. `buildRoutes` y lit au lieu de comparer les listes de stations ; les passages inconnus restent `verified: false`.
3. **Ne pas inférer automatiquement** : le rapprochement par sens ou par numéro d'accès peut alimenter les candidats proposés à la relecture, jamais la dépendance exacte.

**Où le repli « non vérifié » reste nécessaire** : tout trajet absent de la table curée, tout transfert sans `via`, tout transfert entre deux gares voisines, et toute gare SNCF sans numéro d'accès. Pour ces trajets, `route.elevators` reste une liste de candidats par gare (comportement actuel de `elevatorsAt`) et l'interface ne doit ni compter les ascenseurs ni annoncer « sans ascenseur ».

## Sources lues le 2026-12-09

- PRIM Navitia `journeys`, appelée par `scripts/trace-journey-passages.py` (réponses brutes non conservées, elles changent avec l'horaire).
- [GTFS IDFM](https://eu.ftp.opendatasoft.com/stif/GTFS/IDFM-gtfs.zip) : `pathways.txt`, `stops.txt` (lus par requêtes `Range` sur l'archive), mesures ci-dessus.
- Jeux IDFM : [`etat-des-ascenseurs`](https://data.iledefrance-mobilites.fr/explore/dataset/etat-des-ascenseurs/), [`relations-acces`](https://data.iledefrance-mobilites.fr/explore/dataset/relations-acces/), [`acces`](https://data.iledefrance-mobilites.fr/explore/dataset/acces/), [`zones-d-arrets`](https://data.iledefrance-mobilites.fr/explore/dataset/zones-d-arrets/).

## Non vérifié

- Les tickets MIRA-24 et MIRA-29 n'étaient pas lisibles depuis cette session (le connecteur Linear ne les trouve pas) : leurs conclusions sont reprises de la description de MIRA-63 et du code.
- Les 18 trajets de l'étude de PRIM sont des propositions du 2026-12-14 ; je n'ai pas re-balayé d'autres dates ni d'autres réseaux (bus, tramway au-delà des trois cas vus). Un `pathway_mode` autre que 1 sur un autre trajet n'est pas exclu, mais aucun n'est apparu sur les 17 `vias` du balayage de 18 trajets ni sur ceux des trois trajets tracés.
- La carte officielle de Pont Cardinet ou de Châtelet : voir plus haut.
