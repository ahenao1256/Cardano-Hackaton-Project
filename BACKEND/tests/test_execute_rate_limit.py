import unittest
from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from BACKEND.routes import agent_routes
from BACKEND.settings import settings


class ExecuteRateLimitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        app = FastAPI()
        app.include_router(agent_routes.router, prefix="/api")
        cls.client = TestClient(app)

    def setUp(self) -> None:
        with agent_routes._execute_lock:
            agent_routes._execute_hits.clear()
        limit = patch.object(settings, "execute_max_per_hour", 2)
        limit.start()
        self.addCleanup(limit.stop)
        self.addCleanup(agent_routes._execute_hits.clear)

    def _run(self):
        brain = MagicMock()
        brain.execute.return_value = "done"
        with patch.object(agent_routes, "AgentVaultBrain", return_value=brain) as cls:
            response = self.client.post(
                "/api/agent/execute",
                json={"prompt": "Research", "use_real_llm": False},
            )
        return response, cls

    def test_blocks_the_run_over_the_hourly_cap_before_the_agent_starts(self) -> None:
        first, _ = self._run()
        second, _ = self._run()
        third, brain_cls = self._run()

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(third.status_code, 429)
        self.assertIn("Demo limit reached", third.json()["detail"])
        self.assertGreater(int(third.headers["Retry-After"]), 0)
        brain_cls.assert_not_called()

    def test_a_slot_frees_up_when_the_oldest_run_leaves_the_window(self) -> None:
        window = agent_routes.EXECUTE_WINDOW_SECONDS
        self.assertIsNone(agent_routes._reserve_execute_slot(now=0.0))
        self.assertIsNone(agent_routes._reserve_execute_slot(now=10.0))

        wait = agent_routes._reserve_execute_slot(now=100.0)
        self.assertEqual(wait, window - 100.0)

        self.assertIsNone(agent_routes._reserve_execute_slot(now=window))
        self.assertIsNotNone(agent_routes._reserve_execute_slot(now=window + 1.0))

    def test_zero_disables_the_cap(self) -> None:
        with patch.object(settings, "execute_max_per_hour", 0):
            for _ in range(10):
                self.assertIsNone(agent_routes._reserve_execute_slot(now=0.0))
        self.assertEqual(len(agent_routes._execute_hits), 0)

    def test_reset_demo_is_forbidden_in_onchain_mode(self) -> None:
        log_entry = object()
        historical_logs = [log_entry]
        with (
            patch.object(agent_routes.vault_client, "_real_mode", True),
            patch.object(
                agent_routes.vault_client,
                "reset_period_spending",
            ) as reset_period_spending,
            patch.object(agent_routes, "_execution_logs", historical_logs),
        ):
            response = self.client.post("/api/agent/reset-demo")

        self.assertEqual(response.status_code, 403)
        self.assertEqual(
            response.json()["detail"],
            "Demo reset is disabled in onchain mode",
        )
        self.assertEqual(historical_logs, [log_entry])
        reset_period_spending.assert_not_called()


if __name__ == "__main__":
    unittest.main()
