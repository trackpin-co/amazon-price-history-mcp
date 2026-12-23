import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

# Ensure local package is importable without installing
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from trackpin import (
    AuthError,
    NotFoundError,
    RateLimitError,
    TrackPinClient,
    TrackPinError,
)


class _MockHandler(BaseHTTPRequestHandler):
    seen: list[dict] = []

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return

    def _send(self, status: int, payload: dict, extra_headers: dict | None = None) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-RateLimit-Limit", "50")
        self.send_header("X-RateLimit-Remaining", "45")
        self.send_header("X-RateLimit-Reset", "2026-12-22T00:00:00.000Z")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        params = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        auth = self.headers.get("Authorization")
        self.seen.append({"path": parsed.path, "params": params, "auth": auth})

        if auth == "Bearer pk_bad":
            self._send(401, {"error": "invalid api key"})
            return
        if auth == "Bearer pk_quota":
            self._send(429, {"error": "daily quota exceeded", "limit": 50, "used": 50}, {"X-RateLimit-Remaining": "0"})
            return
        if auth != "Bearer pk_py_test":
            self._send(401, {"error": "missing api key"})
            return

        if parsed.path == "/api/v1/product/B01NBKTPTS":
            self._send(
                200,
                {
                    "asin": "B01NBKTPTS",
                    "title": "Instant Pot Duo",
                    "currency": "USD",
                    "price": {"current_cents": 6995, "reference_cents": 9995, "discount_pct": 30.02, "is_deal": True},
                    "verdict": {"label": "great", "text": "Great price", "evidence": "strong"},
                },
            )
            return

        if parsed.path == "/api/v1/product/B000000000":
            self._send(404, {"error": "not found", "tracking": {"started": False, "status": "not_listed"}})
            return

        if parsed.path == "/api/v1/deals":
            if params.get("cursor") == "p2":
                self._send(
                    200,
                    {
                        "state": "live",
                        "min_discount": 20,
                        "count": 1,
                        "total_capped": False,
                        "next_cursor": None,
                        "deals": [{"asin": "B08N5WRWNW", "discount_pct": 21.0}],
                    },
                )
            else:
                self._send(
                    200,
                    {
                        "state": "live",
                        "min_discount": 20,
                        "count": 1,
                        "total_capped": False,
                        "next_cursor": "p2",
                        "deals": [{"asin": "B01NBKTPTS", "discount_pct": 30.02}],
                    },
                )
            return

        if parsed.path == "/api/v1/search":
            self._send(
                200,
                {
                    "query": params.get("q"),
                    "resolved": None,
                    "count": 1,
                    "results": [{"asin": "B01NBKTPTS", "title": "Instant Pot Duo"}],
                },
            )
            return

        if parsed.path == "/api/v1/usage":
            self._send(
                200,
                {
                    "plan": "free",
                    "label": "Free",
                    "used": 5,
                    "limit": 50,
                    "remaining": 45,
                    "reset": "2026-12-22T00:00:00.000Z",
                    "key_prefix": "pk_py_test_",
                },
            )
            return

        self._send(404, {"error": "not found"})


class TestTrackPinClient(unittest.TestCase):
    server: HTTPServer
    thread: threading.Thread
    base_url: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.server = HTTPServer(("127.0.0.1", 0), _MockHandler)
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def test_get_product_and_rate_limit_headers(self) -> None:
        client = TrackPinClient("pk_py_test", base_url=self.base_url)
        data = client.get_product("b01nbktpts", history=False, discover=False)
        self.assertEqual(data["asin"], "B01NBKTPTS")
        self.assertEqual(data["verdict"]["label"], "great")
        self.assertEqual(_MockHandler.seen[-1]["params"]["history"], "0")
        self.assertEqual(_MockHandler.seen[-1]["params"]["discover"], "0")
        self.assertIsNotNone(client.last_rate_limit)
        self.assertEqual(client.last_rate_limit.limit, 50)
        self.assertEqual(client.last_rate_limit.remaining, 45)

    def test_list_and_iter_deals(self) -> None:
        client = TrackPinClient("pk_py_test", base_url=self.base_url)
        asins = [d["asin"] for d in client.iter_deals(category="Kitchen", min_discount=20, in_stock=True)]
        self.assertEqual(asins, ["B01NBKTPTS", "B08N5WRWNW"])

    def test_search_products(self) -> None:
        client = TrackPinClient("pk_py_test", base_url=self.base_url)
        res = client.search_products("instant pot", limit=10)
        self.assertEqual(res["count"], 1)
        self.assertEqual(_MockHandler.seen[-1]["params"]["q"], "instant pot")
        self.assertEqual(_MockHandler.seen[-1]["params"]["limit"], "10")

    def test_get_usage(self) -> None:
        with TrackPinClient("pk_py_test", base_url=self.base_url) as client:
            usage = client.get_usage()
            self.assertEqual(usage["plan"], "free")
            self.assertEqual(usage["limit"], 50)
            self.assertEqual(usage["remaining"], 45)

    def test_errors(self) -> None:
        client = TrackPinClient("pk_py_test", base_url=self.base_url)
        with self.assertRaises(NotFoundError) as nf:
            client.get_product("B000000000")
        self.assertEqual(nf.exception.status, 404)
        self.assertEqual(nf.exception.tracking["status"], "not_listed")

        with self.assertRaises(AuthError):
            TrackPinClient("", base_url=self.base_url).get_usage()

        with self.assertRaises(AuthError):
            TrackPinClient("pk_bad", base_url=self.base_url).get_usage()

        with self.assertRaises(RateLimitError) as rl:
            TrackPinClient("pk_quota", base_url=self.base_url).list_deals()
        self.assertIsInstance(rl.exception, TrackPinError)
        self.assertEqual(rl.exception.status, 429)
        self.assertEqual(rl.exception.limit, 50)
        self.assertEqual(rl.exception.used, 50)


if __name__ == "__main__":
    unittest.main()
