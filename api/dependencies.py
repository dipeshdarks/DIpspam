"""HTTP middleware: structured access logging, body-size guard, rate limiting.

No third-party dependencies — the rate limiter is a per-instance fixed window
(best effort on serverless: each instance keeps its own counters, which is
documented in the README).
"""

from __future__ import annotations

import logging
import threading
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from dipspam import config

logger = logging.getLogger("dipspam.access")

RATE_LIMITED_PATHS = frozenset({"/api/predict", "/api/batch-predict"})


class RateLimiter:
    """Thread-safe fixed-window counter keyed by client identifier."""

    def __init__(self, max_requests: int, window_ms: int) -> None:
        self.max_requests = max_requests
        self.window_sec = max(window_ms, 1) / 1000.0
        self._lock = threading.Lock()
        self._buckets: dict[str, tuple[float, int]] = {}

    @property
    def enabled(self) -> bool:
        return self.max_requests > 0

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            first = forwarded.split(",")[0].strip()
            if first:
                return first
        if request.client and request.client.host:
            return request.client.host
        return "unknown"

    def check(self, request: Request) -> int | None:
        """Return None when allowed, else seconds until the window resets."""
        if not self.enabled:
            return None
        now = time.monotonic()
        key = self._client_key(request)
        with self._lock:
            if len(self._buckets) > 10_000:  # cheap opportunistic pruning
                expired = [k for k, (start, _) in self._buckets.items() if now - start >= self.window_sec]
                for k in expired:
                    del self._buckets[k]
            start, count = self._buckets.get(key, (now, 0))
            if now - start >= self.window_sec:
                start, count = now, 0
            count += 1
            self._buckets[key] = (start, count)
            if count > self.max_requests:
                return max(1, int(self.window_sec - (now - start)) + 1)
            return None


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns a request id, measures latency, logs one structured line."""

    async def dispatch(self, request: Request, call_next) -> Response:
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            ms = (time.perf_counter() - started) * 1000
            logger.error(
                "rid=%s method=%s path=%s status=500 ms=%.1f",
                rid,
                request.method,
                request.url.path,
                ms,
            )
            raise
        ms = (time.perf_counter() - started) * 1000
        response.headers["X-Request-Id"] = rid
        # Never log bodies — method/path/status/latency only.
        logger.info(
            "rid=%s method=%s path=%s status=%s ms=%.1f",
            rid,
            request.method,
            request.url.path,
            response.status_code,
            ms,
        )
        return response


class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    """Reject oversized request bodies with 413 before they reach handlers."""

    def __init__(self, app, limit_bytes: int = config.BODY_LIMIT_BYTES) -> None:
        super().__init__(app)
        self.limit_bytes = limit_bytes

    async def dispatch(self, request: Request, call_next) -> Response:
        raw = request.headers.get("content-length")
        if raw and raw.isdigit() and int(raw) > self.limit_bytes:
            return JSONResponse(
                {"detail": f"Request body exceeds {self.limit_bytes} bytes"},
                status_code=413,
            )
        return await call_next(request)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """429 on prediction endpoints once the per-client window is exceeded."""

    def __init__(self, app, limiter: RateLimiter) -> None:
        super().__init__(app)
        self.limiter = limiter

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "POST" and request.url.path in RATE_LIMITED_PATHS:
            retry_after = self.limiter.check(request)
            if retry_after is not None:
                return JSONResponse(
                    {
                        "detail": (
                            f"Rate limit exceeded — at most {self.limiter.max_requests} "
                            f"predictions per {int(self.limiter.window_sec)}s per client. "
                            "Try again shortly."
                        )
                    },
                    status_code=429,
                    headers={"Retry-After": str(retry_after)},
                )
        return await call_next(request)


def client_ip(request: Request) -> str:
    """Best-effort client identifier (kept for handlers/logging)."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded and forwarded.split(",")[0].strip():
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


__all__ = [
    "BodySizeLimitMiddleware",
    "RateLimitMiddleware",
    "RateLimiter",
    "RequestContextMiddleware",
    "client_ip",
]
