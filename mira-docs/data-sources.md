# Data sources

The MIT license in [LICENSE](../LICENSE) covers the code in this repository only. It does not cover the data below, which belongs to its publishers and has its own terms.

| Source | Where to get it | What Mira uses it for | In this repo? |
|---|---|---|---|
| IDFM open data, "État des ascenseurs" | [PRIM dataset page](https://prim.iledefrance-mobilites.fr/en/jeux-de-donnees/etat-des-ascenseurs), also listed on [data.gouv.fr](https://www.data.gouv.fr/datasets/etat-des-ascenseurs) | Current lift status per station. Stored raw in `default.lift_status_raw`, it feeds the forecast job and the hourly availability series. | No. Loaded separately. |
| PRIM (Navitia API) | [prim.iledefrance-mobilites.fr](https://prim.iledefrance-mobilites.fr) | Place search and journey data, called live from `apps/server/src/transit/prim.ts`. | No. Needs your own API key. |
| Dispotrains | [dispotrains.membrives.fr](https://dispotrains.membrives.fr) | Lift status history from 2008 to 2026, used to train and backtest the forecasts. | No. Loaded separately. |

## IDFM open data

- **Access:** the dataset is public, but its API goes through PRIM and needs an account and a key.
- **Terms:** PRIM says its data is published under the Mobility License, with some datasets under ODbL or Etalab. The data.gouv.fr listing shows no license for this dataset. Check the licence field on the PRIM dataset page before relying on one.
- **Attribution:** credit Île-de-France Mobilités as the source wherever Mira shows this data.
- **Redistribution:** do not publish raw exports until you have confirmed the licence. ODbL, if it applies, requires attribution and share-alike on derived databases.
- **Loaded separately:** `lift_status_raw` is filled by the ingest cron (`apps/server/src/ingest/ingest.ts`) and by `scripts/import-idfm-history.py`, which reads files from a private collection repository. No snapshot is committed.

## PRIM

- **Access:** create an account on PRIM and request an API key. Set it in `apps/server/.env`.
- **Terms:** use of the APIs is subject to the [PRIM Platform Terms of Use](https://prim.iledefrance-mobilites.fr/en/conditions-utilisation) and to the Mobility License for the data. Read the Platform Terms, in particular the article on producer-reusers, before storing or republishing results.
- **Redistribution:** Mira only passes live responses through. Do not commit API responses or keys.

## Dispotrains

- **Access:** Dispotrains is a third-party service. We found no published license or reuse terms for its data.
- **Attribution:** credit Dispotrains wherever Mira shows or reports results derived from it.
- **Redistribution:** not cleared. Treat the data as all rights reserved: do not commit or publish it until its maintainers give written permission.
- **Loaded separately:** the `scratch.dispotrains_*` tables were loaded outside the repository and no source file exists here. `data/dispotrains/` holds only the SQL and the manual match list that map Dispotrains IDs to IDFM IDs, not the readings themselves. The table layout is in [donnees.md](donnees.md) (French).

## What you need to run Mira

You need a PRIM API key and a ClickHouse instance already loaded with the tables above. The repository gives you neither the data nor the right to redistribute it.
