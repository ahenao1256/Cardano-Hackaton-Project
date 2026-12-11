from typing import Any

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from BACKEND.settings import settings


router = APIRouter(tags=["trp"])


@router.post("/trp")
async def proxy_trp(payload: dict[str, Any]) -> Response:
    headers = {
        "Content-Type": "application/json",
        "dmtr-api-key": settings.dmtr_api_key,
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            upstream = await client.post(
                settings.trp_url,
                json=payload,
                headers=headers,
            )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to the Tx3 provider",
        ) from exc

    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "application/json"),
    )
