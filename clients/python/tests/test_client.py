import json, sys, threading, unittest, os
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from routerhouse import RouterHouse, RouterHouseError  # noqa: E402

SEEN = []
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        SEEN.append((self.path, self.headers.get("x-api-key")))
        if self.path.startswith("/v1/quote"):
            body, code = {"outAmount": "14531027", "venues": [{"name": "Uniswap v3"}]}, 200
        elif self.path.startswith("/v1/chains"):
            body, code = {"error": {"code": "RATE_LIMITED", "message": "slow"}}, 429
        else:
            body, code = {}, 404
        b = json.dumps(body).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("retry-after", "2"); self.send_header("x-ratelimit-tier", "keyless"); self.end_headers(); self.wfile.write(b)

class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        cls.rh = RouterHouse(api_key="rk_x", base_url="http://127.0.0.1:%d" % cls.s.server_port, retries=0)
    @classmethod
    def tearDownClass(cls): cls.s.shutdown()
    def test_quote(self):
        q = self.rh.get_quote(chain_id=8453, input_token="0x" + "0" * 40, output_token="0x" + "1" * 40, amount=10**16, exclude_venues=["A", "B"])
        self.assertEqual(q["venues"][0]["name"], "Uniswap v3")
        path, key = SEEN[-1]
        self.assertIn("amount=10000000000000000", path); self.assertIn("excludeVenues=A%2CB", path); self.assertEqual(key, "rk_x")
        self.assertEqual(self.rh.last_rate_limit["tier"], "keyless")
    def test_error(self):
        with self.assertRaises(RouterHouseError) as c: self.rh.get_chains()
        self.assertEqual(c.exception.code, "RATE_LIMITED"); self.assertEqual(c.exception.retry_after, 2.0); self.assertTrue(c.exception.retryable)

if __name__ == "__main__": unittest.main()
