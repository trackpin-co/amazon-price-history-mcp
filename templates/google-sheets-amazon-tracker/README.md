# Google Sheets Amazon Price Tracker (Fixes Broken `=IMPORTXML()` `#N/A`)

Amazon blocks Google Sheets `=IMPORTXML()` with CAPTCHAs and `#N/A` errors. This lightweight Google Apps Script gives you reliable custom functions powered by TrackPin's 4M+ product catalog (US, UK & DE) with 30-minute built-in caching:

- `=TRACKPIN_PRICE(A2)` — current Amazon price
- `=TRACKPIN_NORMAL(A2)` — 45-day normal selling price (catches fake list-price discounts)
- `=TRACKPIN_VERDICT(A2)` — plain verdict (`Great price`, `Good price`, `Normal price`, `Above normal`)
- **TrackPin → Batch Refresh Selected ASINs** — updates 50 ASINs in one fast call (Pro/Business)

## Setup (90 Seconds)
1. Open your Google Sheet → **Extensions → Apps Script**.
2. Paste the contents of [`Code.gs`](./Code.gs) and click **Save**.
3. Reload the spreadsheet → click **TrackPin → Set API Key**.
4. Grab a free API key (50 req/day) at https://trackpin.co/developers/request?plan=free (or Pro $29/mo for UK/DE + 50-ASIN batch refresh).
