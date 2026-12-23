export const DEFAULT_BASE_URL: string;
export const FREE_KEY_URL: string;

export type PlanId = "free" | "pro" | "business";
export type VerdictLabel = "great" | "good" | "normal" | "above" | "steady" | "early";
export type EvidenceLevel = "strong" | "moderate" | "thin" | "none";
export type PriceSource = "live" | "stored";
export type ListingClaimClass = "holds_up" | "smaller" | "not_below_normal" | "unchecked";
export type DealsState = "live" | "archive";
export type DealsSort = "discount" | "saving" | "price" | "recent";

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  reset: string | null;
}

export interface ProductPrice {
  current_cents: number | null;
  reference_cents: number | null;
  discount_pct: number | null;
  is_deal: boolean;
  observed_at: number | null;
  changed_at: number | null;
  checked_at: number | null;
  source: PriceSource;
}

export interface ProductVerdict {
  label: VerdictLabel;
  text: string;
  pct_vs_normal: number | null;
  evidence: EvidenceLevel;
  stale: boolean;
  suspect: boolean;
  steady_since: number | null;
  sentence: string;
}

export interface ListingClaim {
  label: string;
  listing_reference_cents: number;
  claimed_pct: number;
  real_pct: number | null;
  class: ListingClaimClass;
  observed_at: number | null;
}

export interface PriceStats {
  min_cents: number | null;
  max_cents: number | null;
  avg_cents: number | null;
  history_days: number;
  price_levels: number;
  price_changes: number;
  distinct_prices: number;
  lowest_at: number | null;
}

export interface PriceStep {
  price_cents: number;
  from: number;
  to: number;
}

export interface LiveCheckResult {
  status: "ok" | "failed" | "unavailable";
  reason: string | null;
  checked_at: number | null;
  shared: boolean;
  latency_ms: number;
  price_cents: number | null;
  in_stock: boolean | null;
  previous_cents: number | null;
  previous_observed_at: number | null;
  changed: boolean | null;
  recorded: boolean;
}

export interface TrackingInfo {
  started: boolean;
  new: boolean;
  status: "started" | "not_listed" | "failed" | "unavailable" | "blocked" | "disabled";
  reason: string | null;
  since: number | null;
  source: "api" | "site";
  first_scan_eta_s: number | null;
  verdict_after_days: number | null;
  retry_after_s: number | null;
}

export interface ProductResponse {
  asin: string;
  title: string | null;
  image: string | null;
  currency: string;
  category: string | null;
  category_label: string | null;
  in_stock: boolean | null;
  price: ProductPrice;
  verdict: ProductVerdict;
  listing_claim: ListingClaim | null;
  stats: PriceStats;
  history?: PriceStep[];
  last_seen: number | null;
  live?: LiveCheckResult;
  tracking?: TrackingInfo;
}

export interface GetProductOptions {
  /** Set false to omit history[] (passes history=0). Defaults to true. */
  history?: boolean;
  /** Alias for history. */
  include_history?: boolean;
  /** Pro/Business only: perform a live amazon.com check (costs 5 requests when ok). */
  live?: boolean;
  /** Live check / discovery wait timeout in ms. */
  live_timeout_ms?: number;
  /** Set false (discover=0) to return 404 immediately for untracked ASINs. */
  discover?: boolean;
}

export interface DealRow {
  asin: string;
  title: string | null;
  image: string | null;
  rating: number | null;
  review_count: number | null;
  category: string | null;
  category_label: string | null;
  in_stock: boolean | null;
  current_cents: number | null;
  reference_cents: number | null;
  discount_pct: number | null;
  seen_at: number | null;
  verdict: {
    label: "great" | "good" | "normal";
    pct_vs_normal: number | null;
  };
  listing_claim: {
    label: string;
    claimed_pct: number;
  } | null;
  was_cents?: number | null;
  ended_at?: number | null;
  suspect?: boolean;
}

export interface DealsParams {
  state?: DealsState;
  min_discount?: number;
  max_discount?: number;
  category?: string;
  min_price_cents?: number;
  max_price_cents?: number;
  in_stock?: boolean;
  seen_within_hours?: number;
  min_rating?: number;
  min_reviews?: number;
  min_history_days?: number;
  lowest_seen?: boolean;
  include_suspect?: boolean;
  sort?: DealsSort;
  limit?: number;
  cursor?: string;
}

export interface DealsResponse {
  state: DealsState;
  min_discount: number;
  count: number;
  total_capped: boolean;
  next_cursor: string | null;
  deals: DealRow[];
}

export interface SearchResult {
  asin: string;
  title: string | null;
  image: string | null;
  rating: number | null;
  review_count: number | null;
  in_stock: boolean | null;
  price: {
    current_cents: number | null;
    reference_cents: number | null;
    discount_pct: number | null;
    observed_at: number | null;
  } | null;
  verdict: {
    label: VerdictLabel;
  } | null;
}

export interface SearchOptions {
  /** Max results (1-50, default 20). */
  limit?: number;
}

export interface SearchResponse {
  query: string;
  resolved: { asin: string } | null;
  count: number;
  results: SearchResult[];
}

export interface DirectUsageResponse {
  plan: PlanId;
  label: string;
  used: number;
  limit: number;
  remaining: number;
  reset: string;
  key_prefix: string;
}

export interface RapidApiUsageResponse {
  channel: "rapidapi";
  message: string;
}

export type UsageResponse = DirectUsageResponse | RapidApiUsageResponse;

export interface TrackPinClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export class TrackPinError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown> | null;
  rateLimit: RateLimitInfo | null;
  constructor(
    message: string,
    opts?: {
      status?: number;
      code?: string;
      body?: Record<string, unknown> | null;
      rateLimit?: RateLimitInfo | null;
    },
  );
}

export class AuthError extends TrackPinError {}

export class NotFoundError extends TrackPinError {
  tracking: TrackingInfo | null;
}

export class RateLimitError extends TrackPinError {
  limit: number | null;
  used: number | null;
  window_s: number | null;
  retry_after_s: number | null;
}

export class TrackPinClient {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  lastRateLimit: RateLimitInfo | null;

  constructor(options?: TrackPinClientOptions | string);
  getProduct(asin: string, options?: GetProductOptions): Promise<ProductResponse>;
  listDeals(params?: DealsParams): Promise<DealsResponse>;
  iterateDeals(params?: DealsParams): AsyncGenerator<DealRow, void, unknown>;
  searchProducts(query: string, options?: SearchOptions): Promise<SearchResponse>;
  getUsage(): Promise<UsageResponse>;
}

export default TrackPinClient;
