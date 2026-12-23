# TrackPin — Amazon Price History & Deal Verdict MCP Server + SDKs

Official **read-only [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server** (`@trackpin/mcp-server`) and zero-dependency **TypeScript** (`trackpin`) & **Python** (`trackpin`) SDKs for the [TrackPin Amazon Price History & Deals API](https://trackpin.co/developers).

Built for **Claude Desktop, Claude Code, Cursor, Cline, Windsurf, deal bots, and e-commerce developers** who want clean JSON price history and real-vs-fake discount verdicts — without Keepa token-bucket math or Amazon PA-API sales gates.

## Packages

| Package | Registry | Runtime | Directory |
| --- | --- | --- | --- |
| **`@trackpin/mcp-server`** | npm | Node.js 20+ (zero deps, stdio MCP) | [`packages/mcp-server`](./packages/mcp-server) |
| **`trackpin`** (TypeScript / JS) | npm | Node.js 20+ / Edge / Browser (zero deps) | [`packages/sdk-ts`](./packages/sdk-ts) |
| **`trackpin`** (Python) | PyPI | Python 3.9+ (stdlib only, zero deps) | [`packages/sdk-python`](./packages/sdk-python) |

## Free Tier & Pricing

- **Free:** **50 requests/day** — no credit card required at [trackpin.co/developers/request?plan=free](https://trackpin.co/developers/request?plan=free)
- **Pro:** **$29/month** — **20,000 requests/day** + 4,000 live checks/day ([buy](https://trackpin.co/developers/buy?plan=pro))
- **Business:** **$199/month** — **250,000 requests/day** + 20,000 live checks/day ([buy](https://trackpin.co/developers/buy?plan=business))

Simple flat daily quotas — no hourly token expiry, no compressed integer CSV arrays, no Associate sales requirement. See [TrackPin vs. Keepa API](https://trackpin.co/developers/compare/keepa) and [TrackPin vs. Amazon PA-API](https://trackpin.co/developers/compare/amazon-pa-api).

---

## Quickstart: MCP Server (Claude, Cursor, Cline, Windsurf)

1. Get a free API key at <https://trackpin.co/developers/request?plan=free>.
2. Add TrackPin to your MCP client:

### Claude Code

```bash
claude mcp add trackpin \
  -e TRACKPIN_API_KEY=pk_your_api_key_here \
  -- npx -y @trackpin/mcp-server
```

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

### Available MCP Tools (Strictly Read-Only)

| Tool | Endpoint | Purpose |
| --- | --- | --- |
| `get_price_verdict` | `GET /api/v1/product/{asin}` | Current price, 45-day normal selling price, verdict (`great`/`good`/`normal`/`above`/`steady`/`early`), fake-discount listing claim check, stats, and step history. |
| `search_deals` | `GET /api/v1/deals` | Filter live or recently ended verified amazon.com deals priced below normal. |
| `search_products` | `GET /api/v1/search` | Search tracked products by title keywords, ASIN, or `amazon.com` / `amzn.to` / `a.co` URL. |
| `check_usage` | `GET /api/v1/usage` | Check current plan, daily quota used, remaining calls, and UTC reset time (unmetered). |

---

## Quickstart: TypeScript / JavaScript SDK

```bash
npm install trackpin
```

```ts
import { TrackPinClient } from "trackpin";

const client = new TrackPinClient({ apiKey: process.env.TRACKPIN_API_KEY });
const product = await client.getProduct("B01NBKTPTS", { history: false });
console.log(product.verdict.text, product.price.current_cents, product.price.reference_cents);
```

## Quickstart: Python SDK

```bash
pip install trackpin
```

```python
from trackpin import TrackPinClient

client = TrackPinClient()  # reads TRACKPIN_API_KEY from env
product = client.get_product("B01NBKTPTS", history=False)
print(product["verdict"]["text"], product["price"]["current_cents"])
```

---

## Documentation & Links

- **Developer Portal:** <https://trackpin.co/developers>
- **MCP & SDK Guide:** <https://trackpin.co/developers/mcp>
- **REST API Reference:** <https://trackpin.co/developers/docs>
- **OpenAPI 3.1 Spec:** <https://trackpin.co/openapi.yaml> · <https://trackpin.co/openapi.json>
- **Comparisons:** [vs. Keepa](https://trackpin.co/developers/compare/keepa) · [vs. CamelCamelCamel](https://trackpin.co/developers/compare/camelcamelcamel) · [vs. Amazon PA-API](https://trackpin.co/developers/compare/amazon-pa-api) · [vs. Rainforest & Oxylabs](https://trackpin.co/developers/compare/rainforest-oxylabs)
