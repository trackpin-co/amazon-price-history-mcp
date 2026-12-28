# TrackPin — Amazon Price History MCP Server & SDKs

[![npm @trackpin/mcp-server](https://img.shields.io/npm/v/%40trackpin%2Fmcp-server?label=%40trackpin%2Fmcp-server)](https://www.npmjs.com/package/@trackpin/mcp-server)
[![npm trackpin](https://img.shields.io/npm/v/trackpin?label=npm%20trackpin)](https://www.npmjs.com/package/trackpin)
[![PyPI trackpin](https://img.shields.io/pypi/v/trackpin?label=pypi%20trackpin)](https://pypi.org/project/trackpin/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Official, strictly read-only **Model Context Protocol (MCP) server** (hosted Streamable HTTP + local stdio) and zero-dependency **TypeScript** and **Python** SDKs for the [TrackPin Amazon Price History API](https://trackpin.co/developers).

Verify whether any **amazon.com** price is a real deal against its **45-day normal selling price**, inspect crossed-out list-price claims, pull step-chart price history, and screen live Amazon deals — in plain JSON with flat daily quotas (no Keepa token math, no HTML scraping, no Amazon Associates PA-API sales gating).

## Quickstart: Hosted Remote MCP (Zero Install)

Connect directly to our hosted **Streamable HTTP** MCP server at `https://trackpin.co/api/mcp` (MCP Server Card at [`/.well-known/mcp/server-card.json`](https://trackpin.co/.well-known/mcp/server-card.json)).

### Claude Code
```bash
claude mcp add --transport http trackpin https://trackpin.co/api/mcp \
  --header "Authorization: Bearer pk_your_api_key_here"
```

### Cursor / Windsurf / Streamable HTTP Clients
```json
{
  "mcpServers": {
    "trackpin": {
      "url": "https://trackpin.co/api/mcp",
      "headers": {
        "Authorization": "Bearer pk_your_api_key_here"
      }
    }
  }
}
```

Get a free API key (**50 requests/day**, no credit card): https://trackpin.co/developers/request?plan=free

---

## Alternative: Local stdio MCP Server (`@trackpin/mcp-server`)

Zero external runtime dependencies (Node.js 20+):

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

## Read-Only MCP Tools

Every tool declares `{ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }`:

| Tool | Endpoint | Description |
|---|---|---|
| `get_price_verdict` | `GET /api/v1/product/{asin}` | Current price, 45-day normal price, verdict (`great`, `good`, `normal`, `above`, `steady`, `early`), list-price claim check, stats, and step-chart history |
| `search_deals` | `GET /api/v1/deals` | Filter verified live or 14-day archived Amazon deals by category, discount %, price range, stock, rating, and cursor pagination |
| `search_products` | `GET /api/v1/search` | Search tracked products by title words, ASIN, or `amazon.com` / `amzn.to` / `a.co` URL |
| `check_usage` | `GET /api/v1/usage` | Inspect plan, daily requests used, remaining quota, and UTC reset (unmetered — 0 requests) |

## Official SDKs (Zero Dependencies)

- **TypeScript / Node.js 20+**: `npm install trackpin` — [packages/sdk-ts](./packages/sdk-ts)
- **Python 3.9+**: `pip install trackpin` — [packages/sdk-python](./packages/sdk-python)

## Plans & Pricing

| Plan | Price | Daily Quota | Rate Limit | Live Checks & Discovery | Price History |
|---|---|---|---|---|---|
| **Free** | $0 | 50 req/day | 60/min | Stored only | Last 30 days |
| **Starter** | $9/month | 1,000 req/day | 120/min | 50 live checks/day + ASIN discovery | Full history |
| **Pro** | $29/month | 20,000 req/day | 300/min | 4,000 live checks/day + ASIN discovery | Full history |
| **Business** | $199/month | 250,000 req/day | 1,200/min | 20,000 live checks/day + ASIN discovery | Full history |

- Full pricing & self-serve Stripe checkout: https://trackpin.co/developers/pricing
- TrackPin vs. Keepa API comparison: https://trackpin.co/developers/compare/keepa
- Full API docs & OpenAPI 3.1: https://trackpin.co/developers/docs · https://trackpin.co/openapi.json

## License

MIT


## Starter Kits, Google Sheets & n8n Templates

- **[Amazon Deal Alert Bot (Discord & Telegram)](./templates/amazon-deal-bot-starter)** — Zero-dependency Node.js bot with Docker support across US, UK & DE (4M+ products)
- **[Google Sheets Amazon Price Tracker](./templates/google-sheets-amazon-tracker)** — Copy-paste Apps Script (`=TRACKPIN_PRICE()`, `=TRACKPIN_NORMAL()`, `=TRACKPIN_VERDICT()`) replacing broken `=IMPORTXML()` `#N/A` formulas
- **[3 Free n8n Workflow Templates](./templates/n8n-workflows)** — Discord deal alerts, daily deals to Sheets, and batch competitor ASIN monitor for Slack
- **[Zero-Signup Live Playground](https://trackpin.co/developers/playground)** · **[Keepa Token Cost Calculator](https://trackpin.co/developers/tools/keepa-token-calculator)** · **[30% Recurring Partner Program](https://trackpin.co/developers/affiliates)**
