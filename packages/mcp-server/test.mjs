import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const BIN = join(HERE, "bin", "trackpin-mcp.mjs");

// Start local mock TrackPin API server
const requests = [];
const mockServer = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  requests.push({
    method: req.method,
    pathname: url.pathname,
    searchParams: Object.fromEntries(url.searchParams.entries()),
    authorization: req.headers.authorization,
  });

  if (req.headers.authorization === "Bearer pk_rate_limited") {
    res.writeHead(429, {
      "Content-Type": "application/json",
      "X-RateLimit-Limit": "50",
      "X-RateLimit-Remaining": "0",
    });
    res.end(JSON.stringify({ error: "daily quota exceeded", limit: 50, used: 50 }));
    return;
  }

  if (req.headers.authorization !== "Bearer pk_test_12345678") {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "invalid api key" }));
    return;
  }

  if (url.pathname === "/api/v1/product/B01NBKTPTS") {
    const includeHistory = url.searchParams.get("history") !== "0";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        asin: "B01NBKTPTS",
        title: "Instant Pot Duo 7-in-1 Electric Pressure Cooker",
        currency: "USD",
        in_stock: true,
        price: {
          current_cents: 6995,
          reference_cents: 9995,
          discount_pct: 30.02,
          is_deal: true,
          source: "stored",
        },
        verdict: {
          label: "great",
          text: "Great price",
          pct_vs_normal: 30.02,
          evidence: "strong",
          stale: false,
          suspect: false,
          sentence: "30% below its $99.95 normal price.",
        },
        ...(includeHistory ? { history: [{ price_cents: 9995, from: 1700000000000, to: 1701000000000 }] } : {}),
      }),
    );
    return;
  }

  if (url.pathname === "/api/v1/deals") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        state: url.searchParams.get("state") || "live",
        min_discount: Number(url.searchParams.get("min_discount") || 5),
        count: 1,
        total_capped: false,
        next_cursor: null,
        deals: [
          {
            asin: "B01NBKTPTS",
            title: "Instant Pot Duo",
            category: "Kitchen",
            current_cents: 6995,
            reference_cents: 9995,
            discount_pct: 30.02,
            verdict: { label: "great", pct_vs_normal: 30.02 },
          },
        ],
      }),
    );
    return;
  }

  if (url.pathname === "/api/v1/search") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        query: url.searchParams.get("q"),
        resolved: null,
        count: 1,
        results: [
          {
            asin: "B01NBKTPTS",
            title: "Instant Pot Duo",
            in_stock: true,
            price: { current_cents: 6995, reference_cents: 9995, discount_pct: 30.02, observed_at: 1701000000000 },
            verdict: { label: "great" },
          },
        ],
      }),
    );
    return;
  }

  if (url.pathname === "/api/v1/usage") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        plan: "free",
        label: "Free",
        used: 3,
        limit: 50,
        remaining: 47,
        reset: "2026-12-22T00:00:00.000Z",
        key_prefix: "pk_test_123",
      }),
    );
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
const { port } = mockServer.address();
const baseUrl = `http://127.0.0.1:${port}`;

