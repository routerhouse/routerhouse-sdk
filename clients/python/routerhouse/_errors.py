"""RouterHouse errors: RouterHouseError and one subclass per kind of answer (hand-written, not generated).

Every non-2xx answer raises an instance of the class ERROR_CLASSES maps its code to; all are RouterHouseError, so
`except RouterHouseError` and `.code` keep working, and you can catch a whole kind (RateLimitedError, NoRouteError...).
"""
from __future__ import annotations

from typing import Any, Dict, Optional, Type


class RouterHouseError(Exception):
    """Any non-2xx answer: .code is the API's error code, .status the HTTP status, .retry_after seconds (429 / 503)."""

    def __init__(self, message: str, code: str, status: int, details: Optional[Dict[str, Any]] = None, retry_after: Optional[float] = None):
        super().__init__(message)
        self.code = code
        self.status = status
        self.details = details or {}
        self.retry_after = retry_after

    @property
    def retryable(self) -> bool:
        return self.status in (429, 503) or self.code in ("NETWORK", "TIMEOUT")


class RateLimitedError(RouterHouseError):
    """429 RATE_LIMITED: wait .retry_after seconds."""


class BusyError(RouterHouseError):
    """503 BUSY: ask again after `retry_after` seconds. It never means "no route"."""


class AuthError(RouterHouseError):
    """The key is missing, wrong, not allowed from this origin, or the call is server-to-server only."""


class BadRequestError(RouterHouseError):
    """A parameter the API refuses. Fix the request."""


class NoRouteError(RouterHouseError):
    """No route for this pair and amount (or the venues you named cannot take it)."""


class PriceRefusedError(RouterHouseError):
    """The price is too far from the independent reference, or the price impact is too high."""


class StockClosedError(RouterHouseError):
    """A tokenised-stock order RouterHouse will not build now."""


class InsufficientBalanceError(RouterHouseError):
    """The taker does not hold enough of the input token (.details: token, have, need)."""


class InsufficientGasError(RouterHouseError):
    """The taker does not hold enough native coin for the network fee (.details: token, have, need)."""


class NotFoundError(RouterHouseError):
    """A chain, token, order or endpoint that does not exist."""


class UpstreamError(RouterHouseError):
    """A RouterHouse dependency did not answer; worth retrying later."""


class NetworkError(RouterHouseError):
    """The API could not be reached or did not answer in time."""


class NotOpenYetError(RouterHouseError):
    """Built but not open on RouterHouse yet."""


class PaymentRequiredError(RouterHouseError):
    """x402: the call needs a payment."""


ERROR_CLASSES: Dict[str, Type[RouterHouseError]] = {
    "RATE_LIMITED": RateLimitedError,
    "TOO_MANY_STREAMS": RateLimitedError,
    "BUSY": BusyError,
    **{c: AuthError for c in ("INVALID_KEY", "KEY_REQUIRED", "ORIGIN_NOT_ALLOWED", "KEY_STOPPED", "SERVER_ONLY")},
    **{c: BadRequestError for c in ("BAD_REQUEST", "AMOUNT_TOO_SMALL", "METHOD_NOT_ALLOWED", "SLIPPAGE_TOO_HIGH", "APPROVAL_REQUIRED", "TOO_MANY_ALERTS", "TOO_MANY_FOLLOWS",
                                    "TOO_MANY_WALLETS", "TOO_MANY_ENDPOINTS", "DUPLICATE_ENDPOINT", "ALERTS_OFF", "FOLLOWS_OFF", "STREAM_OFF", "XCHAIN_OVER_LIMIT",
                                    "XCHAIN_HYPE_ONLY", "XCHAIN_ASSET_NOT_ACCEPTED", "XCHAIN_AMOUNT_TOO_SMALL", "XCHAIN_LEG_REFUSED",
                                    "RECIPIENTS_EXCEED_MIN_OUT", "NOT_SUPPORTED")},
    **{c: NoRouteError for c in ("NO_ROUTE", "ROUTE_NOT_FOUND", "EXACT_OUT_NOT_REACHED", "VENUE_NOT_AVAILABLE", "VENUE_FILTER_NOT_BUILDABLE", "NO_STOCKS", "NO_PRICE")},
    **{c: PriceRefusedError for c in ("FAIR_PRICE_REFUSED", "PRICE_IMPACT_TOO_HIGH", "XCHAIN_PRICE_STALE", "XCHAIN_PRICE_UNAVAILABLE")},
    **{c: StockClosedError for c in ("STOCK_TRADING_CLOSED", "MARKET_CLOSED", "STOCK_EXCLUDED", "STOCK_CHECK_UNAVAILABLE")},
    "INSUFFICIENT_BALANCE": InsufficientBalanceError,
    "INSUFFICIENT_GAS": InsufficientGasError,
    **{c: NotFoundError for c in ("NOT_FOUND", "TOKEN_NOT_FOUND", "UNSUPPORTED_CHAIN")},
    **{c: UpstreamError for c in ("UPSTREAM_UNAVAILABLE", "SOLANA_UNAVAILABLE", "SOLANA_TOO_FAST", "NO_ROUTE_NOW", "VENUE_UNAVAILABLE", "UPSTREAM_ERROR", "RPC_UNAVAILABLE", "KEYCHECK_DOWN", "STATE_UNREADABLE", "ROUTER_PAUSED", "SIMULATION_FAILED",
                                  "XCHAIN_FEE_UNKNOWN", "INTERNAL")},
    **{c: NetworkError for c in ("NETWORK", "TIMEOUT")},
    **{c: NotOpenYetError for c in ("NOT_OPEN_YET", "NOT_SUPPORTED_YET", "XCHAIN_NOT_DEPLOYED")},
    "PAYMENT": PaymentRequiredError,
}


def error_for(message: str, code: str, status: int, details: Optional[Dict[str, Any]] = None, retry_after: Optional[float] = None) -> RouterHouseError:
    """The error for a code: its class from ERROR_CLASSES (RouterHouseError for a code that is new)."""
    return ERROR_CLASSES.get(code, RouterHouseError)(message, code, status, details, retry_after)


NOT_OPEN_YET = {
}


def order_issues(order: Any) -> list:
    """The shortfalls of an order as a list of dicts with kind 'balance' or 'gas' (token, have, need). [] when none."""
    issues = (order or {}).get("issues") if isinstance(order, dict) else None
    out = []
    for kind in ("balance", "gas"):
        x = (issues or {}).get(kind)
        if x:
            out.append(dict(x, kind=kind))
    return out


def assert_no_issues(order: Any) -> None:
    """Raises InsufficientBalanceError / InsufficientGasError when the order carries a shortfall. Nothing is signed."""
    for x in order_issues(order):
        code = "INSUFFICIENT_GAS" if x["kind"] == "gas" else "INSUFFICIENT_BALANCE"
        msg = x.get("message") or "Not enough %s: the wallet holds %s, it needs %s (base units)." % (x.get("token"), x.get("have"), x.get("need"))
        raise error_for(msg, code, 0, {k: x.get(k) for k in ("token", "have", "need", "kind")})
