# Accès ClickHouse

## Depuis Claude Code (MCP)

`scripts/mcp-clickhouse.sh` lance le serveur MCP officiel `mcp-clickhouse` avec les variables de `.env.mcp`, à la racine du dépôt et ignoré par git.

Variables attendues dans `.env.mcp` : `CLICKHOUSE_HOST`, `CLICKHOUSE_PORT`, `CLICKHOUSE_SECURE`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE`.

Par défaut, le serveur MCP est en lecture seule. Deux variables optionnelles l'ouvrent :

| Variable | Effet |
|---|---|
| `CLICKHOUSE_ALLOW_WRITE_ACCESS=true` | Autorise `CREATE`, `INSERT` |
| `CLICKHOUSE_ALLOW_DROP=true` | Autorise aussi les opérations destructives, dont `CREATE OR REPLACE`, `DROP`, `TRUNCATE` |

Après toute modification de `.env.mcp`, reconnecter le serveur avec `/mcp` dans Claude Code : le processus ne relit pas le fichier.

## Compte `mcp_readonly`

Droits au 2026-12-05 (`SHOW GRANTS`) :

```sql
GRANT SELECT, INSERT, CREATE TABLE, CREATE VIEW, DROP TABLE, DROP VIEW, TRUNCATE ON default.* TO mcp_readonly
REVOKE INSERT, CREATE TABLE, CREATE VIEW, DROP TABLE, DROP VIEW, TRUNCATE ON default.lift_status_raw FROM mcp_readonly
GRANT SELECT ON scratch.* TO mcp_readonly
GRANT SELECT ON system.processes TO mcp_readonly
```

Le réglage `readonly` du compte a été passé à 0 pour permettre le chargement de MIRA-22. Malgré son nom, le compte peut donc écrire dans `default`, sauf dans `lift_status_raw`, protégée par la révocation.

**Attention :** avec `CLICKHOUSE_ALLOW_DROP=true`, le MCP peut supprimer toute table de `default` autre que `lift_status_raw`, dont les tables MIRA-22. Remettre `CLICKHOUSE_ALLOW_DROP=false` hors des phases de chargement.

## Depuis un script

`scripts/load-dispotrains.sh` lit `CLICKHOUSE_URL`, `CLICKHOUSE_USER` et `CLICKHOUSE_PASSWORD` dans `apps/server/.env` et passe les identifiants à `curl` par l'entrée standard, pour qu'ils n'apparaissent pas dans la liste des processus.

## Compte `ingest`

Prévu pour le cron du Worker `mira` (pas encore déployé) et utilisé par `scripts/import-idfm-history.py` (identifiants `CLICKHOUSE_INGEST_*` dans `apps/server/.env`). Il peut insérer dans `lift_status_raw` et, depuis le 2026-12-05, lire sa seule colonne `fetched_at` (`GRANT SELECT(fetched_at) ON default.lift_status_raw TO ingest`), pour que l'import saute les relevés déjà chargés.

Le port 8443 de `CLICKHOUSE_URL` n'était pas joignable depuis le poste de travail le 2026-12-05, le port 443 oui. Le script accepte une variable d'environnement `CLICKHOUSE_URL` qui remplace celle du `.env`, par exemple avec le port 443.
