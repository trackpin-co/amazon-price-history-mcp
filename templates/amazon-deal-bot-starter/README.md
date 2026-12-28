# Amazon Price Drop Alert Bot (Discord & Telegram)

Zero-dependency Node.js 20+ starter bot that monitors **verified Amazon price drops** across **US, UK & DE (4M+ products)** and posts real deals to Discord and/or Telegram — filtering out inflated "List Price" fake discounts automatically.

No broken PA-API 5.0 credentials, no Amazon Associates 10-sale cliff, and no fragile HTML scrapers.

## Quick Start (2 Minutes)
1. Get a free TrackPin API key (50 req/day): https://trackpin.co/developers/request?plan=free  
   *(Need UK/DE markets, 20k req/day, or up to 200 deals/call? See Pro ($29/mo): https://trackpin.co/developers/pricing)*
2. Copy `.env.example` to `.env` and set `TRACKPIN_API_KEY` + `DISCORD_WEBHOOK_URL` (or Telegram token/chat ID).
3. Run:
   ```bash
   npm start
   ```
4. Or deploy in 1 click to Railway / Render / Fly.io using the included `Dockerfile`.

Test any ASIN live without signing up first: https://trackpin.co/developers/playground
