"""Checks RouterHouse webhook requests (hand-written, not generated). Standard library only.

Header RouterHouse-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import time
from typing import Any, Optional, Union

_HEX64 = re.compile(r"^[0-9a-fA-F]{64}$")
_T = re.compile(r"^\d{1,12}$")


def verify_webhook(raw_body: Union[bytes, str], header: Optional[str], secret: str, tolerance_sec: int = 300, now: Optional[float] = None) -> bool:
    """True when raw_body (the exact bytes received; do not re-serialise parsed JSON) was signed by RouterHouse with your
    endpoint secret and the timestamp is at most tolerance_sec seconds from now. Refuse the request otherwise. Keep the
    event ids you handled: retries and resends reuse the id. The compare is constant-time (hmac.compare_digest)."""
    if not header or not secret:
        return False
    t = None
    sigs = []
    for part in header.split(","):
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        if k == "t" and _T.match(v):
            t = int(v)
        elif k == "v1" and _HEX64.match(v):
            sigs.append(v.lower())
    if t is None or not sigs or tolerance_sec < 0:
        return False
    current = time.time() if now is None else now
    if abs(current - t) > tolerance_sec:
        return False
    body = raw_body.encode("utf-8") if isinstance(raw_body, str) else bytes(raw_body)
    mac = hmac.new(secret.encode("utf-8"), str(t).encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    ok = False
    for s in sigs:
        ok = hmac.compare_digest(mac, s) or ok
    return ok


def parse_webhook(raw_body: Union[bytes, str], header: Optional[str], secret: str, tolerance_sec: int = 300, now: Optional[float] = None) -> Optional[Any]:
    """verify_webhook, then json.loads: the event, or None when the signature does not check out."""
    if not verify_webhook(raw_body, header, secret, tolerance_sec, now):
        return None
    try:
        return json.loads(raw_body if isinstance(raw_body, str) else bytes(raw_body).decode("utf-8"))
    except ValueError:
        return None
