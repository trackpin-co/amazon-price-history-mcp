import test from "node:test";
import assert from "node:assert/strict";
import { extractAsin, resolveApiKey, runActorLogic } from "../src/core.mjs";

test("extractAsin handles raw ASINs, ISBN-10, Amazon URLs, TrackPin URLs, and rejects garbage", () => {
  assert.equal(extractAsin("b01nbktpts"), "B01NBKTPTS");
  assert.equal(extractAsin("https://www.amazon.com/Some-Product/dp/B08N5WRWNW/ref=sr_1_1"), "B08N5WRWNW");
  assert.equal(extractAsin("https://www.amazon.com/gp/product/B09V3KXJPB?th=1"), "B09V3KXJPB");
  assert.equal(extractAsin("https://trackpin.co/p/B01NBKTPTS"), "B01NBKTPTS");
  assert.equal(extractAsin("not-an-asin"), null);
  assert.equal(extractAsin(""), null);
});

test("resolveApiKey prefers user input apiKey, falls back to managed env var", () => {
  assert.deepEqual(resolveApiKey({ apiKey: " pk_user " }, { TRACKPIN_MANAGED_API_KEY: "pk_mgr" }), {
    apiKey: "pk_user",
    source: "user",
  });
  assert.deepEqual(resolveApiKey({}, { TRACKPIN_MANAGED_API_KEY: "pk_mgr" }), {
    apiKey: "pk_mgr",
    source: "managed",
  });
  assert.deepEqual(resolveApiKey({}, {}), { apiKey: "", source: "none" });
});

test("mode=asins deduplicates URLs/ASINs, formats rows, charges PPE only on success", async () => {
  const rows = [];
  const charges = [];
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    if (url.includes("/B01NBKTPTS")) {
      return new Response(
        JSON.stringify({
          asin: "B01NBKTPTS",
          title: "Test Coffee Maker",
          currency: "USD",
          in_stock: true,
          price: { current_cents: 8999, reference_cents: 11999, discount_pct: 25, is_deal: true, source: "live", observed_at: 1766500000000 },
          verdict: { label: "great", text: "Great price", sentence: "25% below normal.", evidence: "strong" },
          listing_claim: { class: "holds_up", label: "List Price", claimed_pct: 25, real_pct: 25 },
          stats: { min_cents: 8499, max_cents: 12999, avg_cents: 11200, history_days: 90, price_changes: 8 },
          history: [{ price_cents: 11999, from: 1760000000000, to: 1766500000000 }],
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
  };

  const summary = await runActorLogic(
    {
      mode: "asins",
      asins: ["https://www.amazon.com/dp/B01NBKTPTS", "b01nbktpts", "B099999999"],
      liveCheck: true,
      includeHistory: true,
    },
    {
      fetchImpl: mockFetch,
      pushData: async (r) => rows.push(r),
      charge: async (c) => {
        charges.push(c);
        return { eventChargeLimitReached: false };
      },
      log: { info() {}, warning() {} },
      env: { TRACKPIN_MANAGED_API_KEY: "pk_managed_test" },
    },
  );

  assert.equal(summary.pushed, 1);
  assert.equal(summary.errors, 1);
  assert.equal(calls.length, 2, "duplicate ASIN deduped");
  assert.equal(calls[0].auth, "Bearer pk_managed_test");
  assert.match(calls[0].url, /live=1/);
  assert.deepEqual(charges, [{ eventName: "live-check-item", count: 1 }], "404 never charged");
  assert.equal(rows[0].currentPriceUsd, 89.99);
  assert.equal(rows[0].normalPriceUsd, 119.99);
  assert.equal(rows[0].verdictLabel, "great");
  assert.equal(rows[0].trackpinUrl, "https://trackpin.co/p/B01NBKTPTS");
  assert.equal(rows[1].recordType, "error");
});

test("mode=deals paginates cursor cleanly and stops at maxItems or PPE charge limit", async () => {
  const rows = [];
  let page = 0;
  const mockFetch = async () => {
    page++;
    if (page === 1) {
      return new Response(
        JSON.stringify({
          deals: [
            { asin: "B000000001", title: "Deal 1", price: { current_cents: 1999, reference_cents: 3999, discount_pct: 50 } },
            { asin: "B000000002", title: "Deal 2", price: { current_cents: 2999, reference_cents: 4999, discount_pct: 40 } },
          ],
          next_cursor: "cur_2",
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        deals: [{ asin: "B000000003", title: "Deal 3", price: { current_cents: 999, reference_cents: 1999, discount_pct: 50 } }],
        next_cursor: null,
      }),
      { status: 200 },
    );
  };

  const summary = await runActorLogic(
    { mode: "deals", minDiscount: 25, maxItems: 3, apiKey: "pk_user_key" },
    {
      fetchImpl: mockFetch,
      pushData: async (r) => rows.push(r),
      charge: async () => ({ eventChargeLimitReached: rows.length >= 2 }),
      log: { info() {}, warning() {} },
    },
  );

  assert.equal(summary.pushed, 2);
  assert.equal(summary.limitReached, true);
  assert.equal(page, 1, "stopped before fetching page 2 once PPE limit reached");
  assert.equal(rows[0].currentPriceUsd, 19.99);
});

test("mode=search dispatches queries and formats results", async () => {
  const rows = [];
  const mockFetch = async (url) => {
    assert.match(url, /\/api\/v1\/search\?q=air\+fryer/);
    return new Response(
      JSON.stringify({
        results: [{ asin: "B07FDJMC9Q", title: "Ninja Air Fryer", price: { current_cents: 7999, reference_cents: 11999, discount_pct: 33 } }],
      }),
      { status: 200 },
    );
  };

  const summary = await runActorLogic(
    { mode: "search", searchQueries: ["air fryer"], apiKey: "pk_user_key" },
    {
      fetchImpl: mockFetch,
      pushData: async (r) => rows.push(r),
      log: { info() {}, warning() {} },
    },
  );

  assert.equal(summary.pushed, 1);
  assert.equal(rows[0].asin, "B07FDJMC9Q");
  assert.equal(rows[0].currentPriceUsd, 79.99);
});

test("market=uk forwards ?market=uk and formats GBP + amazon.co.uk URLs", async () => {
  const rows = [];
  const urls = [];
  const mockFetch = async (url) => {
    urls.push(url);
    return new Response(
      JSON.stringify({
        asin: "B01MTB55WH",
        market: "uk",
        currency: "GBP",
        title: "Soundcore Anker 2",
        price: { current_cents: 2799, reference_cents: 3999, discount_pct: 30, is_deal: true, source: "stored" },
        verdict: { label: "great", text: "Great price" },
      }),
      { status: 200 },
    );
  };
  const summary = await runActorLogic(
    { mode: "asins", market: "uk", asins: ["B01MTB55WH"], apiKey: "pk_pro_key" },
    { fetchImpl: mockFetch, pushData: async (r) => rows.push(r), log: { info() {}, warning() {} } },
  );
  assert.equal(summary.pushed, 1);
  assert.match(urls[0], /market=uk/);
  assert.equal(rows[0].market, "uk");
  assert.equal(rows[0].currency, "GBP");
  assert.equal(rows[0].amazonUrl, "https://www.amazon.co.uk/dp/B01MTB55WH");
  assert.equal(rows[0].trackpinUrl, "https://trackpin.co/uk/p/B01MTB55WH");
});
