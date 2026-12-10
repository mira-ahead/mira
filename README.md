<p align="center">
  <img src=".github/assets/banner.png" alt="Mira — Every journey deserves a way." width="100%">
</p>

<h1 align="center">Mira</h1>

<p align="center">
  <strong>Mobility Intelligence & Route Anticipation</strong><br>
  <em>Predictive mobility for a more accessible world.</em>
</p>

<p align="center">
  <img alt="Status" src="https://img.shields.io/badge/status-in%20development-e8893a?style=flat-square&labelColor=1f2a5a">
  <img alt="Mistral AI" src="https://img.shields.io/badge/AI-Mistral-e8893a?style=flat-square&logo=mistralai&logoColor=white&labelColor=1f2a5a">
  <img alt="ClickHouse" src="https://img.shields.io/badge/data-ClickHouse-e8893a?style=flat-square&logo=clickhouse&logoColor=white&labelColor=1f2a5a">
  <img alt="Langfuse" src="https://img.shields.io/badge/observability-Langfuse-e8893a?style=flat-square&labelColor=1f2a5a">
</p>

---

> Built for [**Ahead of Time — Mistral × ClickHouse**](https://luma.com/clickh-mistral-hack-paris) — December 5, 2026, Paris.

<p align="start">
  <a href="https://luma.com/clickh-mistral-hack-paris">
    <img src=".github/assets/hackathon.jpg" alt="Mistral × ClickHouse Hackathon" width="220">
  </a>
</p>

## About

For a wheelchair user, one broken elevator can make an entire journey impossible.

Mira is a predictive mobility companion designed to anticipate accessibility disruptions, recommend alternative routes, and proactively monitor journeys.

Starting in Paris, designed for a more accessible world.

## How it works

→ **Forecast** — Estimate accessibility disruptions before departure.  
→ **Recommend** — Find routes tailored to individual mobility needs.  
→ **Monitor** — Proactively notify travelers when conditions change.

> Predictions communicate risk, not guarantees. Missing accessibility data is treated as unverified.

## Powered by

| Technology | Purpose |
|---|---|
| [Timestral](https://github.com/mistralai/timestral) | Predictive intelligence |
| [Mistral Large 4](https://mistral.ai) | Reasoning & recommendations |
| [ClickHouse](https://clickhouse.com) | Data & analytics |
| [Langfuse](https://langfuse.com) | Observability & evaluation |

## Getting started

```bash
git clone https://github.com/mira-ahead/mira
cd mira
pnpm install
pnpm dev
```

To run against real data with your own IDFM, PRIM and Mistral keys and a local ClickHouse, copy `apps/server/.env.example` to `apps/server/.env`, then run `pnpm setup:local` before `pnpm dev`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for environment variables, checks, and how we branch, commit and open pull requests.

## License and data

The code is released under the [MIT License](LICENSE). The data Mira uses (IDFM, PRIM, Dispotrains) is not covered by it and has its own terms: see [data sources](mira-docs/data-sources.md).
