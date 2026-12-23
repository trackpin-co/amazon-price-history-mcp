# `trackpin` (TypeScript / JavaScript SDK)

Official zero-dependency ESM & TypeScript SDK for the [TrackPin](https://trackpin.co) Amazon US price history & deal verdict API.

- Runs natively on **Node.js 20+** (and edge/browser `fetch` runtimes) with zero external dependencies and full `.d.ts` TypeScript definitions.
- Uses `Authorization: Bearer pk_...` (reads `TRACKPIN_API_KEY` automatically if omitted).
- Free tier: **50 requests/day**, no credit card required at <https://trackpin.co/developers/request?plan=free>. Pro is $29/mo (20,000 req/day), Business is $199/mo (250,000 req/day).

## Install

```bash
npm install trackpin
```

## Quickstart

```ts
import { TrackPinClient, RateLimitError } from "trackpin";

const client = new TrackPinClient({ apiKey: process.env.TRACKPIN_API_KEY });

// 1. Check an ASIN's verdict and normal price
const product = await client.getProduct("B01NBKTPTS", { history: false });
console.log(product.verdict.text, product.price.current_cents, product.price.reference_cents);

// 2. Filter live deals below normal selling price
const deals = await client.listDeals({
  category: "Kitchen",
  min_discount: 20,
  max_price_cents: 10000,
  in_stock: true,
  limit: 25,
});

// 3. Search by product title or amazon.com URL
const search = await client.searchProducts("air fryer", { limit: 10 });

// 4. Inspect remaining daily quota (unmetered)
const usage = await client.getUsage();
```

## Error Classes

- `AuthError` (`401` / `403`)
- `NotFoundError` (`404`, exposes `.tracking` when discovery metadata is returned)
- `RateLimitError` (`429`, exposes `.limit`, `.used`, `.window_s`, `.retry_after_s`)
- `TrackPinError` (base class with `.status`, `.code`, `.body`, `.rateLimit`)

## Links

- Docs & MCP guide: <https://trackpin.co/developers/mcp>
- Full REST reference: <https://trackpin.co/developers/docs>
- OpenAPI 3.1: <https://trackpin.co/openapi.yaml> · <https://trackpin.co/openapi.json>
