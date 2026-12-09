# mira-docs

Informations partagées entre les membres du projet sur les données ascenseurs de Mira : sources, tables, décisions et points ouverts. Seules les informations utiles aux tickets en cours y figurent.

| Fichier | Contenu |
|---|---|
| [donnees.md](donnees.md) | Sources ClickHouse, champs, couverture temporelle, qualité |
| [acces-clickhouse.md](acces-clickhouse.md) | Accès au ClickHouse depuis Claude Code (MCP), droits du compte |
| [mira-28.md](mira-28.md) | Série horaire `elevator_availability_hourly` : lecture, décisions, vérifications |
| [mira-40.md](mira-40.md) | Jeu d'évaluation historique 2017 pour le backtest : règles de sélection, source, couverture, limites |
| [mira-41.md](mira-41.md) | Rejeu du backtest 2017 avec Timestral et une baseline de persistance : commande, contrat des résultats, échecs |
| [mira-42.md](mira-42.md) | Métriques du backtest : définitions, tables `backtest_*`, commande du rapport |
| [backtest-report.md](backtest-report.md) | Rapport du backtest 2017 (généré par `ml/evaluation/report_backtest.py`) |
| [mira-22.md](mira-22.md) | Chargement Dispotrains et correspondance avec IDFM : tables, règles, résultats, relecture |
| [mira-63.md](mira-63.md) | Dépendances ascenseurs de trajets réels : ce que PRIM et les données IDFM exposent, trois trajets tracés, recommandation |

## Tables ClickHouse du projet

| Table | Base | Rôle | Créée par |
|---|---|---|---|
| `lift_status_raw` | `default` | Export IDFM brut : relevés GitHub Actions importés jusqu'au 2026-12-05, puis cron du Worker `mira` (pas encore déployé) | MIRA-20, MIRA-39 |
| `dispotrains_statuses`, `dispotrains_daily_2008`, `dispotrains_stations` | `scratch` | Données Dispotrains brutes, chargées hors dépôt | inconnu |
| `elevator_readings` (vue) | `default` | Relevés IDFM découpés en colonnes, un par ascenseur et par collecte | MIRA-21 |
| `elevators` (vue) | `default` | Dernier relevé de chaque ascenseur IDFM | MIRA-21 |
| `dispotrains_readings` | `default` | Relevés Dispotrains dédupliqués | MIRA-22 |
| `elevator_id_map` | `default` | Correspondance Dispotrains → IDFM | MIRA-22 |
| `dispotrains_match_candidates` (vue) | `default` | Candidats de correspondance par gare | MIRA-22 |
| `dispotrains_manual_matches` | `default` | Correspondances relues (254 par Claude, avec niveau de confiance) | MIRA-22 |
| `backtest_runs`, `backtest_predictions`, `backtest_failures` | `default` | Résultats du backtest historique, séparés de `forecasts` | MIRA-42 |
| `elevator_availability_hourly` (vue) | `default` | Série horaire par ascenseur IDFM, Dispotrains et IDFM réunis, avec la disponibilité sur 24 h | MIRA-28 |

Mesures relevées le 2026-12-05. Les chiffres IDFM évoluent avec la collecte.

## Règles d'écriture

- Une information par endroit : les détails d'un ticket vont dans son fichier, les constats sur les sources dans `donnees.md`.
- Dater les mesures et distinguer faits vérifiés et hypothèses.
- Aucun identifiant, mot de passe ou contenu de `.env` dans ce dossier.
