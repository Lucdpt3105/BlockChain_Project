import importlib
import unittest
from dataclasses import replace
from unittest.mock import patch

from fastapi.testclient import TestClient


main = importlib.import_module("app.main")
client = TestClient(main.app)


class ChatApiTests(unittest.TestCase):
    def test_rejects_missing_secret(self):
        with patch.object(main, "settings", replace(main.settings, shared_secret="test-secret")):
            response = client.post("/chat", json={"message": "NFT là gì?"})
        self.assertEqual(response.status_code, 401)

    def test_rejects_missing_index(self):
        with patch.object(main, "settings", replace(main.settings, shared_secret="test-secret")), patch.object(main.retriever, "ready", return_value=False):
            response = client.post("/chat", headers={"X-AI-Bot-Secret": "test-secret"}, json={"message": "NFT là gì?"})
        self.assertEqual(response.status_code, 503)

    def test_sensitive_message_does_not_reach_retrieval(self):
        with patch.object(main, "settings", replace(main.settings, shared_secret="test-secret")), patch.object(main.retriever, "search") as search:
            response = client.post("/chat", headers={"X-AI-Bot-Secret": "test-secret"}, json={"message": "Tôi gửi mật khẩu vào đây được không?"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["citations"], [])
        search.assert_not_called()


if __name__ == "__main__":
    unittest.main()
