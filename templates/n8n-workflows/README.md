# Free n8n Amazon Price Monitoring Templates (Zero Custom Nodes Required)

Import any JSON file directly into **n8n Cloud or Self-Hosted** (**Workflows → Import from File**) and set `TRACKPIN_API_KEY` in your n8n environment variables:

1. **[`amazon-price-drop-discord-alert.json`](./amazon-price-drop-discord-alert.json)** — Polls verified 30%+ drops every 30 min (filtering fake list prices) and posts rich alerts to Discord.
2. **[`daily-amazon-deals-to-google-sheets.json`](./daily-amazon-deals-to-google-sheets.json)** — Exports daily 45-day low Amazon deals (US, UK, or DE) ready to append to Google Sheets / Airtable.
3. **[`competitor-asin-batch-monitor-slack.json`](./competitor-asin-batch-monitor-slack.json)** — Checks up to 50 competitor/watchlist ASINs in one `POST /api/v1/products/batch` call (Pro+) and alerts Slack on real drops.

- Try any ASIN live with zero signup: https://trackpin.co/developers/playground
- Calculate Keepa vs. TrackPin API cost: https://trackpin.co/developers/tools/keepa-token-calculator
- Earn 30% recurring rev-share on client builds: https://trackpin.co/developers/affiliates
