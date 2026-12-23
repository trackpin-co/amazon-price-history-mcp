import assert from "node:assert/strict";
import http from "node:http";
import {
  TrackPinClient,
  TrackPinError,
  AuthError,
  NotFoundError,
  RateLimitError,
} from "./src/index.mjs";

const seen = [];
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  seen.push({ path: url.pathname, params: Object.fromEntries(url.searchParams.entries()), auth: req.headers.authorization });

  const rateHeaders = {
    "Content-Type": "application/json",
    "X-RateLimit-Limit": "50",
    "X-RateLimit-Remaining": "46",
    "X-RateLimit-Reset": "2026-12-22T00:00:00.000Z",
  };

  if (req.headers.authorization === "Bearer pk_bad") {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "invalid api key" }));
    return;
  }
  if (req.headers.authorization === "Bearer pk_limit") {
    res.writeHead(429, { ...rateHeaders, "X-RateLimit-Remaining": "0", "Retry-After": "12" });
    res.end(JSON.stringify({ error: "rate limit exceeded", limit: 60, window_s: 60, retry_after_s: 12 }));
    return;
  }
  if (req.headers.authorization !== "Bearer pk_sdk_test") {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "missing api key" }));
    return;
  }

  if (url.pathname === "/api/v1/product/B01NBKTPTS") {
    res.writeHead(200, rateHeaders);
    res.end(
      JSON.stringify({
        asin: "B01NBKTPTS",
        title: "Instant Pot Duo",
        currency: "USD",
        price: { current_cents: 6995, reference_cents: 9995, discount_pct: 30.02, is_deal: true, source: "stored" },
        verdict: { label: "great", text: "Great price", evidence: "strong", stale: false, suspect: false },
      }),
    );
    return;
  }

  if (url.pathname === "/api/v1/product/B000000000") {
    res.writeHead(404, rateHeaders);
    res.end(JSON.stringify({ error: "not found", tracking: { started: false, status: "not_listed", reason: "not_listed" } }));
    return;
  }

  if (url.pathname === "/api/v1/deals") {
    const cursor = url.searchParams.get("cursor");
    res.writeHead(200, rateHeaders);
    if (!cursor) {
      res.end(
        JSON.stringify({
          state: "live",
          min_discount: 15,
          count: 1,
          total_capped: false,
          next_cursor: "page2",
          deals: [{ asin: "B01NBKTPTS", discount_pct: 30.02 }],
        }),
      );
    } else {
      res.end(
        JSON.stringify({
          state: "live",
          min_discount: 15,
          count: 1,
          total_capped: false,
          next_cursor: null,
          deals: [{ asin: "B08N5WRWNW", discount_pct: 22.5 }],
        }),
      );
    }
    return;
  }

  if (url.pathname === "/api/v1/search") {
    res.writeHead(200, rateHeaders);
    res.end(
      JSON.stringify({
        query: url.searchParams.get("q"),
        resolved: null,
        count: 1,
        results: [{ asin: "B01NBKTPTS", title: "Instant Pot Duo" }],
      }),
    );
    return;
  }

  if (url.pathname === "/api/v1/usage") {
    res.writeHead(200, rateHeaders);
    res.end(
      JSON.stringify({
        plan: "free",
        label: "Free",
        used: 4,
        limit: 50,
        remaining: 46,
        reset: "2026-12-22T00:00:00.000Z",
        key_prefix: "pk_sdk_test",
      }),
    );
    return;
  }

  res.writeHead(404, rateHeaders);
  res.end(JSON.stringify({ error: "not found" }));
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const client = new TrackPinClient({ apiKey: "pk_sdk_test", baseUrl });

  // getProduct
  const p = await client.getProduct("b01nbktpts", { history: false, discover: false });
  assert.equal(p.asin, "B01NBKTPTS");
  assert.equal(p.verdict.label, "great");
  assert.equal(seen.at(-1).params.history, "0");
  assert.equal(seen.at(-1).params.discover, "0");
  assert.equal(client.lastRateLimit.limit, 50);
  assert.equal(client.lastRateLimit.remaining, 46);

  // listDeals + iterateDeals pagination
  const deals = [];
  for await (const d of client.iterateDeals({ category: "Kitchen", min_discount: 15, in_stock: true })) {
    deals.push(d.asin);
  }
  assert.deepEqual(deals, ["B01NBKTPTS", "B08N5WRWNW"]);

  // searchProducts
  const sr = await client.searchProducts("instant pot", { limit: 10 });
  assert.equal(sr.count, 1);
  assert.equal(seen.at(-1).params.q, "instant pot");
  assert.equal(seen.at(-1).params.limit, "10");

  // getUsage
  const u = await client.getUsage();
  assert.equal(u.plan, "free");
  assert.equal(u.limit, 50);

  // NotFoundError with tracking
  await assert.rejects(
    () => client.getProduct("B000000000"),
    (err) => err instanceof NotFoundError && err.status === 404 && err.tracking?.status === "not_listed",
  );

  // AuthError (missing key & invalid key)
  const missingClient = new TrackPinClient({ apiKey: "", baseUrl });
  await assert.rejects(() => missingClient.getUsage(), (err) => err instanceof AuthError && err.status === 401);

  const badClient = new TrackPinClient({ apiKey: "pk_bad", baseUrl });
  await assert.rejects(() => badClient.getUsage(), (err) => err instanceof AuthError && err.status === 401);

  // RateLimitError
  const limitClient = new TrackPinClient({ apiKey: "pk_limit", baseUrl });
  await assert.rejects(
    () => limitClient.listDeals(),
    (err) => err instanceof RateLimitError && err instanceof TrackPinError && err.status === 429 && err.retry_after_s === 12,
  );

  console.log("sdk-ts tests PASSED (getProduct, listDeals, iterateDeals, searchProducts, getUsage, 401/404/429 errors)");
} finally {
  server.close();
}
