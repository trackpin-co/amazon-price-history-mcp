/**
 * Core logic for the Official TrackPin Apify Actor.
 * Pure, dependency-injected so test/actor.test.mjs can test every mode,
 * ASIN URL parser, pagination loop, error handler, and Pay-Per-Event charge
 * guard without touching the network.
 */

export const DEFAULT_API_BASE = "https://trackpin.co";
export const FREE_KEY_URL = "https://trackpin.co/developers/request?plan=free";
export const STARTER_URL = "https://trackpin.co/developers/buy?plan=starter";

const ASIN_EXACT_RE = /^(B0[A-Z0-9]{8}|\d{9}[\dX])$/i;
const ASIN_URL_RE = /(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/ASIN\/|\/p\/)([A-Z0-9]{10})(?:[/?#]|$)/i;

export function extractAsin(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (ASIN_EXACT_RE.test(s)) return s.toUpperCase();
  const m = ASIN_URL_RE.exec(s);
  if (m && ASIN_EXACT_RE.test(m[1])) return m[1].toUpperCase();
  return null;
}

const MARKET_META = {
  us: { domain: "amazon.com", currency: "USD", prefix: "" },
  uk: { domain: "amazon.co.uk", currency: "GBP", prefix: "/uk" },
  de: { domain: "amazon.de", currency: "EUR", prefix: "/de" },
};
export function normalizeMarket(raw) {
  const m = String(raw ?? "us").trim().toLowerCase();
  return m === "uk" || m === "de" ? m : "us";
}
const marketUrls = (asin, market) => {
  const meta = MARKET_META[normalizeMarket(market)];
  return {
    currency: meta.currency,
    amazonUrl: `https://www.${meta.domain}/dp/${asin}`,
    trackpinUrl: `https://trackpin.co${meta.prefix}/p/${asin}`,
  };
};

const centsToUsd = (c) => (typeof c === "number" && Number.isFinite(c) ? Math.round(c) / 100 : null);

export function formatProductRow(p, fallbackMarket = "us") {
  const asin = p.asin;
  const market = normalizeMarket(p.market ?? fallbackMarket);
  const urls = marketUrls(asin, market);
  return {
    recordType: "product",
    market,
    asin,
    title: p.title ?? null,
    category: p.category ?? null,
    categoryLabel: p.category_label ?? null,
    inStock: p.in_stock ?? null,
    currency: p.currency ?? urls.currency,
    currentPriceUsd: centsToUsd(p.price?.current_cents),
    normalPriceUsd: centsToUsd(p.price?.reference_cents),
    currentPriceCents: p.price?.current_cents ?? null,
    normalPriceCents: p.price?.reference_cents ?? null,
    discountPct: p.price?.discount_pct ?? null,
    isDeal: p.price?.is_deal ?? false,
    priceSource: p.price?.source ?? "stored",
    observedAt: p.price?.observed_at ? new Date(p.price.observed_at).toISOString() : null,
    checkedAt: p.price?.checked_at ? new Date(p.price.checked_at).toISOString() : null,
    verdictLabel: p.verdict?.label ?? null,
    verdictText: p.verdict?.text ?? null,
    verdictSentence: p.verdict?.sentence ?? null,
    verdictEvidence: p.verdict?.evidence ?? null,
    verdictStale: p.verdict?.stale ?? null,
    listingClaimClass: p.listing_claim?.class ?? null,
    listingClaimLabel: p.listing_claim?.label ?? null,
    listingClaimedPct: p.listing_claim?.claimed_pct ?? null,
    listingRealPct: p.listing_claim?.real_pct ?? null,
    minPriceUsd: centsToUsd(p.stats?.min_cents),
    maxPriceUsd: centsToUsd(p.stats?.max_cents),
    avgPriceUsd: centsToUsd(p.stats?.avg_cents),
    historyDays: p.stats?.history_days ?? null,
    priceChanges: p.stats?.price_changes ?? null,
    image: p.image ?? null,
    amazonUrl: urls.amazonUrl,
    trackpinUrl: urls.trackpinUrl,
    ...(Array.isArray(p.history)
      ? {
          history: p.history.map((h) => ({
            priceUsd: centsToUsd(h.price_cents),
            priceCents: h.price_cents,
            from: new Date(h.from).toISOString(),
            to: new Date(h.to).toISOString(),
          })),
        }
      : {}),
    ...(p.history_truncated ? { historyTruncated: p.history_truncated } : {}),
    ...(p.live ? { live: p.live } : {}),
    ...(p.tracking ? { tracking: p.tracking } : {}),
  };
}

export function formatDealRow(d, fallbackMarket = "us") {
  const asin = d.asin;
  const market = normalizeMarket(d.market ?? fallbackMarket);
  const urls = marketUrls(asin, market);
  const currentCents = d.current_cents ?? d.price?.current_cents ?? null;
  const referenceCents = d.reference_cents ?? d.price?.reference_cents ?? null;
  const savingCents = d.price?.saving_cents ?? (currentCents != null && referenceCents != null ? Math.max(0, referenceCents - currentCents) : null);
  return {
    recordType: "deal",
    market,
    asin,
    title: d.title ?? null,
    category: d.category ?? null,
    categoryLabel: d.category_label ?? null,
    inStock: d.in_stock ?? null,
    rating: d.rating ?? null,
    reviewCount: d.review_count ?? null,
    currency: d.currency ?? urls.currency,
    currentPriceUsd: centsToUsd(currentCents),
    normalPriceUsd: centsToUsd(referenceCents),
    currentPriceCents: currentCents,
    normalPriceCents: referenceCents,
    discountPct: d.discount_pct ?? d.price?.discount_pct ?? null,
    savingUsd: centsToUsd(savingCents),
    isDeal: true,
    verdictLabel: d.verdict?.label ?? null,
    verdictText: d.verdict?.text ?? null,
    listingClaimClass: d.listing_claim?.class ?? null,
    historyDays: d.history_days ?? d.stats?.history_days ?? null,
    observedAt: d.seen_at ? new Date(d.seen_at).toISOString() : null,
    image: d.image ?? null,
    amazonUrl: urls.amazonUrl,
    trackpinUrl: urls.trackpinUrl,
  };
}

export function formatSearchRow(item, query, fallbackMarket = "us") {
  const asin = item.asin;
  const market = normalizeMarket(item.market ?? fallbackMarket);
  const urls = marketUrls(asin, market);
  return {
    recordType: "search_result",
    market,
    query,
    asin,
    title: item.title ?? null,
    inStock: item.in_stock ?? null,
    rating: item.rating ?? null,
    reviewCount: item.review_count ?? null,
    currency: item.currency ?? urls.currency,
    currentPriceUsd: centsToUsd(item.price?.current_cents),
    normalPriceUsd: centsToUsd(item.price?.reference_cents),
    discountPct: item.price?.discount_pct ?? null,
    verdictLabel: item.verdict?.label ?? null,
    verdictText: item.verdict?.text ?? null,
    image: item.image ?? null,
    amazonUrl: urls.amazonUrl,
    trackpinUrl: urls.trackpinUrl,
  };
}

export function resolveApiKey(input, env = process.env) {
  const userKey = String(input?.apiKey ?? "").trim();
  if (userKey) return { apiKey: userKey, source: "user" };
  const managedKey = String(env.TRACKPIN_MANAGED_API_KEY ?? env.TRACKPIN_API_KEY ?? "").trim();
  if (managedKey) return { apiKey: managedKey, source: "managed" };
  return { apiKey: "", source: "none" };
}

function buildUrl(baseUrl, path, query = []) {
  const url = new URL(path, baseUrl);
  for (const [k, v] of query) {
    if (v === undefined || v === null || v === "") continue;
    url.searchParams.set(k, String(v));
  }
  return url.toString();
}

export async function runActorLogic(input, deps) {
  const {
    fetchImpl = globalThis.fetch,
    pushData,
    charge = async () => ({ eventChargeLimitReached: false }),
    log = console,
    env = process.env,
    baseUrl = DEFAULT_API_BASE,
  } = deps;

  const { apiKey, source: keySource } = resolveApiKey(input, env);
  if (!apiKey) {
    throw new Error(
      `Missing TrackPin API key. Enter your TrackPin API key in the "apiKey" input field — get a free 50 req/day key at ${FREE_KEY_URL} or Starter ($9/month, 1,000 req/day) at ${STARTER_URL}.`,
    );
  }

  const mode = ["asins", "deals", "search"].includes(input?.mode) ? input.mode : "asins";
  const market = normalizeMarket(input?.market);
  const maxItems = Math.max(1, Math.min(1000, Math.floor(Number(input?.maxItems ?? 50))));

  async function apiGet(path, query = []) {
    const url = buildUrl(baseUrl, path, query);
    const res = await fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "User-Agent": "trackpin-apify-actor/0.2.0",
      },
    });
    const text = await res.text();
    let body = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { error: text };
      }
    }
    return { status: res.status, ok: res.ok, body };
  }

  let pushed = 0;
  let errors = 0;
  let limitReached = false;

  async function emit(row, eventName = "result-item") {
    await pushData(row);
    pushed++;
    const chargeRes = await charge({ eventName, count: 1 });
    if (chargeRes?.eventChargeLimitReached) {
      limitReached = true;
      log.info?.("Apify max-charge budget reached; stopping cleanly.");
    }
  }

  if (mode === "asins") {
    const rawList = Array.isArray(input?.asins) ? input.asins : [];
    const seen = new Set();
    const asins = [];
    for (const raw of rawList) {
      const a = extractAsin(raw);
      if (a && !seen.has(a)) {
        seen.add(a);
        asins.push(a);
      } else if (!a && String(raw ?? "").trim()) {
        log.warning?.(`Skipping invalid ASIN or Amazon URL: ${raw}`);
      }
    }
    if (asins.length === 0) {
      throw new Error('Provide at least one valid Amazon US ASIN or amazon.com URL in the "asins" field (e.g. B01NBKTPTS).');
    }

    const includeHistory = input?.includeHistory !== false;
    const liveCheck = input?.liveCheck === true;
    const discoverUntracked = input?.discoverUntracked !== false;

    for (const asin of asins.slice(0, maxItems)) {
      if (limitReached || pushed >= maxItems) break;
      const query = [];
      if (market !== "us") query.push(["market", market]);
      if (!includeHistory) query.push(["history", "0"]);
      if (liveCheck) query.push(["live", "1"]);
      if (!discoverUntracked) query.push(["discover", "0"]);

      const r = await apiGet(`/api/v1/product/${encodeURIComponent(asin)}`, query);
      if (r.ok && r.body) {
        const eventName = liveCheck && r.body.price?.source === "live" ? "live-check-item" : "result-item";
        await emit(formatProductRow(r.body, market), eventName);
      } else if (r.status === 401) {
        throw new Error(`TrackPin API authentication failed (${r.body?.error ?? "invalid api key"}). Verify your key or get a free key at ${FREE_KEY_URL}.`);
      } else if (r.status === 429) {
        log.warning?.(`Rate limit or daily quota reached on ${asin}: ${r.body?.message ?? r.body?.error ?? "429"}`);
        errors++;
        if (r.body?.error === "daily quota exceeded") break;
      } else {
        errors++;
        log.warning?.(`ASIN ${asin} returned HTTP ${r.status}: ${r.body?.message ?? r.body?.error ?? "not found"}`);
        await pushData({
          recordType: "error",
          asin,
          status: r.status,
          error: r.body?.error ?? "not found",
          message: r.body?.message ?? null,
          upgradeUrl: r.body?.upgrade_url ?? null,
        });
      }
    }
  } else if (mode === "deals") {
    let cursor = undefined;
    while (!limitReached && pushed < maxItems) {
      const pageLimit = Math.min(200, maxItems - pushed);
      const query = [
        ["state", input?.dealState === "archive" ? "archive" : "live"],
        ["category", input?.category],
        ["min_discount", input?.minDiscount],
        ["max_discount", input?.maxDiscount],
        ["min_price_cents", input?.minPriceUsd != null ? Math.round(Number(input.minPriceUsd) * 100) : undefined],
        ["max_price_cents", input?.maxPriceUsd != null ? Math.round(Number(input.maxPriceUsd) * 100) : undefined],
        ["in_stock", input?.inStockOnly === false ? undefined : "1"],
        ["min_rating", input?.minRating],
        ["min_reviews", input?.minReviews],
        ["min_history_days", input?.minHistoryDays],
        ["lowest_seen", input?.lowestSeenOnly === true ? "1" : undefined],
        ["sort", input?.sort ?? "discount"],
        ["limit", pageLimit],
        ["cursor", cursor],
      ];
      const r = await apiGet("/api/v1/deals", query);
      if (r.status === 401) {
        throw new Error(`TrackPin API authentication failed (${r.body?.error ?? "invalid api key"}). Get a free key at ${FREE_KEY_URL}.`);
      }
      if (!r.ok) {
        throw new Error(`TrackPin /api/v1/deals returned HTTP ${r.status}: ${r.body?.message ?? r.body?.error ?? "error"}`);
      }
      const deals = Array.isArray(r.body?.deals) ? r.body.deals : [];
      if (deals.length === 0) break;
      for (const d of deals) {
        if (limitReached || pushed >= maxItems) break;
        await emit(formatDealRow(d, market), "result-item");
      }
      cursor = r.body?.next_cursor ?? undefined;
      if (!cursor) break;
    }
  } else if (mode === "search") {
    const queries = (Array.isArray(input?.searchQueries) ? input.searchQueries : [])
      .map((q) => String(q ?? "").trim())
      .filter((q) => q.length >= 3);
    if (queries.length === 0) {
      throw new Error('Provide at least one search query (>=3 characters) in "searchQueries".');
    }
    for (const q of queries) {
      if (limitReached || pushed >= maxItems) break;
      const limit = Math.min(50, maxItems - pushed);
      const r = await apiGet("/api/v1/search", [["q", q], ["limit", limit]]);
      if (r.status === 401) {
        throw new Error(`TrackPin API authentication failed (${r.body?.error ?? "invalid api key"}). Get a free key at ${FREE_KEY_URL}.`);
      }
      if (!r.ok) {
        errors++;
        log.warning?.(`Search "${q}" returned HTTP ${r.status}: ${r.body?.message ?? r.body?.error ?? "error"}`);
        continue;
      }
      const items = Array.isArray(r.body?.results) ? r.body.results : [];
      for (const item of items) {
        if (limitReached || pushed >= maxItems) break;
        await emit(formatSearchRow(item, q, market), "result-item");
      }
    }
  }

  return { mode, keySource, pushed, errors, limitReached };
}
