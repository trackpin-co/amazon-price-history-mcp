/**
 * Amazon Price Drop Alert Bot for Discord & Telegram (US, UK & DE)
 * Powered by TrackPin API (https://trackpin.co/developers) — zero scraping,
 * zero PA-API 5 / Creators API sales cliff, fake list-price discounts filtered.
 */

const MARKET_META = {
  us: { symbol: "$", domain: "amazon.com", prefix: "" },
  uk: { symbol: "£", domain: "amazon.co.uk", prefix: "/uk" },
  de: { symbol: "€", domain: "amazon.de", prefix: "/de" },
};

export function formatMoney(cents, market = "us") {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return "N/A";
  const sym = (MARKET_META[market] ?? MARKET_META.us).symbol;
  return `${sym}${(cents / 100).toFixed(2)}`;
}

export function buildDealUrls(asin, market = "us") {
  const m = MARKET_META[market] ?? MARKET_META.us;
  return {
    amazon: `https://www.${m.domain}/dp/${asin}`,
    trackpin: `https://trackpin.co${m.prefix}/p/${asin}`,
  };
}

export function formatDiscordEmbed(deal, market = "us") {
  const urls = buildDealUrls(deal.asin, market);
  const now = formatMoney(deal.current_cents, market);
  const normal = formatMoney(deal.reference_cents, market);
  const pct = deal.discount_pct != null ? `${Math.round(deal.discount_pct)}% below normal` : "Price drop";
  return {
    title: (deal.title ?? deal.asin).slice(0, 240),
    url: urls.amazon,
    color: 0x2447f5,
    thumbnail: deal.image ? { url: deal.image } : undefined,
    fields: [
      { name: "Now", value: now, inline: true },
      { name: "45-Day Normal", value: normal, inline: true },
      { name: "Verified Drop", value: pct, inline: true },
    ],
    footer: { text: `TrackPin (${market.toUpperCase()}) · Price history: ${urls.trackpin}` },
  };
}

export function formatTelegramText(deal, market = "us") {
  const urls = buildDealUrls(deal.asin, market);
  const now = formatMoney(deal.current_cents, market);
  const normal = formatMoney(deal.reference_cents, market);
  const pct = deal.discount_pct != null ? Math.round(deal.discount_pct) : 0;
  return [
    `🔥 ${deal.title ?? deal.asin}`,
    `Now: ${now} (normally ${normal} — ${pct}% below 45-day normal)`,
    `Amazon: ${urls.amazon}`,
    `Price history: ${urls.trackpin}`,
  ].join("\n");
}

export async function pollDealsOnce(cfg, deps = {}) {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const seen = deps.seen ?? new Set();
  const market = (cfg.market ?? "us").toLowerCase();

  const url = new URL("/api/v1/deals", cfg.apiBase ?? "https://trackpin.co");
  if (market !== "us") url.searchParams.set("market", market);
  url.searchParams.set("min_discount", String(cfg.minDiscount ?? 25));
  url.searchParams.set("limit", String(cfg.limit ?? 10));
  url.searchParams.set("in_stock", "1");
  if (cfg.minRating) url.searchParams.set("min_rating", String(cfg.minRating));
  if (cfg.minReviews) url.searchParams.set("min_reviews", String(cfg.minReviews));
  if (cfg.category) url.searchParams.set("category", cfg.category);

  const res = await fetchImpl(url.toString(), {
    headers: { "x-api-key": cfg.apiKey, Accept: "application/json" },
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(`TrackPin API ${res.status}: ${body?.message ?? body?.error ?? "request failed"}`);
  }

  const fresh = (body.deals ?? []).filter((d) => {
    const k = `${market}:${d.asin}:${d.current_cents}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  let posted = 0;
  for (const deal of fresh) {
    if (cfg.discordWebhookUrl) {
      await fetchImpl(cfg.discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ embeds: [formatDiscordEmbed(deal, market)] }),
      });
      posted++;
    }
    if (cfg.telegramBotToken && cfg.telegramChatId) {
      await fetchImpl(`https://api.telegram.org/bot${cfg.telegramBotToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: cfg.telegramChatId,
          text: formatTelegramText(deal, market),
          disable_web_page_preview: false,
        }),
      });
      posted++;
    }
  }
  return { fetched: (body.deals ?? []).length, fresh: fresh.length, posted };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apiKey = process.env.TRACKPIN_API_KEY;
  if (!apiKey) {
    console.error("Missing TRACKPIN_API_KEY. Grab a free key at https://trackpin.co/developers/request?plan=free");
    process.exit(1);
  }
  const cfg = {
    apiKey,
    market: process.env.TRACKPIN_MARKET || "us",
    minDiscount: Number(process.env.MIN_DISCOUNT || 25),
    minRating: Number(process.env.MIN_RATING || 4.0),
    minReviews: Number(process.env.MIN_REVIEWS || 50),
    category: process.env.CATEGORY || "",
    limit: Number(process.env.DEALS_LIMIT || 10),
    discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL || "",
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
    telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  };
  const intervalMs = Math.max(5, Number(process.env.POLL_INTERVAL_MINUTES || 30)) * 60_000;
  const seen = new Set();

  const tick = async () => {
    try {
      const r = await pollDealsOnce(cfg, { seen });
      console.log(`[${new Date().toISOString()}] market=${cfg.market} fetched=${r.fetched} fresh=${r.fresh} posted=${r.posted}`);
    } catch (e) {
      console.error("[deal-bot]", e.message);
    }
  };
  void tick();
  setInterval(tick, intervalMs);
}
