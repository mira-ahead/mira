# MIRA-22 · Load Dispotrains and match its elevators to IDFM

Repris par Eliott Colin le 2026-12-05 (précédemment assigné à Souley). Branche `eliott_/mira-22-load-dispotrains-and-match-its-elevators-to`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `data/dispotrains/readings.sql` | Table `dispotrains_readings` |
| `data/dispotrains/manual-matches.sql` + `.csv` | Table `dispotrains_manual_matches`, alimentée par le CSV relu |
| `data/dispotrains/match-candidates.sql` | Vue `dispotrains_match_candidates` : paires ancien identifiant × ascenseur IDFM de la même gare, avec score |
| `data/dispotrains/elevator-id-map.sql` | Table `elevator_id_map` |
| `data/dispotrains/manual-review.sql` | Export `manual-review.csv` : 3 meilleurs candidats par ascenseur rattaché à la gare seulement |
| `scripts/load-dispotrains.sh` | Exécute tout dans l'ordre |

Chaque étape utilise `CREATE OR REPLACE` : un rejeu remplace les tables sans doublon. Tables créées le 2026-12-05 via le MCP (compte `mcp_readonly`, droits d'écriture sur `default` sauf `lift_status_raw`). Contrôles passés : 23 539 411 lignes, 0 doublon, 1 359 correspondances, aucune ligne sans `station_id`.

## `elevator_id_map`

`dispotrains_readings` : colonnes `elevator_id`, `station`, `read_at`, `state` (brut). `station` est vide pour 1 056 ascenseurs (18,8 M relevés), surtout les UUID de 2025-2026 : Dispotrains ne fournit pas leur gare, elle s'obtient par `elevator_id_map.station_id`.

Colonnes de `elevator_id_map` : `dispotrains_id`, `elevator_id` (IDFM `liftid`, vide si `station`), `station_id` (IDFM `zdcid`), `match`.

| `match` | Règle | Ascenseurs |
|---|---|---|
| `exact` | UUID Dispotrains (2025-07 → 2026-07) = `liftid`, casse ignorée | 527 |
| `exact` | `ASC:RATP:…` (depuis 2026-10) = `privateelevatorid` | 390 |
| `manual` | Paire relue dans `manual-matches.csv` | 0 pour l'instant |
| `name` | Même gare, situation + direction proches (Jaccard ≥ 0,6, écart ≥ 0,2 avec le 2ᵉ) | 98 |
| `station` | Même gare, ascenseur exact incertain | 344 |
| non relié | | 553 |

Normalisation des gares : accents et casse ignorés, `ST` → `Saint`, parenthèses retirées, mots `gare`, `paris`, `rer`, `sncf`, `metro`, `m14`, `t2`, `t4` ignorés, deux alias (`Les Courtilles`, `Torcy Marne-la-Vallée`).

Pour MIRA-28 : une série par ascenseur ne doit lire que `exact`, `manual` et `name`. Les lignes `station` servent au niveau gare.

## Couverture (part des relevés)

| Période | Ascenseur exact | Gare seulement | Non relié |
|---|---|---|---|
| 2013-2018 | 16,7 % | 67,8 % | 15,5 % |
| 2019-2024 | 14,5 % | 43,9 % | 41,6 % |
| 2025 | 83,4 % | 4,1 % | 12,5 % |
| 2026 | 90,9 % | 0,9 % | 8,3 % |

Les non reliés de 2019-2024 sont surtout des identifiants (`PMR 1067`, `545202 - ASC.PMR 4614`, `EQ11-A001-…`) absents de toutes les tables `scratch` : ni gare ni situation. Pistes testées sans résultat : numéro final de l'identifiant, préfixe à 6 chiffres, pannes simultanées pendant la bascule de juillet 2025.

## Relecture manuelle

1. Lancer `scripts/load-dispotrains.sh`.
2. Ouvrir `data/dispotrains/manual-review.csv` (344 ascenseurs, 882 lignes).
3. Pour chaque ascenseur identifiable, copier `dispotrains_id,elevator_id` dans `manual-matches.csv`.
4. Relancer le script : les paires passent en `manual`.

## Points du ticket remis en question

1. Période : données 2013 → 2026, pas 2013 → 2018. Tout est chargé.
2. « Don't share ids » : faux depuis juillet 2025 (UUID = `liftid`, puis `ASC:RATP` = `privateelevatorid`).
3. Aucun fichier source dans le dépôt : contrôle fait contre `scratch.dispotrains_statuses` (23 546 351 − 6 923 identifiants vides − 17 doublons = 23 539 411).
4. Gare absente des relevés : reprise de `dispotrains_daily_2008` et `dispotrains_stations`.
5. `match` étendu à `name` et `station`, colonne `station_id` ajoutée.
6. Le besoin réel d'historique par ascenseur est à revoir : Timestral ne lit que 14 jours de contexte dans `ml/try_timestral.py`. L'historique long sert surtout au backtest, qui n'exige pas l'identifiant IDFM.

## Reste à faire

1. Générer `manual-review.csv` (`scripts/load-dispotrains.sh`) et faire la relecture manuelle.
2. Ouvrir la PR.
3. Remettre `CLICKHOUSE_ALLOW_DROP=false` dans `.env.mcp` si l'écriture n'est plus nécessaire.

## Commentaire Linear

Publié sur MIRA-22 le 2026-12-05, en anglais. Il donne les taux ci-dessus, les écarts avec le ticket et la liste des 553 ascenseurs non reliés, par cause :

| Cause | Ascenseurs |
|---|---|
| UUID absent de l'export IDFM | 43 |
| `ASC:RATP` absent de l'export IDFM | 5 |
| Gare Dispotrains non retrouvée dans l'export IDFM | 24 |
| Ni gare ni situation connues | 481 |

Liste à jour : `SELECT DISTINCT elevator_id FROM dispotrains_readings WHERE elevator_id NOT IN (SELECT dispotrains_id FROM elevator_id_map)`.
