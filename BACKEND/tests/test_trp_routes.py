import unittest
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.requests import Request

from BACKEND.routes import trp_routes
from BACKEND.settings import settings


class TrpProxyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        app = FastAPI()
        app.include_router(trp_routes.router, prefix="/api")
        cls.client = TestClient(app)

    def setUp(self) -> None:
        with trp_routes._rate_limit_lock:
            trp_routes._rate_limit_hits.clear()

    def test_client_ip_uses_last_nonempty_forwarded_address(self) -> None:
        request = Request(
            {
                "type": "http",
                "method": "GET",
                "path": "/",
                "query_string": b"",
                "headers": [
                    (
                        b"x-forwarded-for",
                        b"203.0.113.8, 198.51.100.27, ",
                    )
                ],
                "client": ("127.0.0.1", 12345),
            }
        )

        self.assertEqual(trp_routes._client_ip(request), "198.51.100.27")

    def test_rejects_non_allowlisted_method_before_upstream(self) -> None:
        with patch("BACKEND.routes.trp_routes.httpx.AsyncClient") as upstream:
            response = self.client.post(
                "/api/trp",
                json={"jsonrpc": "2.0", "id": 8, "method": "admin.wallet"},
            )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["id"], 8)
        upstream.assert_not_called()

    def test_rejects_payload_over_64_kib_before_upstream(self) -> None:
        body = b'{"method":"trp.resolve","data":"' + (
            b"x" * trp_routes.MAX_REQUEST_BYTES
        ) + b'"}'
        with patch("BACKEND.routes.trp_routes.httpx.AsyncClient") as upstream:
            response = self.client.post(
                "/api/trp",
                content=body,
                headers={"content-type": "application/json"},
            )

        self.assertEqual(response.status_code, 413)
        upstream.assert_not_called()

    def test_limits_each_ip_to_sixty_requests_per_minute(self) -> None:
        responses = [
            self.client.post(
                "/api/trp",
                json={"method": "not.allowed"},
                headers={"x-forwarded-for": "203.0.113.5"},
            )
            for _ in range(trp_routes.RATE_LIMIT + 1)
        ]

        self.assertTrue(
            all(response.status_code == 403 for response in responses[:-1])
        )
        self.assertEqual(responses[-1].status_code, 429)
        self.assertEqual(
            responses[-1].headers["retry-after"],
            str(trp_routes.RATE_WINDOW_SECONDS),
        )

    def test_forwards_allowed_method_with_server_side_api_key(self) -> None:
        request_body = b'{"jsonrpc":"2.0","id":1,"method":"trp.resolve","params":{}}'
        upstream_response = httpx.Response(
            200,
            content=b'{"jsonrpc":"2.0","id":1,"result":{}}',
            headers={"content-type": "application/json"},
        )
        upstream_client = AsyncMock()
        upstream_client.post.return_value = upstream_response
        upstream_context = MagicMock()
        upstream_context.__aenter__ = AsyncMock(return_value=upstream_client)
        upstream_context.__aexit__ = AsyncMock(return_value=None)

        with (
            patch.object(settings, "trp_url", "https://trp.example"),
            patch.object(settings, "dmtr_api_key", "server-secret"),
            patch(
                "BACKEND.routes.trp_routes.httpx.AsyncClient",
                return_value=upstream_context,
            ),
        ):
            response = self.client.post(
                "/api/trp",
                content=request_body,
                headers={"content-type": "application/json"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, upstream_response.content)
        call = upstream_client.post.await_args
        self.assertEqual(call.args[0], "https://trp.example")
        self.assertEqual(call.kwargs["content"], request_body)
        self.assertEqual(call.kwargs["headers"]["dmtr-api-key"], "server-secret")
        self.assertNotIn("server-secret", response.text)


if __name__ == "__main__":
    unittest.main()
