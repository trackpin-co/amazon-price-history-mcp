# `@trackpin/mcp-server`

Official **read-only** [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for the [TrackPin](https://trackpin.co) Amazon US price history & deal verdict API.

- **Zero external runtime dependencies** — pure Node.js 20+ ESM JSON-RPC 2.0 stdio server (`2024-11-05` & `2025-03-26`).
- **Strictly read-only** — exposes only 4 read-only GET endpoints, each annotated with `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: true`. Never rotates keys or mutates account state.
- **Free tier** — 50 requests/day, no credit card required at [trackpin.co/developers/request?plan=free](https://trackpin.co/developers/request?plan=free). Pro is $29/mo (20,000 req/day) and Business is $199/mo (250,000 req/day).

## Quick Setup

Get a free API key at <https://trackpin.co/developers/request?plan=free>, then add this server to your MCP client:

### Claude Desktop / Cursor / Cline / Windsurf

```json
{
  "mcpServers": {
    "trackpin": {
      "command": "npx",
      "args": ["-y", "@trackpin/mcp-server"],
      "env": {
        "TRACKPIN_API_KEY": "pk_your_api_key_here"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add trackpin -e TRACKPIN_API_KEY=pk_your_api_key_here -- npx -y @trackpin/mcp-server
```

## Tools

| Tool | Endpoint | Quota | Purpose |
| --- | --- | --- | --- |
| `get_price_verdict` | `GET /api/v1/product/{asin}` | 1 req (5 with `live: true` on Pro/Business) | Current price, 45-day normal price, verdict (`great`/`good`/`normal`/`above`/`steady`/`early`), listing claim check, stats, and step-chart history. |
| `search_deals` | `GET /api/v1/deals` | 1 req | Filter live or recently ended (14-day archive) amazon.com deals below normal selling price. |
| `search_products` | `GET /api/v1/search` | 1 req | Search tracked amazon.com products by title keywords (>=3 chars), ASIN, or amazon.com / amzn.to / a.co URL. |
| `check_usage` | `GET /api/v1/usage` | Unmetered (0 req) | Inspect your plan, daily requests used, remaining quota, and next 00:00 UTC reset. |

## Environment Variables

- `TRACKPIN_API_KEY` (required): Your TrackPin API key (`pk_...`), sent as `Authorization: Bearer pk_...`.
- `TRACKPIN_API_BASE` (optional): Override API origin (defaults to `https://trackpin.co`).

## Links

- MCP & SDK docs: <https://trackpin.co/developers/mcp>
- API reference: <https://trackpin.co/developers/docs>
- OpenAPI 3.1: <https://trackpin.co/openapi.yaml> · <https://trackpin.co/openapi.json>
- Agent instructions: <https://trackpin.co/agents.md> · <https://trackpin.co/skill.md>
