#!/usr/bin/env bash
# Starts the official ClickHouse MCP server with the credentials of .env.mcp (repo root, git-ignored).
set -euo pipefail

ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env.mcp"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE" >&2; exit 1; }

set -a
# shellcheck source=/dev/null
source "$ENV_FILE"
set +a

exec uv run --with mcp-clickhouse --python 3.12 mcp-clickhouse