function runClient(env) {
  const proc = spawn(process.execPath, [BIN], {
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buf = "";
  const pending = new Map();
  let stderr = "";
  proc.stderr.on("data", (d) => {
    stderr += d.toString();
  });
  proc.stdout.on("data", (chunk) => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        const resolve = pending.get(msg.id);
        pending.delete(msg.id);
        resolve(msg);
      }
    }
  });

  let nextId = 1;
  return {
    send(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method} (stderr: ${stderr})`)), 5000);
        pending.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
        proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
    },
    notify(method, params) {
      proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
    },
    async close() {
      proc.stdin.end();
      await new Promise((resolve) => proc.once("exit", resolve));
      assert.equal(stderr, "", `Unexpected stderr: ${stderr}`);
    },
  };
}

try {
  // 1. Happy-path MCP session: initialize, initialized, ping, tools/list, all 4 tools/call
  const client = runClient({ TRACKPIN_API_KEY: "pk_test_12345678", TRACKPIN_API_BASE: baseUrl });

  const init = await client.send("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "test-client", version: "1.0.0" },
  });
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "@trackpin/mcp-server");
  client.notify("notifications/initialized", {});

  const ping = await client.send("ping");
  assert.deepEqual(ping.result, {});

  const listed = await client.send("tools/list");
  assert.equal(listed.result.tools.length, 4);
  for (const t of listed.result.tools) {
    assert.deepEqual(t.annotations, {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    });
  }

  // get_price_verdict (with include_history: false)
  const productRes = await client.send("tools/call", {
    name: "get_price_verdict",
    arguments: { asin: "B01NBKTPTS", include_history: false },
  });
  assert.equal(productRes.result.isError, undefined);
  const productData = JSON.parse(productRes.result.content[0].text);
  assert.equal(productData.asin, "B01NBKTPTS");
  assert.equal(productData.verdict.label, "great");
  assert.equal(productData.history, undefined);
  assert.equal(requests.at(-1).searchParams.history, "0");
  assert.equal(requests.at(-1).authorization, "Bearer pk_test_12345678");

  // search_deals (testing max_price USD convenience + in_stock + category)
  const dealsRes = await client.send("tools/call", {
    name: "search_deals",
    arguments: { category: "Kitchen", min_discount: 20, max_price: 80, in_stock: true, limit: 10 },
  });
  assert.equal(dealsRes.result.isError, undefined);
  const dealsData = JSON.parse(dealsRes.result.content[0].text);
  assert.equal(dealsData.count, 1);
  assert.equal(requests.at(-1).searchParams.category, "Kitchen");
  assert.equal(requests.at(-1).searchParams.min_discount, "20");
  assert.equal(requests.at(-1).searchParams.max_price_cents, "8000");
  assert.equal(requests.at(-1).searchParams.in_stock, "1");
  assert.equal(requests.at(-1).searchParams.limit, "10");

  // search_products
  const searchRes = await client.send("tools/call", {
    name: "search_products",
    arguments: { q: "instant pot", limit: 5 },
  });
  assert.equal(searchRes.result.isError, undefined);
  const searchData = JSON.parse(searchRes.result.content[0].text);
  assert.equal(searchData.count, 1);
  assert.equal(requests.at(-1).searchParams.q, "instant pot");
  assert.equal(requests.at(-1).searchParams.limit, "5");

  // check_usage
  const usageRes = await client.send("tools/call", {
    name: "check_usage",
    arguments: {},
  });
  assert.equal(usageRes.result.isError, undefined);
  const usageData = JSON.parse(usageRes.result.content[0].text);
  assert.equal(usageData.plan, "free");
  assert.equal(usageData.limit, 50);
  assert.equal(usageData.remaining, 47);

  // Invalid ASIN validation
  const badAsin = await client.send("tools/call", {
    name: "get_price_verdict",
    arguments: { asin: "NOT_AN_ASIN" },
  });
  assert.equal(badAsin.result.isError, true);
  assert.match(badAsin.result.content[0].text, /Invalid ASIN/);

  await client.close();

  // 2. Missing TRACKPIN_API_KEY error handling
  const noKeyClient = runClient({ TRACKPIN_API_KEY: "", TRACKPIN_API_BASE: baseUrl });
  const noKeyRes = await noKeyClient.send("tools/call", {
    name: "check_usage",
    arguments: {},
  });
  assert.equal(noKeyRes.result.isError, true);
  assert.match(noKeyRes.result.content[0].text, /https:\/\/trackpin\.co\/developers\/request\?plan=free/);
  await noKeyClient.close();

  // 3. 429 daily quota exceeded error handling
  const rateClient = runClient({ TRACKPIN_API_KEY: "pk_rate_limited", TRACKPIN_API_BASE: baseUrl });
  const rateRes = await rateClient.send("tools/call", {
    name: "search_products",
    arguments: { q: "air fryer" },
  });
  assert.equal(rateRes.result.isError, true);
  assert.match(rateRes.result.content[0].text, /https:\/\/trackpin\.co\/developers\/request\?plan=free/);
  assert.match(rateRes.result.content[0].text, /daily quota exceeded/);
  await rateClient.close();

  console.log("mcp-server tests PASSED (initialize, ping, tools/list, 4 tools/call, invalid ASIN, missing key, 429)");
} finally {
  mockServer.close();
}
