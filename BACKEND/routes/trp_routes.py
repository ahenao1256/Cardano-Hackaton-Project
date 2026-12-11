import json
from collections import deque
import math
from threading import Lock
import time
from typing import Any

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response

from BACKEND.settings import settings


router = APIRouter(tags=["trp"])

ALLOWED_METHODS = frozenset({"trp.resolve", "trp.submit", "trp.checkStatus"})
MAX_REQUEST_BYTES = 64 * 1024
RATE_LIMIT = 60
RATE_WINDOW_SECONDS = 60
_rate_limit_hits: dict[str, deque[float]] = {}
_rate_limit_lock = Lock()


def _rpc_error(
    request_id: Any,
    status_code: int,
    message: str,
    *,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    safe_id = request_id if type(request_id) in (str, int) else None
    if type(request_id) is float and math.isfinite(request_id):
        safe_id = request_id
    return JSONResponse(
        status_code=status_code,
        headers=headers,
        content={
            "jsonrpc": "2.0",
            "id": safe_id,
            "error": {"code": -32600, "message": message},
        },
    )


def _client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        forwarded_ips = [
            ip.strip() for ip in forwarded_for.split(",") if ip.strip()
        ]
        if forwarded_ips:
            return forwarded_ips[-1]
    return request.client.host if request.client else "local"


def _rate_limited(client_ip: str, now: float | None = None) -> bool:
    current_time = time.monotonic() if now is None else now
    with _rate_limit_lock:
        recent = _rate_limit_hits.setdefault(client_ip, deque())
        while recent and current_time - recent[0] >= RATE_WINDOW_SECONDS:
            recent.popleft()
        if len(recent) >= RATE_LIMIT:
            return True

        recent.append(current_time)
        if len(_rate_limit_hits) > 10_000:
            expired_ips = [
                ip
                for ip, timestamps in _rate_limit_hits.items()
                if not timestamps
                or current_time - timestamps[-1] >= RATE_WINDOW_SECONDS
            ]
            for ip in expired_ips:
                _rate_limit_hits.pop(ip, None)
        return False


async def _read_limited_body(request: Request) -> bytes | None:
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_REQUEST_BYTES:
            return None
        body.extend(chunk)
    return bytes(body)


@router.post("/trp")
async def proxy_trp(request: Request) -> Response:
    if not settings.trp_url.strip():
        return _rpc_error(None, 500, "TRP_URL is not configured on the server")
    if _rate_limited(_client_ip(request)):
        return _rpc_error(
            None,
            429,
            "too many requests, try again in a minute",
            headers={"Retry-After": str(RATE_WINDOW_SECONDS)},
        )

    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > MAX_REQUEST_BYTES:
                return _rpc_error(None, 413, "request too large")
        except ValueError:
            return _rpc_error(None, 400, "invalid Content-Length")

    body = await _read_limited_body(request)
    if body is None:
        return _rpc_error(None, 413, "request too large")

    try:
        payload = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return _rpc_error(None, 400, "invalid JSON")
    if not isinstance(payload, dict):
        return _rpc_error(None, 400, "expected one JSON-RPC request object")

    request_id = payload.get("id")
    method = payload.get("method")
    if not isinstance(method, str) or method not in ALLOWED_METHODS:
        return _rpc_error(request_id, 403, "method not allowed")

    headers = {"Content-Type": "application/json"}
    api_key = settings.dmtr_api_key.strip()
    if api_key:
        headers["dmtr-api-key"] = api_key
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            upstream = await client.post(
                settings.trp_url.strip(),
                content=body,
                headers=headers,
            )
    except httpx.RequestError:
        return _rpc_error(request_id, 502, "TRP endpoint unreachable")

    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "application/json"),
    )
