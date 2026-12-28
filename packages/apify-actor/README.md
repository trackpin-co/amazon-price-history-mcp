# Amazon Price History & Deal Verdicts (TrackPin)

Get clean **Amazon US, UK & DE (4M+ tracked products) (`amazon.com (US), amazon.co.uk (UK), and amazon.de (DE)`) price history**, **45-day normal selling prices**, **crossed-out List Price audits**, and **verified deal screening** in JSON, CSV, or Excel — without fragile HTML scrapers, residential proxies, or decoding Keepa's minute-encoded CSV integer arrays.

Powered by the official [TrackPin API](https://trackpin.co/developers). Runs on lightweight Node.js (no headless browser, ~128 MB RAM, sub-second lookups).

## What this Actor does (3 Modes)

1. **ASIN / URL Price History Lookup (`mode: "asins"`)**
   - Pass any list of Amazon US ASINs (e.g. `B01NBKTPTS`) or full `amazon.com/dp/...` product links.
   - Returns current price, **45-day normal selling price**, plain-English verdict (`great`, `good`, `normal`, `above`, `steady`, `early`), **crossed-out list-price verification** (`holds_up`, `smaller`, `not_below_normal`), all-time min/max/avg stats, and step-chart `history[]` intervals.
   - Optional real-time `liveCheck` directly on `amazon.com` and automatic `discoverUntracked` for newly requested ASINs.
2. **Verified Amazon Deals Screener (`mode: "deals"`)**
   - Filter live or 14-day archived Amazon US deals strictly by their **real discount below 45-day normal price** (not fake inflated list prices).
   - Filter by `category`, `minDiscount`, `minPriceUsd` / `maxPriceUsd`, `inStockOnly`, `minRating`, `minReviews`, `minHistoryDays`, and `lowestSeenOnly` (45-day lows).
3. **Product Keyword Search (`mode: "search"`)**
   - Resolve product titles or Amazon URLs to tracked ASINs with current prices, normal prices, and deal verdicts.

## Why TrackPin instead of Keepa / raw Amazon scrapers?

- **No proxy bans or CAPTCHAs:** Backed by TrackPin's pre-indexed price-history engine.
- **No Keepa token math or CSV decoding:** Every price is returned in clean USD dollars & integer cents, with ISO-8601 timestamps and ready-to-use deal verdicts.
- **No Amazon PA-API 5.0 sales gating:** Works immediately without an Amazon Associates account or 3-sales/180-day threshold.

## Authentication & Pricing

- **Managed Pay-Per-Event (when enabled on Apify Store):** Leave `apiKey` blank and pay only for valid items returned — Apify handles billing and budget caps automatically.
- **Bring Your Own TrackPin Key:** Paste your `pk_...` key into `apiKey`:
  - **Free:** 50 requests/day, 30-day history (no credit card) → [Get a free key](https://trackpin.co/developers/request?plan=free)
  - **Starter ($9/month):** 1,000 requests/day, full history, 50 live checks/day & on-demand ASIN discovery → [Upgrade to Starter](https://trackpin.co/developers/buy?plan=starter)
  - **Pro ($29/month):** 20,000 requests/day, full history, 4,000 live checks/day → [Full pricing](https://trackpin.co/developers/pricing)

## Also available outside Apify

- **Hosted Remote MCP Server (Claude / Cursor / AI Agents):** `https://trackpin.co/api/mcp` ([setup docs](https://trackpin.co/developers/mcp))
- **Official TypeScript SDK:** `npm install trackpin`
- **Official Python SDK:** `pip install trackpin`
- **Direct REST API & OpenAPI 3.1:** [trackpin.co/developers/docs](https://trackpin.co/developers/docs)

## Scope & Limitations

- Covers **amazon.com (US)** only.
- Tracks one primary buy-box / listing price series (does not include Best Sellers Rank or third-party FBA seller offer counts).
