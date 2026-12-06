# Données ascenseurs

## Sources

| Table | Contenu | Période | Lignes | Ascenseurs |
|---|---|---|---|---|
| `scratch.dispotrains_daily_2008` | Un statut par ascenseur et par jour | 2008-01-02 → 2012-09-15 | 497 k | 473 |
| `scratch.dispotrains_statuses` | Relevés horodatés Dispotrains | 2013-01-16 → 2026-11-24 | 23,5 M | 1 913 |
| `scratch.dispotrains_stations` | Référentiel gares et ascenseurs (JSON) | instantané 2026 | 311 gares | 1 002 |
| `default.lift_status_raw` | Export IDFM brut (JSON), script de collecte puis cron du Worker `mira` (pas encore déployé) | 2026-11-23 → 2026-12-05 après import | 4 982 avant import, 21 980 après | 1 000 |

Aucun fichier source ni script de chargement des tables `scratch.*` n'existe dans le dépôt.

## Couverture temporelle

### Dispotrains journalier, 2008 à 2012

| Année | Jours couverts | Ascenseurs | Disponible | Non transmis |
|---|---|---|---|---|
| 2008 | 345 | 383 | 72,6 % | 15,6 % |
| 2009 | 313 | 386 | 86,5 % | 1,1 % |
| 2010 | 325 | 409 | 87,7 % | 1,6 % |
| 2011 | 313 | 434 | 90,8 % | 1,4 % |
| 2012 | 222 (jusqu'au 15/09) | 463 | 90,9 % | 0,9 % |

Les années 2009 à 2011 comptent environ 50 jours manquants chacune, sans trou de plus de 6 jours : il s'agit probablement de jours non ouvrés (hypothèse non vérifiée). En 2008, 15,6 % de « Non transmis » : année peu fiable.

### Dispotrains horodaté, 2013 à 2026

| Année | Jours couverts | Ascenseurs / jour (moy.) | Relevés / ascenseur / jour |
|---|---|---|---|
| 2013 | 290 / 365 | 321 | 3,2 |
| 2014 | 359 / 365 | 327 | 3,2 |
| 2015 | 360 / 365 | 381 | 3,2 |
| 2016 | 363 / 366 | 411 | 3,2 |
| 2017 | 348 / 365 | 444 | 3,2 |
| 2018 | 362 / 365 | 481 | 3,0 |
| 2019 | 290 / 365 | 540 | 2,9 |
| 2020 | 200 / 366 | 554 | 2,9 |
| 2021 | 364 / 365 | 634 | 2,7 |
| 2022 | 360 / 365 | 680 | 2,3 |
| 2023 | 296 / 365 | 704 | 2,7 |
| 2024 | 320 / 366 | 816 | 2,7 |
| 2025 | 365 / 365 | 850 | 17,8 |
| 2026 | 244 (jusqu'au 24/11) | 805 | 62,1 |

Trous de plus de 15 jours :

| Début | Fin | Jours manquants |
|---|---|---|
| 2026-07-17 | 2026-10-08 | 84 |
| 2020-08-04 | 2020-10-08 | 66 |
| 2019-12-07 | 2020-02-05 | 61 |
| 2020-10-10 | 2020-12-02 | 54 |
| 2023-02-09 | 2023-03-26 | 46 |
| 2013-01-17 | 2013-02-26 | 41 |
| 2019-03-22 | 2019-04-22 | 32 |
| 2024-05-15 | 2024-06-03 | 20 |
| 2024-04-11 | 2024-04-28 | 18 |
| 2017-11-07 | 2017-11-23 | 17 |

Périodes exploitables pour une série continue : 2014 à 2018, 2021 à 2022, 2025. Entre le journalier (fin au 15/09/2012) et l'horodaté (début au 16/01/2013), il manque 4 mois.

### IDFM

Deux sources alimentent `lift_status_raw` :

| Source | Relevés | Format du `payload` |
|---|---|---|
| Script de collecte, dépôt privé `eliott-colin/data-scrapping-idfm`, dossier `data/raw` | 20 relevés du 2026-11-23 10:47 au 2026-12-05 02:06 UTC, 986 à 1 000 ascenseurs chacun | JSON compact, accents en clair |
| Cron `ingest` (MIRA-20) | 2026-11-24 23:30 et 2026-11-25 00:44, des essais | JSON avec espaces, accents échappés (`\u00e9`) |

Les deux formats se lisent de la même façon avec `JSONExtract*`.

`scripts/import-idfm-history.py <dossier data/raw> [--dry-run]` importe les relevés du script qui manquent, avec les identifiants `CLICKHOUSE_INGEST_*` de `apps/server/.env`. Il saute tout relevé dont le `fetched_at` (à la seconde) est déjà en base : les 3 premiers y étaient déjà.

Cadence du script : 1 à 2 relevés par jour à heures variables (souvent vers 2 h et 18 h UTC), aucun le 2026-12-01. L'objectif de 3 collectes par jour n'est pas tenu sur cette période.

Jusqu'au 2026-12-05, la collecte tournait dans GitHub Actions, sur le dépôt `data-scrapping-idfm`, qui enregistrait chaque relevé en JSON. Elle doit passer au cron du Worker `mira` sur Cloudflare (MIRA-20), qui écrira directement dans `lift_status_raw`. Ce cron n'est pas encore déployé : tant qu'il ne l'est pas, la table n'est alimentée que par l'import manuel. Les deux lignes du cron des 24 et 25/11 sont des essais.

**La nuit fausse les statuts.** Vers 2 h UTC, environ 33 % des ascenseurs sont `notavailable` avec `liftreason = liftFailure`, contre 5 à 7 % en journée (relevés du 26/11 : 327 la nuit, 52 à 18 h 40). C'est la fermeture nocturne des stations : sur les 327 « pannes » de 2 h 29 le 26/11, 282 sont disponibles à 18 h 40, et IDFM change leur état vers 1 h 30 puis le rétablit vers 5 h (heure de Paris). Dispotrains n'a pas cet effet (4,4 à 5,0 % hors service à toute heure). `elevator_availability_hourly` (MIRA-28) garde ces relevés tels quels.

Le job de prévision (`ml/forecast_job.py`), lui, ignore les relevés pris avant 6 h, heure de Paris, depuis le 2026-12-05. Avant ce filtre, la collecte espacée (1 à 2 relevés par jour, dont un la nuit) prolongeait la fausse panne de nuit jusqu'au relevé suivant, souvent vers 18 h. Timestral avait appris ce motif : 18 à 22 % des ascenseurs étaient prévus en panne entre 3 h et 13 h, contre environ 6 % en réalité. Avec le filtre, 5,5 à 5,8 % à toute heure (simulation locale du 2026-12-05 sur 955 ascenseurs). Le filtre prend effet au prochain `modal deploy ml/modal_job.py`.

Dispotrains et IDFM se recouvrent les 23 et 24 novembre 2026 : fenêtre utile pour valider la correspondance des statuts.

## Champs par source

| Notion | `dispotrains_statuses` | `dispotrains_daily_2008` | `dispotrains_stations` | `lift_status_raw` |
|---|---|---|---|---|
| ID ascenseur | `elevatorid` | `lift_code` | `elevators[].id` | `liftid` (UUID), `privateelevatorid` |
| Horodatage | `lastupdate` (Europe/Paris) | `day` | `elevators[].status.lastupdate` | `liftstateupdate` (sans fuseau), `fetched_at` |
| Statut | `state` (texte FR libre) | `status` (5 valeurs) | `elevators[].status.state` | `liftstatus`, `liftstate` (0/1/2) |
| Gare | absente | `station` | `name`, `displayname` | `zdcid`, `zdcname` |
| Situation | absente | `situation` | `elevators[].situation` | `liftsituation` |
| Direction | absente | `direction` | `elevators[].direction` | `liftdirection` |
| Position | absente | absente | `position` (souvent 0/0) | `centroidzdc` (gare) |

## Identifiants

- De juillet 2025 à juillet 2026, Dispotrains utilise des UUID en majuscules, identiques aux `liftid` IDFM : 527 des 570 correspondent exactement.
- Depuis octobre 2026, Dispotrains utilise le format `ASC:RATP:…`, identique au `privateelevatorid` IDFM : 390 des 404 `privateelevatorid` distincts correspondent exactement.
- `privateelevatorid` n'est renseigné que sur environ 40 % des lignes IDFM.
- Avant 2019, 605 identifiants dans d'autres formats : numériques (`1000`), `EMI ASC_00001`, `EQ11-A005-…`, texte libre. Aucun n'est dans `dispotrains_stations`. 452 d'entre eux existent comme `lift_code` dans `dispotrains_daily_2008`, qui fournit gare, situation et direction.

## Statuts

| Famille | Dispotrains (relevés) | IDFM `liftstatus` |
|---|---|---|
| Disponible | 21,87 M (92,9 %) | `available` (1) |
| Hors service, avec ou sans « jusqu'au JJ/MM/AAAA » | 1,06 M | `notavailable` (2) |
| Inconnu ce jour | 289 k | `unknown` (0) |
| Perturbation | 167 k | à trancher |
| Information non disponible | 87 k | `unknown` probable |
| Autre problème | 55 k | à trancher |
| En travaux | 15 k | `notavailable` probable |

Le journalier 2008 utilise `Disponible`, `Hors Service`, `En Travaux`, `Autre Problème`, `Non transmis`.

## Qualité

- 6 923 relevés avec `elevatorid` vide, 17 doublons (même ascenseur, même horodatage).
- De 91 à 99,6 % des relevés répètent l'état précédent selon l'année.
- Avant 2025, environ 3 relevés par jour, concentrés vers 8 h, 12 h, 15 h et 20 h : la nuit n'est pas observée.
- Depuis 2025, relevés quasi continus (17,7 M lignes sur deux ans) : changement de régime à neutraliser dans la série horaire.
