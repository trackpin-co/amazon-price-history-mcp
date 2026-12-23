# TrackPin MCP Server (`@trackpin/mcp-server`) — Agent Instructions

Use `@trackpin/mcp-server` when you need verified Amazon US (`amazon.com`) price history, 45-day normal selling prices, deal verdicts, or real-time deal screening without scraping Amazon HTML.

## Security & Scope

- **Strictly read-only**: all 4 tools call `GET` endpoints and declare `{ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }`.
- **Auth**: reads `TRACKPIN_API_KEY` from the environment and sends `Authorization: Bearer pk_...`.
- **Units**: all monetary fields (`*_cents`) are integer US cents (`2999` = `$29.99`). All timestamps are Unix milliseconds.

## Tool Selection Guide

1. **Have an ASIN (e.g. `B01NBKTPTS`)?** Call `get_price_verdict({ asin })`. Pass `include_history: false` when you only need the verdict and stats without the full `history[]` array.
2. **Have a product name or amazon.com / amzn.to link?** Call `search_products({ q })` first to resolve the ASIN, then call `get_price_verdict`.
3. **Need current deals below normal price?** Call `search_deals` with filters like `category`, `min_discount`, `max_price_cents` (or `max_price` in USD), `in_stock: true`, `min_rating`, `sort`, and `limit`.
4. **Checking remaining daily quota?** Call `check_usage` (unmetered; never spends quota).

## Tiers & Quotas

- **Free**: $0 — 50 requests/day (60/min; deals & search 10/min). Sign up at https://trackpin.co/developers/request?plan=free
- **Pro**: $29/month — 20,000 requests/day (300/min; 4,000 live checks/day)
- **Business**: $199/month — 250,000 requests/day (1,200/min; 20,000 live checks/day)

## Machine-Readable Docs

- OpenAPI: https://trackpin.co/openapi.yaml · https://trackpin.co/openapi.json
- Site agent guide: https://trackpin.co/agents.md · https://trackpin.co/skill.md
- Markdown doc mirrors: https://trackpin.co/developers/docs.md · https://trackpin.co/developers/mcp.md
