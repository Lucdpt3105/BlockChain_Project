import tempfile
import unittest
from pathlib import Path

from app.ingest import make_chunks
from app.rag import LocalRetriever, format_context
from app.settings import Settings


class KnowledgeTests(unittest.TestCase):
    def test_knowledge_has_sourced_chunks(self):
        chunks = make_chunks(Path(__file__).resolve().parents[1] / "knowledge")
        self.assertGreaterEqual(len(chunks), 15)
        self.assertTrue(all(chunk.source.endswith(".md") and chunk.heading and chunk.text for chunk in chunks))

    def test_missing_index_is_not_ready(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            settings = Settings("http://localhost:8080", "test", "secret", root, root / "missing.faiss", root / "missing.json", "test", 4, 5500)
            self.assertFalse(LocalRetriever(settings).ready())

    def test_context_respects_limit(self):
        from app.ingest import Chunk
        from app.rag import RetrievedChunk

        context = format_context([RetrievedChunk(Chunk(0, "source.md", "Heading", "A" * 2000), 0.9)], 1000)
        self.assertLessEqual(len(context), 1000)
        self.assertIn("source.md", context)


if __name__ == "__main__":
    unittest.main()
