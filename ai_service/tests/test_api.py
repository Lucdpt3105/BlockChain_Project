import importlib
import unittest
from dataclasses import replace
from unittest.mock import AsyncMock, Mock, patch

from app.ingest import Chunk
from app.rag import RetrievedChunk

from fastapi.testclient import TestClient


main = importlib.import_module("app.main")
client = TestClient(main.app)


class ChatApiTests(unittest.TestCase):
    def test_chat_calls_model_with_or_without_project_context(self):
        for results in ([], [RetrievedChunk(Chunk(0, "fees.md", "Phí sàn", "Phí mặc định 2.5%."), 0.9)]):
            with self.subTest(has_context=bool(results)):
                model_response = Mock()
                model_response.json.return_value = {"choices": [{"message": {"content": "Câu trả lời mẫu."}}]}
                model_client = AsyncMock()
                model_client.post.return_value = model_response
                model_client.__aenter__.return_value = model_client
                with patch.object(main, "settings", replace(main.settings, shared_secret="test-secret")), patch.object(main.retriever, "ready", return_value=True), patch.object(main.retriever, "search", return_value=results), patch.object(main.httpx, "AsyncClient", return_value=model_client):
                    response = client.post("/chat", headers={"X-AI-Bot-Secret": "test-secret"}, json={"message": "Vì sao bầu trời có màu xanh?"})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), {"answer": "Câu trả lời mẫu.", "citations": []})
                model_client.post.assert_awaited_once()
                prompt = model_client.post.call_args.kwargs["json"]["messages"][1]["content"]
                self.assertIn("Vì sao bầu trời có màu xanh?", prompt)
                self.assertIn("Phí mặc định 2.5%." if results else "Không có tài liệu phù hợp.", prompt)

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
