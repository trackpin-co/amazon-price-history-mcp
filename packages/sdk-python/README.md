# `trackpin` (Python SDK)

Official stdlib-only Python 3.9+ SDK for the [TrackPin](https://trackpin.co) Amazon US price history & deal verdict API.

- **Zero third-party dependencies** — built on Python's standard library (`urllib.request`, `dataclasses`, `typing`).
- Authenticates with `Authorization: Bearer pk_...` (automatically reads `TRACKPIN_API_KEY` if omitted).
- Free tier: **50 requests/day**, no credit card required at <https://trackpin.co/developers/request?plan=free>. Pro is $29/mo (20,000 req/day), Business is $199/mo (250,000 req/day).

## Install

```bash
pip install trackpin
```

## Quickstart

```python
from trackpin import TrackPinClient, RateLimitError

client = TrackPinClient()  # reads TRACKPIN_API_KEY from env

# 1. Check an ASIN's verdict and normal selling price
product = client.get_product("B01NBKTPTS", history=False)
print(product["verdict"]["text"], product["price"]["current_cents"], product["price"]["reference_cents"])

# 2. List verified deals below normal price
deals = client.list_deals(category="Kitchen", min_discount=20, max_price_cents=10000, in_stock=True, limit=25)

# 3. Search by product title or amazon.com link
results = client.search_products("air fryer", limit=10)

# 4. Check remaining daily quota (unmetered)
usage = client.get_usage()
print(usage["remaining"], "/", usage["limit"])
```

## Exceptions

- `AuthError` (`401` / `403`)
- `NotFoundError` (`404`, with `.tracking`)
- `RateLimitError` (`429`, with `.limit`, `.used`, `.window_s`, `.retry_after_s`)
- `TrackPinError` (base class with `.status`, `.error`, `.body`, `.rate_limit`)

## Links

- MCP & SDK docs: <https://trackpin.co/developers/mcp>
- Full REST reference: <https://trackpin.co/developers/docs>
- OpenAPI 3.1: <https://trackpin.co/openapi.yaml> · <https://trackpin.co/openapi.json>
