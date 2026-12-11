"""Webhook check (shared vector), typed errors, retries with Retry-After, token search (not open yet), order issues."""
import json, os, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import routerhouse as rh  # noqa: E402
from routerhouse import RouterHouse, RouterHouseError, verify_webhook, parse_webhook  # noqa: E402

with open(os.path.join(os.path.dirname(__file__), "..", "..", "..", "examples", "fixtures", "webhook.json"), encoding="utf-8") as _f:
    FX = json.load(_f)
with open(os.path.join(os.path.dirname(__file__), "..", "..", "..", "tools", "fixtures", "webhook-vectors.json"), encoding="utf-8") as _f:
    VECTORS = json.load(_f)

STATE = {"chains": 0, "post": 0}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, headers=None):
        b = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith("/v1/chains"):
            STATE["chains"] += 1
            if STATE["chains"] < 3:
                return self._send(503, {"error": {"code": "BUSY", "message": "busy"}}, {"retry-after": "0"})
            return self._send(200, {"chains": []})
        if self.path.startswith("/v1/tokens/search"):
            return self._send(404, {"error": {"code": "NOT_FOUND", "message": "Unknown path"}})
        if self.path.startswith("/v1/order"):
            return self._send(200, {"transaction": None, "issues": {"balance": {"token": "0xusdc", "have": "0", "need": "1000000"}}})
        if self.path.startswith("/v1/quote"):
            return self._send(422, {"error": {"code": "FAIR_PRICE_REFUSED", "message": "too far"}})
        return self._send(404, {})

    def do_POST(self):
        STATE["post"] += 1
        return self._send(503, {"error": {"code": "BUSY", "message": "busy"}}, {"retry-after": "0"})


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        cls.base = "http://127.0.0.1:%d" % cls.s.server_port

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()

    def test_webhook_vector(self):
        self.assertTrue(verify_webhook(FX["body"], FX["header"], FX["secret"], now=FX["t"] + 10))
        self.assertTrue(verify_webhook(FX["body"].encode(), FX["header"], FX["secret"], now=FX["t"]))
        self.assertFalse(verify_webhook(FX["body"] + " ", FX["header"], FX["secret"], now=FX["t"]))
        self.assertFalse(verify_webhook(FX["body"], FX["header"], "whsec_other", now=FX["t"]))
        self.assertEqual(parse_webhook(FX["body"], FX["header"], FX["secret"], now=FX["t"])["type"], "order.filled")

    def test_webhook_shared_vectors(self):
        for v in VECTORS["cases"]:
            got = verify_webhook(v["body"], v["header"], VECTORS["secret"], tolerance_sec=v.get("toleranceSec", 300), now=v["now"])
            self.assertEqual(got, v["valid"], v["name"])

    def test_webhook_compare_is_constant_time(self):
        import inspect
        self.assertIn("hmac.compare_digest", inspect.getsource(rh.webhook.verify_webhook))

    def test_typed_errors(self):
        c = RouterHouse(base_url=self.base, retries=0)
        with self.assertRaises(rh.PriceRefusedError) as e:
            c.get_quote(chain_id=8453, input_token="0x" + "0" * 40, output_token="0x" + "1" * 40, amount=1)
        self.assertIsInstance(e.exception, RouterHouseError)
        self.assertEqual(e.exception.code, "FAIR_PRICE_REFUSED")
        self.assertIs(rh.error_for("x", "RATE_LIMITED", 429).__class__, rh.RateLimitedError)
        self.assertIs(rh.error_for("x", "SOMETHING_NEW", 400).__class__, RouterHouseError)

    def test_reads_retry_after_503_and_posts_do_not(self):
        STATE["chains"] = 0
        seen = []
        c = RouterHouse(base_url=self.base, retries=3, on_retry=lambda a, w, e: seen.append((a, w, e.code)))
        self.assertEqual(c.get_chains(), {"chains": []})
        self.assertEqual([s[2] for s in seen], ["BUSY", "BUSY"])
        STATE["post"] = 0
        with self.assertRaises(rh.BusyError):
            c.create_webhook({"url": "https://example.com/h"})
        self.assertEqual(STATE["post"], 1, "a POST after 503 is not retried")

    def test_order_issues(self):
        c = RouterHouse(base_url=self.base, retries=0)
        o = c.get_order(chain_id=8453, input_token="0x" + "0" * 40, output_token="0x" + "1" * 40, amount=1, taker="0x" + "2" * 40)
        self.assertEqual(rh.order_issues(o)[0]["kind"], "balance")
        with self.assertRaises(rh.InsufficientBalanceError) as e:
            rh.assert_no_issues(o)
        self.assertEqual(e.exception.details["need"], "1000000")


if __name__ == "__main__":
    unittest.main()
