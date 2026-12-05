# MIRA-28: Build the hourly availability series

Vue `elevator_availability_hourly`, SQL dans `apps/ingest/sql/elevator-availability-hourly.sql`. Version combinée le 2026-12-05 : la technique de calcul de la PR #28 (Yunoo) et les choix ci-dessous.

## Lecture

```sql
SELECT hour, available, source, availability_24h
FROM elevator_availability_hourly
WHERE elevator_id = '<liftid IDFM>'
ORDER BY hour
```

Toujours filtrer sur `elevator_id` : la vue calcule par tableaux groupés par ascenseur, et ClickHouse applique ce filtre avant le calcul. Lecture d'un ascenseur en moins d'une seconde, même pour la série la plus longue (120 695 heures). Sans filtre, la vue calcule les 1 000 ascenseurs (36 M lignes).

| Colonne | Contenu |
|---|---|
| `elevator_id` | `liftid` IDFM |
| `hour` | Début de l'heure, en UTC |
| `available` | 0 à 1 ; `NULL` si l'état est inconnu ou date de plus de 48 h |
| `source` | `dispotrains` ou `idfm` : source du dernier relevé utilisé |
| `availability_24h` | Moyenne des heures connues parmi l'heure et les 23 précédentes, `NULL` si aucune n'est connue. Série prévue par Timestral. |

## Décisions (validées le 2026-12-05)

1. Relevés de nuit IDFM gardés tels quels (voir `donnees.md`) : le modèle de prévision apprend le motif.
2. États : `Disponible` et `available` = 1 ; `Hors service`, `Perturbation`, `Autre problème`, `En travaux` et `notavailable` = 0 ; `Inconnu ce jour`, `Information non disponible` et `unknown` = `NULL`.
3. Correspondances Dispotrains : `exact`, `name` et `manual` de confiance `high`. Les 67 paires `medium` sont exclues jusqu'à contrôle, les rattachements `station` aussi.
4. Un état tient jusqu'au relevé suivant, 48 h au plus, puis `NULL`. Sans limite, le trou Dispotrains de 84 jours (juillet à octobre 2026) serait rempli par un état vieux de trois mois. La ligne horaire existe toujours.
5. Heure avec plusieurs relevés : moyenne des relevés de l'heure. Heures suivantes : dernier état de cette heure.
6. `hour` en UTC.
7. Vue, pas table.

## Vérifications (2026-12-05)

- `scripts/test-availability-hourly.sh` : 9 vérifications sur des relevés fixes, en lecture seule (nuit gardée, inconnu à `NULL`, limite de 48 h, exclusion `medium`, 12 h sur 24 = 0,5…).
- Données réelles : 1 000 ascenseurs, 36 257 864 lignes, aucun trou ni doublon, `availability_24h` entre 0 et 1, Barbès ASC_2 à 0 pendant les 22 heures entre ses relevés du 24/11.

## Point de vigilance

Le cron collecte à 9 h 35, 14 h 35 et 20 h 35 (heure de Paris), sans relevé de nuit : l'état de 20 h 35 couvre la nuit. Dans l'historique, les relevés de nuit prolongent une « panne » nocturne jusqu'au relevé suivant, parfois une journée entière quand la collecte était espacée.
