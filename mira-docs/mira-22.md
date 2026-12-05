# MIRA-22 · Load Dispotrains and match its elevators to IDFM

Repris par Eliott Colin le 2026-12-05 (précédemment assigné à Souley). Branche `eliott_/mira-22-load-dispotrains-and-match-its-elevators-to`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `data/dispotrains/readings.sql` | Table `dispotrains_readings` |
| `data/dispotrains/manual-matches.sql` + `.csv` | Table `dispotrains_manual_matches` (`dispotrains_id`, `elevator_id`, `confidence`, `reviewer`, `note`), alimentée par le CSV relu |
| `data/dispotrains/match-candidates.sql` | Vue `dispotrains_match_candidates` : paires ancien identifiant × ascenseur IDFM de la même gare, avec score |
| `data/dispotrains/elevator-id-map.sql` | Table `elevator_id_map` |
| `data/dispotrains/manual-review.sql` | Export `manual-review.csv` : 3 meilleurs candidats par ascenseur encore rattaché à la gare seulement |
| `scripts/load-dispotrains.sh` | Exécute tout dans l'ordre |

Chaque étape utilise `CREATE OR REPLACE` : un rejeu remplace les tables sans doublon. Tables créées le 2026-12-05 via le MCP (compte `mcp_readonly`, droits d'écriture sur `default` sauf `lift_status_raw`). Contrôles passés : 23 539 411 lignes, 0 doublon, 1 359 correspondances, aucune ligne sans `station_id`, les 254 paires relues sont toutes des candidats de la même gare.

## `elevator_id_map`

`dispotrains_readings` : colonnes `elevator_id`, `station`, `read_at`, `state` (brut). `station` est vide pour 1 056 ascenseurs (18,8 M relevés), surtout les UUID de 2025-2026 : Dispotrains ne fournit pas leur gare, elle s'obtient par `elevator_id_map.station_id`.

Colonnes de `elevator_id_map` : `dispotrains_id`, `elevator_id` (IDFM `liftid`, vide si `station`), `station_id` (IDFM `zdcid`), `match`.

| `match` | Règle | Ascenseurs |
|---|---|---|
| `exact` | UUID Dispotrains (2025-07 → 2026-07) = `liftid`, casse ignorée | 527 |
| `exact` | `ASC:RATP:…` (depuis 2026-10) = `privateelevatorid` | 390 |
| `manual` | Paire relue dans `manual-matches.csv` | 254 |
| `name` | Même gare, situation + direction proches (Jaccard ≥ 0,6, écart ≥ 0,2 avec le 2ᵉ) | 98 |
| `station` | Même gare, ascenseur exact incertain | 90 |
| non relié | | 553 |

Normalisation des gares : accents et casse ignorés, `ST` → `Saint`, parenthèses retirées, mots `gare`, `paris`, `rer`, `sncf`, `metro`, `m14`, `t2`, `t4` ignorés, deux alias (`Les Courtilles`, `Torcy Marne-la-Vallée`).

Pour MIRA-28 : une série par ascenseur ne doit lire que `exact`, `manual` et `name`. Les lignes `station` servent au niveau gare.

## Couverture (part des relevés)

| Période | Ascenseur exact | Gare seulement | Non relié |
|---|---|---|---|
| 2013-2018 | 67,1 % | 17,3 % | 15,5 % |
| 2019-2024 | 48,1 % | 10,3 % | 41,6 % |
| 2025 | 86,7 % | 0,8 % | 12,5 % |
| 2026 | 91,6 % | 0,1 % | 8,3 % |

Avant la relecture manuelle, la part reliée à l'ascenseur exact était de 16,7 % en 2013-2018.

Les non reliés de 2019-2024 sont surtout des identifiants (`PMR 1067`, `545202 - ASC.PMR 4614`, `EQ11-A001-…`) absents de toutes les tables `scratch` : ni gare ni situation. Pistes testées sans résultat : numéro final de l'identifiant, préfixe à 6 chiffres, pannes simultanées pendant la bascule de juillet 2025.

## Relecture manuelle

Faite le 2026-12-05 par Claude (`reviewer = claude`), gare par gare, sur les 344 ascenseurs rattachés à la gare seulement. Ce n'est pas une validation humaine : les paires sont des estimations argumentées, à contrôler par échantillon.

| Confiance | Paires | Critère |
|---|---|---|
| `high` | 187 | Quai, direction ou sortie concordent sans ambiguïté |
| `medium` | 67 | Correspondance probable : par élimination, deux codes Dispotrains pour un ascenseur IDFM, ou libellés proches |
| écartés | 90 | Descriptions insuffisantes ou ascenseurs jumeaux (Gare de Lyon, Montparnasse, Nation, Gif-sur-Yvette, Pontoise…) |

Conventions utilisées : sur les RER A et B gérés par la RATP, « Quai 1 Est/Sud » = direction Marne-la-Vallée/Boissy ou Saint-Rémy, « Quai 2 Ouest/Nord » = direction Paris/Saint-Germain ou CDG. Sur la M14, Olympiades et Saint-Lazare sont les anciens terminus, prolongés vers Orly et Saint-Denis.

Pour filtrer : `SELECT … FROM elevator_id_map JOIN dispotrains_manual_matches USING dispotrains_id WHERE confidence = 'high'`.

Pour poursuivre : lancer `scripts/load-dispotrains.sh`, ouvrir `data/dispotrains/manual-review.csv` (90 ascenseurs restants), ajouter les paires dans `manual-matches.csv` avec `reviewer` = son nom, relancer le script.

## Points du ticket remis en question

1. Période : données 2013 → 2026, pas 2013 → 2018. Tout est chargé.
2. « Don't share ids » : faux depuis juillet 2025 (UUID = `liftid`, puis `ASC:RATP` = `privateelevatorid`).
3. Aucun fichier source dans le dépôt : contrôle fait contre `scratch.dispotrains_statuses` (23 546 351 − 6 923 identifiants vides − 17 doublons = 23 539 411).
4. Gare absente des relevés : reprise de `dispotrains_daily_2008` et `dispotrains_stations`.
5. `match` étendu à `name` et `station`, colonne `station_id` ajoutée.
6. Le besoin réel d'historique par ascenseur est à revoir : Timestral ne lit que 14 jours de contexte dans `ml/try_timestral.py`. L'historique long sert surtout au backtest, qui n'exige pas l'identifiant IDFM.

## Reste à faire

1. Contrôler un échantillon des 67 paires `medium` ; traiter les 90 ascenseurs restants si besoin.
2. Ouvrir la PR.
3. Remettre `CLICKHOUSE_ALLOW_DROP=false` dans `.env.mcp` si l'écriture n'est plus nécessaire.

## Commentaire Linear

Publié sur MIRA-22 le 2026-12-05, en anglais, complété par un second commentaire après la relecture manuelle. Il donne les taux ci-dessus, les écarts avec le ticket et la liste des 553 ascenseurs non reliés, par cause :

| Cause | Ascenseurs |
|---|---|
| UUID absent de l'export IDFM | 43 |
| `ASC:RATP` absent de l'export IDFM | 5 |
| Gare Dispotrains non retrouvée dans l'export IDFM | 24 |
| Ni gare ni situation connues | 481 |

Liste à jour : `SELECT DISTINCT elevator_id FROM dispotrains_readings WHERE elevator_id NOT IN (SELECT dispotrains_id FROM elevator_id_map)`.
