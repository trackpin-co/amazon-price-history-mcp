---
name: trackpin-price-history
description: Verify amazon.com prices against 45-day normal selling prices, audit crossed-out List Price discounts, and find real Amazon deals using TrackPin's read-only MCP server or REST API.
homepage: https://trackpin.co/developers/mcp
---

# TrackPin Price History & Deal Verdict Skill

## When to Use

- A user asks whether an Amazon US price is actually a good deal or inflated before a sale.
- You need historical min/max/average price data or step-chart history for an ASIN.
- You need to find genuinely discounted amazon.com products filtered by category, price, discount %, or star rating.

## MCP Tools (`@trackpin/mcp-server`)

All tools are strictly read-only (`readOnlyHint: true`):

- `get_price_verdict(asin, include_history?, live?, live_timeout_ms?, discover?)` -> `GET /api/v1/product/{asin}`
- `search_deals(state?, min_discount?, max_discount?, category?, min_price_cents?, max_price_cents?, min_price?, max_price?, in_stock?, seen_within_hours?, min_rating?, min_reviews?, min_history_days?, lowest_seen?, include_suspect?, sort?, limit?, cursor?)` -> `GET /api/v1/deals`
- `search_products(q, limit?)` -> `GET /api/v1/search`
- `check_usage()` -> `GET /api/v1/usage` (unmetered)

## Interpreting Verdicts

- `great`: 15%+ below normal price
- `good`: 5%–15% below normal price
- `normal`: within 5% of normal price
- `above`: 5%+ above normal price
- `steady`: product has held one price across observations
- `early`: fewer than 14 days of price history

Always inspect `verdict.evidence` (`strong`, `moderate`, `thin`, `none`), `verdict.stale`, and `verdict.suspect` before recommending a deal.

## Getting an API Key

Free tier: 50 requests/day, no credit card: <https://trackpin.co/developers/request?plan=free>
