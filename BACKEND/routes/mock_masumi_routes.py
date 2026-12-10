import re

from fastapi import APIRouter, Header
from fastapi.responses import JSONResponse

from BACKEND.models.cardano_wallet import agent_wallet_info


router = APIRouter(prefix="/mock-masumi", tags=["mock-masumi"])


@router.get("/market-data")
def get_market_data(
    x_payment_tx_hash: str | None = Header(default=None, alias="X-Payment-TxHash"),
) -> JSONResponse:
    if not x_payment_tx_hash or not re.fullmatch(r"[0-9a-fA-F]{64}", x_payment_tx_hash):
        return JSONResponse(
            status_code=402,
            content={
                "error": "Payment Required",
                "payment": {
                    "amount_usdm": 5.0,
                    "destination_address": agent_wallet_info.address,
                    "currency": "USDM",
                },
            },
        )

    return JSONResponse(
        status_code=200,
        content={
            "service": "mock-masumi-market-data",
            "payment_tx_hash": x_payment_tx_hash,
            "data": {
                "asset": "ADA",
                "price_usdm": 0.75,
                "change_24h_percent": 2.4,
            },
        },
    )
