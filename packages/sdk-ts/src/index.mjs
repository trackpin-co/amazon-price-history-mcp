/**
 * Official zero-dependency JavaScript / TypeScript SDK for the TrackPin v1 API.
 * Runs natively in Node.js 20+ (and any runtime with standard fetch) with zero build step.
 */

export const DEFAULT_BASE_URL = "https://trackpin.co";
export const FREE_KEY_URL = "https://trackpin.co/developers/request?plan=free";

function normalizeBaseUrl(raw) {
  return String(raw || DEFAULT_BASE_URL)
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/i, "");
}

function parseIntHeader(headers, name) {
  const raw = headers?.get?.(name);
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function parseRateLimit(headers) {
  const limit = parseIntHeader(headers, "x-ratelimit-limit");
  const remaining = parseIntHeader(headers, "x-ratelimit-remaining");
  const reset = headers?.get?.("x-ratelimit-reset") ?? null;
  if (limit === null && remaining === null && reset === null) return null;
  return { limit, remaining, reset };
}

function buildQuery(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === "") continue;
    if (typeof v === "boolean") {
      sp.set(k, v ? "1" : "0");
    } else {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export class TrackPinError extends Error {
  constructor(message, { status = 0, code = "error", body = null, rateLimit = null } = {}) {
    super(message);
    this.name = "TrackPinError";
    this.status = status;
    this.code = code;
    this.body = body;
    this.rateLimit = rateLimit;
  }
}

export class AuthError extends TrackPinError {
  constructor(message, opts = {}) {
    super(message, opts);
    this.name = "AuthError";
  }
}

export class NotFoundError extends TrackPinError {
  constructor(message, opts = {}) {
    super(message, opts);
    this.name = "NotFoundError";
    this.tracking = opts.body?.tracking ?? null;
  }
}

export class RateLimitError extends TrackPinError {
  constructor(message, opts = {}) {
    super(message, opts);
    this.name = "RateLimitError";
    this.limit = opts.body?.limit ?? opts.rateLimit?.limit ?? null;
    this.used = opts.body?.used ?? null;
    this.window_s = opts.body?.window_s ?? null;
    this.retry_after_s = opts.retryAfterS ?? opts.body?.retry_after_s ?? null;
  }
}

export class TrackPinClient {
  constructor(options = {}) {
    const opts = typeof options === "string" ? { apiKey: options } : options || {};
    const envKey = typeof process !== "undefined" && process.env ? process.env.TRACKPIN_API_KEY : undefined;
    const envBase = typeof process !== "undefined" && process.env ? process.env.TRACKPIN_API_BASE : undefined;

    this.apiKey = String(opts.apiKey ?? envKey ?? "").trim();
    this.baseUrl = normalizeBaseUrl(opts.baseUrl ?? envBase ?? DEFAULT_BASE_URL);
    this.timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : 30_000;
    this._fetch = opts.fetch ?? globalThis.fetch;
    this.lastRateLimit = null;

    if (typeof this._fetch !== "function") {
      throw new TrackPinError("Global fetch is unavailable; pass a custom fetch option or use Node.js 20+.");
    }
  }

  async _request(path, query = undefined) {
    if (!this.apiKey) {
      throw new AuthError(
        `Missing TrackPin API key. Pass { apiKey: "pk_..." } or set TRACKPIN_API_KEY. Get a free key (50 req/day) at ${FREE_KEY_URL}.`,
        { status: 401, code: "missing api key" },
      );
    }

    const url = `${this.baseUrl}${path}${buildQuery(query)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let res;
    try {
      res = await this._fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: "application/json",
          "User-Agent": "trackpin-js/0.1.0",
        },
        signal: controller.signal,
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new TrackPinError(`TrackPin API request timed out after ${this.timeoutMs}ms`, {
          status: 0,
          code: "timeout",
        });
      }
      throw new TrackPinError(`Network error calling TrackPin API: ${err?.message || String(err)}`, {
        status: 0,
        code: "network_error",
      });
    } finally {
      clearTimeout(timer);
    }

    const rateLimit = parseRateLimit(res.headers);
    if (rateLimit) this.lastRateLimit = rateLimit;

    const rawText = await res.text();
    let body = null;
    if (rawText) {
      try {
        body = JSON.parse(rawText);
      } catch {
        body = { error: rawText };
      }
    }

    if (res.ok) return body;

    const code = typeof body?.error === "string" ? body.error : `http_${res.status}`;
    const opts = { status: res.status, code, body, rateLimit };

    if (res.status === 401 || res.status === 403) {
      throw new AuthError(`TrackPin API auth error (${res.status}): ${code}`, opts);
    }
    if (res.status === 404) {
      throw new NotFoundError(`TrackPin API not found (404): ${code}`, opts);
    }
    if (res.status === 429) {
      const retryAfterS = body?.retry_after_s ?? parseIntHeader(res.headers, "retry-after");
      throw new RateLimitError(`TrackPin API rate limit (${res.status}): ${code}`, { ...opts, retryAfterS });
    }
    throw new TrackPinError(`TrackPin API error (${res.status}): ${code}`, opts);
  }

  /**
   * GET /api/v1/product/{asin}
   */
  async getProduct(asin, options = {}) {
    const cleanAsin = String(asin ?? "").trim().toUpperCase();
    if (!cleanAsin) {
      throw new TrackPinError("asin is required", { status: 400, code: "invalid asin" });
    }
    const query = {};
    if (options.history !== undefined) query.history = options.history ? 1 : 0;
    else if (options.include_history !== undefined) query.history = options.include_history ? 1 : 0;
    if (options.live !== undefined) query.live = options.live ? 1 : 0;
    if (options.live_timeout_ms !== undefined) query.live_timeout_ms = Math.floor(Number(options.live_timeout_ms));
    if (options.discover !== undefined) query.discover = options.discover ? 1 : 0;
    return this._request(`/api/v1/product/${encodeURIComponent(cleanAsin)}`, query);
  }

  /**
   * GET /api/v1/deals
   */
  async listDeals(params = {}) {
    const query = {
      state: params.state,
      min_discount: params.min_discount,
      max_discount: params.max_discount,
      category: params.category,
      min_price_cents: params.min_price_cents,
      max_price_cents: params.max_price_cents,
      in_stock: params.in_stock === undefined ? undefined : params.in_stock ? 1 : 0,
      seen_within_hours: params.seen_within_hours,
      min_rating: params.min_rating,
      min_reviews: params.min_reviews,
      min_history_days: params.min_history_days,
      lowest_seen: params.lowest_seen === undefined ? undefined : params.lowest_seen ? 1 : 0,
      include_suspect: params.include_suspect === undefined ? undefined : params.include_suspect ? 1 : 0,
      sort: params.sort,
      limit: params.limit,
      cursor: params.cursor,
    };
    return this._request("/api/v1/deals", query);
  }

  /**
   * Async iterator over paginated GET /api/v1/deals results.
   */
  async *iterateDeals(params = {}) {
    let cursor = params.cursor;
    while (true) {
      const page = await this.listDeals({ ...params, cursor });
      for (const deal of page.deals || []) {
        yield deal;
      }
      if (!page.next_cursor) break;
      cursor = page.next_cursor;
    }
  }

  /**
   * GET /api/v1/search
   */
  async searchProducts(query, options = {}) {
    const q = String(query ?? "").trim();
    if (!q) {
      throw new TrackPinError("query is required", { status: 400, code: "query too short" });
    }
    const params = { q };
    if (options.limit !== undefined) params.limit = options.limit;
    return this._request("/api/v1/search", params);
  }

  /**
   * GET /api/v1/usage (unmetered)
   */
  async getUsage() {
    return this._request("/api/v1/usage");
  }
}

export default TrackPinClient;
