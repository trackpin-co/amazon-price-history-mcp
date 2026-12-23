/**
 * Official read-only TrackPin MCP server (zero external runtime dependencies).
 * Implements JSON-RPC 2.0 over stdio per MCP 2024-11-05 / 2025-03-26.
 */
import { createInterface } from "node:readline";

export const SERVER_NAME = "@trackpin/mcp-server";
export const SERVER_VERSION = "0.1.0";
export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-03-26", "2024-11-05"];
export const DEFAULT_BASE_URL = "https://trackpin.co";
export const FREE_KEY_URL = "https://trackpin.co/developers/request?plan=free";
export const PRICING_URL = "https://trackpin.co/developers/pricing";

const ASIN_RE = /^(B0[A-Z0-9]{8}|\d{9}[\dX])$/i;

const READ_ONLY_ANNOTATIONS = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
});

export const TOOLS = [
  {
    name: "get_price_verdict",
    description:
      "Get an amazon.com product's current price, 45-day normal selling price, plain-English verdict (great, good, normal, above, steady, early), listing claim verification, stats, and optional price history via GET /api/v1/product/{asin}. Money is USD integer cents; timestamps are Unix ms.",
    inputSchema: {
      type: "object",
      properties: {
        asin: {
          type: "string",
          description: "10-character amazon.com ASIN (e.g. B01NBKTPTS) or ISBN-10.",
        },
        include_history: {
          type: "boolean",
          default: true,
          description: "Include full step-chart history[] array (set false to pass history=0 for a smaller response).",
        },
        live: {
          type: "boolean",
          default: false,
          description: "Check live price on amazon.com (Pro & Business plans only; costs 5 requests when ok).",
        },
        live_timeout_ms: {
          type: "integer",
          minimum: 1000,
          maximum: 15000,
          description: "Optional max wait time in milliseconds for a live check or untracked product discovery.",
        },
        discover: {
          type: "boolean",
          default: true,
          description: "When false (discover=0), return 404 immediately for untracked ASINs instead of starting tracking.",
        },
      },
      required: ["asin"],
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_deals",
    description:
      "List verified amazon.com deals priced below their 45-day normal selling price via GET /api/v1/deals. Supports live or recently ended archive deals, category, discount range, price range, stock, rating, and cursor pagination.",
    inputSchema: {
      type: "object",
      properties: {
        state: {
          type: "string",
          enum: ["live", "archive"],
          default: "live",
          description: "live = active deals; archive = deals that ended in the last 14 days.",
        },
        min_discount: {
          type: "number",
          minimum: 0,
          maximum: 100,
          default: 5,
          description: "Minimum percent below normal price (0-100).",
        },
        max_discount: {
          type: "number",
          minimum: 0,
          maximum: 100,
          description: "Maximum percent below normal price (0-100).",
        },
        category: {
          type: "string",
          description: "Raw Amazon category group, e.g. Kitchen, CE, Home, Sports.",
        },
        min_price_cents: {
          type: "integer",
          minimum: 0,
          description: "Minimum price in USD integer cents.",
        },
        max_price_cents: {
          type: "integer",
          minimum: 0,
          description: "Maximum price in USD integer cents.",
        },
        min_price: {
          type: "number",
          minimum: 0,
          description: "Convenience alias for min_price_cents in USD dollars (e.g. 25.00 -> 2500 cents).",
        },
        max_price: {
          type: "number",
          minimum: 0,
          description: "Convenience alias for max_price_cents in USD dollars (e.g. 99.99 -> 9999 cents).",
        },
        in_stock: {
          type: "boolean",
          default: false,
          description: "When true (in_stock=1), return only products in stock at last check.",
        },
        seen_within_hours: {
          type: "integer",
          minimum: 1,
          description: "Live deals only: price observed within this many hours.",
        },
        min_rating: {
          type: "number",
          minimum: 0,
          maximum: 5,
          description: "Minimum star rating (0-5).",
        },
        min_reviews: {
          type: "integer",
          minimum: 0,
          description: "Minimum number of customer ratings.",
        },
        min_history_days: {
          type: "integer",
          minimum: 0,
          description: "Minimum days of tracked price history.",
        },
        lowest_seen: {
          type: "boolean",
          default: false,
          description: "Live deals only: when true (lowest_seen=1), only products within 1% of their 45-day low.",
        },
        include_suspect: {
          type: "boolean",
          default: false,
          description: "When true (include_suspect=1), include likely listing errors (<$1 or >90% off).",
        },
        sort: {
          type: "string",
          enum: ["discount", "saving", "price", "recent"],
          default: "discount",
          description: "Sort order for live deals (archive always sorts by end time).",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 200,
          default: 50,
          description: "Rows per page (1-200, default 50).",
        },
        cursor: {
          type: "string",
          description: "Pagination cursor from a previous response's next_cursor.",
        },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_products",
    description:
      "Search tracked amazon.com products by title words (minimum 3 characters), ASIN, or amazon.com / amzn.to / a.co product URL via GET /api/v1/search.",
    inputSchema: {
      type: "object",
      properties: {
        q: {
          type: "string",
          description: "At least 3 characters of product title, an ASIN, or an amazon.com product link.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 20,
          description: "Maximum number of results to return (1-50, default 20).",
        },
      },
      required: ["q"],
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "check_usage",
    description:
      "Check your TrackPin API key's plan, daily request usage, remaining quota, and next UTC reset timestamp via GET /api/v1/usage. Unmetered (never counts against daily quota).",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
];

export function normalizeBaseUrl(raw) {
  const cleaned = String(raw || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  return cleaned.replace(/\/api\/v1$/i, "");
}

function toolResultText(text, isError = false) {
  return {
    content: [{ type: "text", text }],
    ...(isError ? { isError: true } : {}),
  };
}

function buildSearchParams(entries) {
  const sp = new URLSearchParams();
  for (const [k, v] of entries) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

function toBool01(value) {
  if (value === undefined || value === null) return undefined;
  return value ? "1" : "0";
}

export function createTrackPinMcpServer(options = {}) {
  const getApiKey = () => {
    if (typeof options.apiKey === "function") return options.apiKey();
    if (options.apiKey !== undefined) return options.apiKey;
    return process.env.TRACKPIN_API_KEY || "";
  };
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? process.env.TRACKPIN_API_BASE ?? DEFAULT_BASE_URL);
  const fetchImpl = options.fetch ?? globalThis.fetch;

  async function apiGet(path, queryEntries = []) {
    const apiKey = String(getApiKey() || "").trim();
    if (!apiKey) {
      return toolResultText(
        `Missing TRACKPIN_API_KEY environment variable. Get a free TrackPin API key (50 requests/day, no credit card) at ${FREE_KEY_URL} and set TRACKPIN_API_KEY=pk_... in your MCP client environment.`,
        true,
      );
    }

    const url = `${baseUrl}${path}${buildSearchParams(queryEntries)}`;
    let res;
    try {
      res = await fetchImpl(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "User-Agent": `${SERVER_NAME}/${SERVER_VERSION}`,
        },
      });
    } catch (err) {
      return toolResultText(
        `Network error calling TrackPin API (${url}): ${err instanceof Error ? err.message : String(err)}`,
        true,
      );
    }

    let body = null;
    const rawText = await res.text();
    if (rawText) {
      try {
        body = JSON.parse(rawText);
      } catch {
        body = { error: rawText };
      }
    }

    if (res.ok) {
      return toolResultText(JSON.stringify(body ?? {}, null, 2), false);
    }

    const errMsg = body && typeof body.error === "string" ? body.error : `HTTP ${res.status}`;
    if (res.status === 401) {
      return toolResultText(
        `TrackPin API authentication failed (${errMsg}). Verify TRACKPIN_API_KEY or get a free key (50 requests/day) at ${FREE_KEY_URL}.`,
        true,
      );
    }
    if (res.status === 429) {
      const retryAfter = body?.retry_after_s ?? res.headers.get("retry-after");
      const limit = body?.limit ?? res.headers.get("x-ratelimit-limit");
      const used = body?.used;
      const details = [
        limit != null ? `limit=${limit}` : null,
        used != null ? `used=${used}` : null,
        retryAfter != null ? `retry_after_s=${retryAfter}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const detailSuffix = details ? ` (${details})` : "";
      return toolResultText(
        `TrackPin API rate limit or daily quota reached: ${errMsg}${detailSuffix}. Free tier includes 50 requests/day (${FREE_KEY_URL}); upgrade to Pro ($29/mo, 20,000 req/day) or Business ($199/mo, 250,000 req/day) at ${PRICING_URL}.`,
        true,
      );
    }

    return toolResultText(
      `TrackPin API error (${res.status}): ${JSON.stringify(body ?? { error: errMsg })}`,
      true,
    );
  }

  async function callTool(name, rawArgs) {
    const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};

    switch (name) {
      case "get_price_verdict": {
        const asin = String(args.asin ?? "").trim().toUpperCase();
        if (!ASIN_RE.test(asin)) {
          return toolResultText(
            `Invalid ASIN "${args.asin ?? ""}". Pass a 10-character amazon.com ASIN such as B01NBKTPTS.`,
            true,
          );
        }
        const query = [];
        if (args.include_history === false) query.push(["history", "0"]);
        if (args.live === true) query.push(["live", "1"]);
        if (args.live_timeout_ms !== undefined) query.push(["live_timeout_ms", Math.floor(Number(args.live_timeout_ms))]);
        if (args.discover === false) query.push(["discover", "0"]);
        return apiGet(`/api/v1/product/${encodeURIComponent(asin)}`, query);
      }

      case "search_deals": {
        const minPriceCents =
          args.min_price_cents !== undefined
            ? Math.round(Number(args.min_price_cents))
            : args.min_price !== undefined
              ? Math.round(Number(args.min_price) * 100)
              : undefined;
        const maxPriceCents =
          args.max_price_cents !== undefined
            ? Math.round(Number(args.max_price_cents))
            : args.max_price !== undefined
              ? Math.round(Number(args.max_price) * 100)
              : undefined;

        const query = [
          ["state", args.state],
          ["min_discount", args.min_discount],
          ["max_discount", args.max_discount],
          ["category", args.category],
          ["min_price_cents", minPriceCents],
          ["max_price_cents", maxPriceCents],
          ["in_stock", args.in_stock === undefined ? undefined : toBool01(args.in_stock)],
          ["seen_within_hours", args.seen_within_hours],
          ["min_rating", args.min_rating],
          ["min_reviews", args.min_reviews],
          ["min_history_days", args.min_history_days],
          ["lowest_seen", args.lowest_seen === undefined ? undefined : toBool01(args.lowest_seen)],
          ["include_suspect", args.include_suspect === undefined ? undefined : toBool01(args.include_suspect)],
          ["sort", args.sort],
          ["limit", args.limit],
          ["cursor", args.cursor],
        ];
        return apiGet("/api/v1/deals", query);
      }

      case "search_products": {
        const q = String(args.q ?? "").trim();
        if (!q) {
          return toolResultText("Missing required parameter `q` (title words, ASIN, or amazon.com URL).", true);
        }
        return apiGet("/api/v1/search", [
          ["q", q],
          ["limit", args.limit],
        ]);
      }

      case "check_usage": {
        return apiGet("/api/v1/usage");
      }

      default:
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
    }
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
      return {
        jsonrpc: "2.0",
        id: msg?.id ?? null,
        error: { code: -32600, message: "Invalid Request" },
      };
    }

    const { id, method, params } = msg;
    const isNotification = id === undefined;

    if (typeof method !== "string") {
      if (isNotification) return null;
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Invalid Request: method must be a string" },
      };
    }

    if (method === "notifications/initialized" || method.startsWith("notifications/")) {
      return null;
    }

    if (method === "initialize") {
      const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
        ? requested
        : SUPPORTED_PROTOCOL_VERSIONS[0];
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: SERVER_NAME,
            version: SERVER_VERSION,
          },
          instructions:
            "Read-only access to TrackPin Amazon US price history and deal verdicts. Use get_price_verdict for a known ASIN, search_products to find an ASIN by title or amazon.com link, search_deals to filter live or archived deals below normal selling price, and check_usage (unmetered) to inspect quota.",
        },
      };
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: TOOLS },
      };
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      if (typeof toolName !== "string" || !TOOLS.some((t) => t.name === toolName)) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown tool: ${String(toolName)}` },
        };
      }
      const result = await callTool(toolName, params?.arguments);
      return { jsonrpc: "2.0", id, result };
    }

    if (isNotification) return null;
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  }

  function startStdio(input = process.stdin, output = process.stdout) {
    const rl = createInterface({ input, crlfDelay: Infinity });
    let chain = Promise.resolve();

    rl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      chain = chain.then(async () => {
        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          output.write(
            JSON.stringify({
              jsonrpc: "2.0",
              id: null,
              error: { code: -32700, message: "Parse error" },
            }) + "\n",
          );
          return;
        }
        const reply = await handleMessage(parsed);
        if (reply !== null) {
          output.write(JSON.stringify(reply) + "\n");
        }
      });
    });

    return { rl, done: () => chain };
  }

  return { handleMessage, callTool, startStdio, tools: TOOLS };
}
