# Contributing to Mira

Contributions, feedback, and ideas are welcome. Mira is currently in active development.

## Repository layout

| Path | Purpose |
|---|---|
| `apps/server` | The `mira` Cloudflare Worker: Hono API under `/api`, the web assets and the ingest cron, powered by Mistral and the AI SDK |
| `apps/web` | React PWA with Vite, TanStack Router, TanStack Query and Hono RPC |
| `packages/ui` | Shared components and Mira design system (`@mira/ui`) |
| `packages/config` | Shared TypeScript configuration (`@mira/config`) |
| `ml` | Python project for Timestral forecasting, managed with uv |

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (version pinned in `package.json`)
- [uv](https://docs.astral.sh/uv/) and Python 3.12 for forecasting development
- A Mistral API key when running the assistant against the real model
- To run against real data: [Docker](https://docs.docker.com/get-docker/) with Compose, plus your own IDFM, PRIM and Mistral accounts (see [Run with real data](#run-with-real-data))

## Getting started

```bash
git clone https://github.com/mira-ahead/mira.git
cd mira
pnpm install
```

The installation generates typed environment files with Varlock and installs Git hooks with Husky.

### Environment variables

Each application declares its environment variables in a `.env.schema` file. Store local values in a `.env` file alongside it.

`apps/server/.env`:

```env
MISTRAL_API_KEY=your-key
```

`apps/web/.env` is optional:

```env
VITE_CHAT_MOCK=true
```

Mock mode allows frontend development without a Mistral API key.

After updating an environment schema, regenerate its types:

```bash
pnpm env:generate
```

`apps/server/.env.example` lists every variable the real app needs.

Never commit secrets or `.env` files containing credentials.

### Run with real data

The mock mode above needs no account. To run the real app (route search, live elevator statuses, Ask Mira) on your own machine, use a local ClickHouse and your own keys:

1. Create the accounts and get a key from each:
   - IDFM, on [data.iledefrance-mobilites.fr](https://data.iledefrance-mobilites.fr): the lift dataset (`etat-des-ascenseurs`) is restricted, so ask for access.
   - PRIM, on [prim.iledefrance-mobilites.fr](https://prim.iledefrance-mobilites.fr).
   - Mistral, on [console.mistral.ai](https://console.mistral.ai).
2. Copy the template and fill it in. Pick any passwords for the local ClickHouse:

   ```bash
   cp apps/server/.env.example apps/server/.env
   ```

3. Run the setup, then the app:

   ```bash
   pnpm setup:local
   pnpm dev
   ```

`pnpm setup:local` does the following, and stops with a message naming the variable or the step that failed:

1. Checks that every variable of `.env.example` is set, and that PRIM and Mistral accept their key.
2. Starts ClickHouse with `compose.yaml` (only when `CLICKHOUSE_URL` points to `localhost`) and waits until it answers.
3. Applies the live schema from `apps/server/sql/`, in dependency order: `lift-status-raw.sql`, `elevator-views.sql`, `forecasts.sql`. It leaves out `elevator-availability-hourly.sql` and `backtest.sql`, which only the forecasting code in `ml` reads.
4. Creates the `CLICKHOUSE_INGEST_USER` account on the local ClickHouse, with the right to insert into `lift_status_raw`.
5. Collects the IDFM lift statuses once, with the ingest code of the cron (`apps/server/src/ingest/ingest.ts`). It fails when IDFM returns fewer than 500 lifts, which means a wrong `IDFM_API_KEY`.

You can run it again at any time: the schema statements are idempotent and the data stays in the `mira_clickhouse-data` Docker volume, so each run only adds a new snapshot of the lift statuses. Options: `--skip-collect` (schema only), `--skip-key-checks` (offline), `--no-docker` (use the ClickHouse already at `CLICKHOUSE_URL`). Values are read from `apps/server/.env` and `apps/server/.env.local` as plain `KEY=value` lines, and the variables of your shell win.

**ClickHouse Cloud.** Set `CLICKHOUSE_URL` to the HTTPS endpoint of your service (for example `https://<host>:8443`) and `CLICKHOUSE_USER` / `CLICKHOUSE_PASSWORD` to a user that can create tables and views. Setup then skips Docker and does not create accounts: create the ingest account yourself, or set `CLICKHOUSE_INGEST_USER` to the same user.

**Forecasts.** The `forecasts` table starts empty: it is filled by the forecasting code in `ml`, not by the setup. See [Forecasting](#forecasting) to fill it on your machine. Without a forecast for a passage, Mira says it cannot verify that elevator and gives no probability, in the journey check and in Ask Mira.

Stop the local ClickHouse with `docker compose --env-file apps/server/.env down` (data stays), add `-v` to erase it. The default port is 8123: change the port of `CLICKHOUSE_URL` if it is taken. In several worktrees, they share one local ClickHouse and one `mira` Compose project.

### Observability

Mira uses [Langfuse](https://langfuse.com) to trace AI requests,
monitor latency, token usage and errors.

To enable tracing, add the following to `apps/server/.env.local`:

```env
LANGFUSE_PUBLIC_KEY=your-public-key
LANGFUSE_SECRET_KEY=your-secret-key
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

Langfuse is optional in local development and required in production.
The application and tests work without Langfuse credentials.

### Run locally

```bash
pnpm dev
```

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the web application and API |
| `pnpm dev:web` | Start the frontend only |
| `pnpm dev:server` | Start the API only |

The web application runs on `http://localhost:5173` and the API on `http://localhost:3000`.

### Several worktrees at once

In a new git worktree, run `pnpm setup:workspace` before `pnpm dev`. It copies your `.env` and `.env.local` files from the main checkout, then writes the worktree's own API and web ports to `apps/server/.env.development` and `apps/web/.env.development`, so several worktrees can run `pnpm dev` side by side. Running it again keeps the same ports.

When you're done with a worktree, `pnpm archive:workspace` stops the servers it runs and removes it, `node_modules` and env files included. The branch stays. It refuses to run in the main checkout or with uncommitted changes.

### Forecasting

```bash
uv sync --project ml
uv run --project ml python ml/try_timestral.py
```

#### Run the forecast job on your local ClickHouse

This runs the production code (`ml/forecast.py` for the model, `ml/forecast_job.py` for the job) against the ClickHouse of [Run with real data](#run-with-real-data), with real readings. Nothing is mocked. It needs `pnpm setup:local` done once.

1. **Collect readings.** The job reads `elevator_readings`, which `pnpm setup:local` fills with one snapshot of the IDFM lift statuses per run. The model needs a history, not a single point, so the real input is your own collection:
   - run `pnpm setup:local --skip-key-checks --no-docker` about once an hour for a day or more. A lift enters the input once it has readings, and is skipped when its last reading is older than 24 h;
   - or, if you already hold IDFM snapshots (`etat-ascenseurs_*.json`), load them with `python3 scripts/import-idfm-history.py <folder>`. This is the quickest way to get a long window.

   The job keeps the last 14 days, drops `unknown` statuses and readings before 06:00 in Paris, turns each lift into an hourly 0/1 series (`available` = 1) and fills the gaps with the last known value. It stops with a message if no lift has a usable series. How short a series the model accepts has not been measured yet.

2. **Configure.** `CLICKHOUSE_URL`, `CLICKHOUSE_USER` and `CLICKHOUSE_PASSWORD` come from `apps/server/.env`. Add the endpoint settings:

   ```bash
   cp ml/.env.example ml/.env
   ```

3. **Start the model endpoint**, the same FastAPI app that Modal serves (`ml/forecast_api.py`). The first start downloads `mistralai/Timestral-5M` from Hugging Face:

   ```bash
   uv sync --project ml
   uv run --project ml python ml/serve_local.py
   ```

4. **Run the job** in a second terminal:

   ```bash
   uv run --project ml python ml/forecast_job.py
   ```

   It prints the connection it uses, the number of input series, and what it wrote read back from ClickHouse: the model (`timestral-5m`), the generation time (`made_at`) and the first and last `target_hour`. A run writes 24 rows per lift: `target_hour` goes from the next full hour after `made_at` to 24 h later.

5. **Check the rows and Mira's read.** Query the table, then ask the API for a lift and a time inside the 24 h covered (`at` outside that window returns 400, and a forecast older than 24 h is ignored by the journey check):

   ```bash
   curl -s "http://localhost:8123/?user=mira&password=$CLICKHOUSE_PASSWORD" \
     --data-binary "SELECT elevator_id, made_at, target_hour, median, model FROM forecasts ORDER BY made_at DESC, target_hour LIMIT 5"
   pnpm dev:server
   curl -s "http://localhost:3000/elevators/<elevator_id>/forecast?at=<an ISO time inside the covered hours>"
   ```

**Connection settings.** The job takes the connection from `CLICKHOUSE_URL`: `http://localhost:8123` for the local Docker, `https://<host>:8443` (or 443) for ClickHouse Cloud, where the scheme decides between HTTP and HTTPS. Production keeps its Modal secret with `CLICKHOUSE_HOST` and `CLICKHOUSE_PORT`, which are always HTTPS and win over `CLICKHOUSE_URL` when set. Tables are `default.elevator_readings` and `default.forecasts`; set `FORECASTS_TABLE` to write elsewhere. To use a hosted endpoint instead of the local one, set `FORECAST_URL` and `FORECAST_TOKEN` to its URL and token.

Run the ML tests (the standard library only: no ClickHouse, model or `uv sync` needed). CI runs the same command and prints the number of tests run:

```bash
(cd ml && python3 -m unittest -v)
```

Build the historical evaluation dataset (see `mira-docs/mira-40.md`):

```bash
uv run --project ml python ml/evaluation/build_eval_dataset.py --start 2017-01-01 --end 2017-12-31
```

Replay the historical forecasts with Timestral and a persistence baseline (see `mira-docs/mira-41.md`):

```bash
uv run --project ml python ml/evaluation/run_backtest.py --start 2017-01-01 --end 2017-12-31 --model mistralai/Timestral-5M
```

Score the replay, write the report and store the run in ClickHouse (see `mira-docs/mira-42.md`; `--store` writes to ClickHouse):

```bash
uv run --project ml python ml/evaluation/report_backtest.py --run ml/out/backtest-mistralai-timestral-5m-2017-01-01_2017-12-31 --store
```

## Development checks

Run the following commands before submitting a pull request:

```bash
pnpm exec biome ci . --error-on-warnings
pnpm check-types
pnpm build
pnpm test
```

These checks also run automatically in GitHub Actions.

Use `pnpm check` to apply Biome formatting and automatic fixes locally.

API tests use Vitest and live alongside the source files in `apps/server`.

## Code conventions

- Follow the existing Biome and TypeScript configurations.
- Use kebab-case filenames, except where TanStack Router requires otherwise.
- Access environment variables through Varlock's generated types.
- Reuse shared UI components, design tokens and Phosphor icons.
- Keep accessibility in mind when implementing user interfaces.
- Keep changes focused and avoid unnecessary abstractions.
- Use the pnpm catalog for dependencies shared across workspaces.
- Write comments when they explain a non-obvious decision.

## Branches and commits

The core team tracks work in Linear. External contributors can use GitHub issues. Linear and Mistral Vibe are not required to contribute.

Use descriptive branch names:

```text
feat/mira-13-frontend-foundations
fix/chat-streaming
docs/contributing
```

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <description>
```

Examples:

```text
feat(ui): add journey navigation
fix(api): handle streaming errors
ci: run tests on pull requests
docs: update setup instructions
```

Reference the corresponding Linear or GitHub issue when applicable.

## Pull requests

- Discuss significant changes in an issue before starting.
- Create a branch from `main`.
- Keep pull requests focused on a single change.
- Explain the context, changes and testing instructions.
- Include screenshots for significant visual changes.
- Ensure all CI checks pass and obtain a teammate or maintainer review.

Pull requests are squash-merged into `main` to maintain a clean, linear commit history. The pull request title becomes the final commit message.

For stacked pull requests, merge the parent first, then rebase and retarget the dependent branch.

## Deployment

Mira runs as a single Cloudflare Worker named `mira`: the web app as static assets, the API under `/api` and the ingest cron (`apps/server/wrangler.jsonc`).

Cloudflare Workers Builds deploys every merge into `main`. The build command builds the web app, then `pnpm --filter server run deploy` runs `varlock-wrangler deploy`, which uploads the variables and secrets declared in `apps/server/.env.schema`. Set them as build variables and secrets in the Cloudflare dashboard.

To deploy by hand, run `pnpm run deploy` from the repository root, never `varlock-wrangler deploy` alone: it would publish whatever `apps/web/dist` holds.

## Writing

Documentation, issues, commits and pull requests are written in English. Keep them clear, concise and specific.