"""Stdlib-only Python 3.9+ client for the TrackPin v1 Amazon price history API."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any, Iterator, Mapping, Optional, TypedDict
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

DEFAULT_BASE_URL = "https://trackpin.co"
FREE_KEY_URL = "https://trackpin.co/developers/request?plan=free"
USER_AGENT = "trackpin-python/0.1.0"


@dataclass(frozen=True)
class RateLimitInfo:
    """Parsed daily quota headers returned by TrackPin API responses."""

    limit: Optional[int] = None
    remaining: Optional[int] = None
    reset: Optional[str] = None


class ProductPrice(TypedDict, total=False):
    current_cents: Optional[int]
    reference_cents: Optional[int]
    discount_pct: Optional[float]
    is_deal: bool
    observed_at: Optional[int]
    changed_at: Optional[int]
    checked_at: Optional[int]
    source: str


class ProductVerdict(TypedDict, total=False):
    label: str
    text: str
    pct_vs_normal: Optional[float]
    evidence: str
    stale: bool
    suspect: bool
    steady_since: Optional[int]
    sentence: str


class ProductResponse(TypedDict, total=False):
    asin: str
    title: Optional[str]
    image: Optional[str]
    currency: str
    category: Optional[str]
    category_label: Optional[str]
    in_stock: Optional[bool]
    price: ProductPrice
    verdict: ProductVerdict
    listing_claim: Optional[dict[str, Any]]
    stats: dict[str, Any]
    history: list[dict[str, Any]]
    last_seen: Optional[int]
    live: dict[str, Any]
    tracking: dict[str, Any]


class DealsResponse(TypedDict, total=False):
    state: str
    min_discount: float
    count: int
    total_capped: bool
    next_cursor: Optional[str]
    deals: list[dict[str, Any]]


class SearchResponse(TypedDict, total=False):
    query: str
    resolved: Optional[dict[str, str]]
    count: int
    results: list[dict[str, Any]]


class UsageResponse(TypedDict, total=False):
    plan: str
    label: str
    used: int
    limit: int
    remaining: int
    reset: str
    key_prefix: str
    channel: str
    message: str


class TrackPinError(Exception):
    """Base exception for TrackPin API errors."""

    def __init__(
        self,
        message: str,
        *,
        status: int = 0,
        error: str = "error",
        body: Optional[dict[str, Any]] = None,
        rate_limit: Optional[RateLimitInfo] = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.error = error
        self.body = body
        self.rate_limit = rate_limit


class AuthError(TrackPinError):
    """Raised on 401 or 403 authentication/plan errors."""


class NotFoundError(TrackPinError):
    """Raised on 404 errors (exposes .tracking when discovery metadata is returned)."""

    def __init__(self, message: str, **kwargs: Any) -> None:
        super().__init__(message, **kwargs)
        body = kwargs.get("body") or {}
        self.tracking: Optional[dict[str, Any]] = body.get("tracking") if isinstance(body, dict) else None


class RateLimitError(TrackPinError):
    """Raised on 429 per-minute rate limit or daily quota exhaustion."""

    def __init__(
        self,
        message: str,
        *,
        retry_after_s: Optional[int] = None,
        **kwargs: Any,
    ) -> None:
        super().__init__(message, **kwargs)
        body = kwargs.get("body") or {}
        rate_limit: Optional[RateLimitInfo] = kwargs.get("rate_limit")
        self.limit: Optional[int] = body.get("limit") if isinstance(body, dict) else None
        if self.limit is None and rate_limit is not None:
            self.limit = rate_limit.limit
        self.used: Optional[int] = body.get("used") if isinstance(body, dict) else None
        self.window_s: Optional[int] = body.get("window_s") if isinstance(body, dict) else None
        self.retry_after_s: Optional[int] = (
            retry_after_s
            if retry_after_s is not None
            else (body.get("retry_after_s") if isinstance(body, dict) else None)
        )


def _normalize_base_url(raw: str) -> str:
    cleaned = (raw or DEFAULT_BASE_URL).strip().rstrip("/")
    if cleaned.lower().endswith("/api/v1"):
        cleaned = cleaned[:-7]
    return cleaned


def _parse_int(value: Optional[str]) -> Optional[int]:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except ValueError:
        return None


def _parse_rate_limit(headers: Mapping[str, Any]) -> Optional[RateLimitInfo]:
    limit = _parse_int(headers.get("X-RateLimit-Limit"))
    remaining = _parse_int(headers.get("X-RateLimit-Remaining"))
    reset = headers.get("X-RateLimit-Reset")
    if limit is None and remaining is None and reset is None:
        return None
    return RateLimitInfo(limit=limit, remaining=remaining, reset=reset)


class TrackPinClient:
    """Read-only HTTP client for the TrackPin v1 REST API."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        *,
        base_url: Optional[str] = None,
        timeout: float = 30.0,
    ) -> None:
        resolved_key = api_key if api_key is not None else os.environ.get("TRACKPIN_API_KEY", "")
        resolved_base = base_url if base_url is not None else os.environ.get("TRACKPIN_API_BASE", DEFAULT_BASE_URL)
        self.api_key: str = resolved_key.strip()
        self.base_url: str = _normalize_base_url(resolved_base)
        self.timeout: float = timeout
        self.last_rate_limit: Optional[RateLimitInfo] = None

    def __enter__(self) -> "TrackPinClient":
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        return None

    def _request(self, path: str, params: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        if not self.api_key:
            raise AuthError(
                f"Missing TrackPin API key. Pass api_key='pk_...' or set TRACKPIN_API_KEY. "
                f"Get a free key (50 requests/day) at {FREE_KEY_URL}.",
                status=401,
                error="missing api key",
            )

        query_items: list[tuple[str, str]] = []
        if params:
            for key, value in params.items():
                if value is None or value == "":
                    continue
                if isinstance(value, bool):
                    query_items.append((key, "1" if value else "0"))
                else:
                    query_items.append((key, str(value)))

        url = f"{self.base_url}{path}"
        if query_items:
            url = f"{url}?{urlencode(query_items)}"

        req = Request(
            url,
            method="GET",
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
        )

        try:
            with urlopen(req, timeout=self.timeout) as resp:
                rate_limit = _parse_rate_limit(resp.headers)
                if rate_limit is not None:
                    self.last_rate_limit = rate_limit
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except HTTPError as exc:
            rate_limit = _parse_rate_limit(exc.headers) if exc.headers else None
            if rate_limit is not None:
                self.last_rate_limit = rate_limit
            raw = exc.read().decode("utf-8", errors="replace")
            try:
                body: dict[str, Any] = json.loads(raw) if raw else {}
            except json.JSONDecodeError:
                body = {"error": raw}
            err_code = body.get("error") if isinstance(body.get("error"), str) else f"http_{exc.code}"
            err_kwargs: dict[str, Any] = {
                "status": exc.code,
                "error": err_code,
                "body": body,
                "rate_limit": rate_limit,
            }
            if exc.code in (401, 403):
                raise AuthError(f"TrackPin API auth error ({exc.code}): {err_code}", **err_kwargs) from exc
            if exc.code == 404:
                raise NotFoundError(f"TrackPin API not found (404): {err_code}", **err_kwargs) from exc
            if exc.code == 429:
                retry_after = _parse_int(exc.headers.get("Retry-After")) if exc.headers else None
                raise RateLimitError(
                    f"TrackPin API rate limit (429): {err_code}",
                    retry_after_s=retry_after,
                    **err_kwargs,
                ) from exc
            raise TrackPinError(f"TrackPin API error ({exc.code}): {err_code}", **err_kwargs) from exc
        except URLError as exc:
            raise TrackPinError(f"Network error calling TrackPin API: {exc.reason}", status=0, error="network_error") from exc

    def get_product(
        self,
        asin: str,
        *,
        history: bool = True,
        live: bool = False,
        live_timeout_ms: Optional[int] = None,
        discover: bool = True,
    ) -> ProductResponse:
        """GET /api/v1/product/{asin}."""
        clean_asin = (asin or "").strip().upper()
        if not clean_asin:
            raise TrackPinError("asin is required", status=400, error="invalid asin")
        params: dict[str, Any] = {}
        if not history:
            params["history"] = 0
        if live:
            params["live"] = 1
        if live_timeout_ms is not None:
            params["live_timeout_ms"] = int(live_timeout_ms)
        if not discover:
            params["discover"] = 0
        return self._request(f"/api/v1/product/{quote(clean_asin, safe='')}", params)  # type: ignore[return-value]

    def list_deals(
        self,
        *,
        state: Optional[str] = None,
        min_discount: Optional[float] = None,
        max_discount: Optional[float] = None,
        category: Optional[str] = None,
        min_price_cents: Optional[int] = None,
        max_price_cents: Optional[int] = None,
        in_stock: Optional[bool] = None,
        seen_within_hours: Optional[int] = None,
        min_rating: Optional[float] = None,
        min_reviews: Optional[int] = None,
        min_history_days: Optional[int] = None,
        lowest_seen: Optional[bool] = None,
        include_suspect: Optional[bool] = None,
        sort: Optional[str] = None,
        limit: Optional[int] = None,
        cursor: Optional[str] = None,
    ) -> DealsResponse:
        """GET /api/v1/deals."""
        params: dict[str, Any] = {
            "state": state,
            "min_discount": min_discount,
            "max_discount": max_discount,
            "category": category,
            "min_price_cents": min_price_cents,
            "max_price_cents": max_price_cents,
            "in_stock": in_stock,
            "seen_within_hours": seen_within_hours,
            "min_rating": min_rating,
            "min_reviews": min_reviews,
            "min_history_days": min_history_days,
            "lowest_seen": lowest_seen,
            "include_suspect": include_suspect,
            "sort": sort,
            "limit": limit,
            "cursor": cursor,
        }
        return self._request("/api/v1/deals", params)  # type: ignore[return-value]

    def iter_deals(self, **kwargs: Any) -> Iterator[dict[str, Any]]:
        """Yield deals across cursor pages from GET /api/v1/deals."""
        cursor = kwargs.pop("cursor", None)
        while True:
            page = self.list_deals(cursor=cursor, **kwargs)
            for deal in page.get("deals", []):
                yield deal
            cursor = page.get("next_cursor")
            if not cursor:
                break

    def search_products(self, q: str, *, limit: Optional[int] = None) -> SearchResponse:
        """GET /api/v1/search."""
        cleaned = (q or "").strip()
        if not cleaned:
            raise TrackPinError("q is required", status=400, error="query too short")
        params: dict[str, Any] = {"q": cleaned}
        if limit is not None:
            params["limit"] = limit
        return self._request("/api/v1/search", params)  # type: ignore[return-value]

    def get_usage(self) -> UsageResponse:
        """GET /api/v1/usage (unmetered)."""
        return self._request("/api/v1/usage")  # type: ignore[return-value]
