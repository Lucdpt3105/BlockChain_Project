from __future__ import annotations

import json
from dataclasses import dataclass

from app.ingest import Chunk
from app.settings import Settings


@dataclass
class RetrievedChunk:
    chunk: Chunk
    score: float


class LocalRetriever:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._model = None
        self._index = None
        self._chunks: list[Chunk] | None = None

    def ready(self) -> bool:
        return self.settings.index_path.exists() and self.settings.chunks_path.exists()

    def _load(self) -> None:
        if self._index is not None:
            return
        if not self.ready():
            raise RuntimeError("RAG index is missing. Run `python -m app.ingest` first.")
        import faiss
        from sentence_transformers import SentenceTransformer

        raw_chunks = json.loads(self.settings.chunks_path.read_text(encoding="utf-8"))
        self._chunks = [Chunk(**item) for item in raw_chunks]
        self._index = faiss.read_index(str(self.settings.index_path))
        self._model = SentenceTransformer(self.settings.embedding_model)

    def search(self, question: str) -> list[RetrievedChunk]:
        self._load()
        assert self._model is not None and self._index is not None and self._chunks is not None
        vector = self._model.encode([f"query: {question}"], normalize_embeddings=True)
        scores, ids = self._index.search(vector, min(self.settings.top_k, len(self._chunks)))
        return [
            RetrievedChunk(self._chunks[int(index)], float(score))
            for score, index in zip(scores[0], ids[0])
            if index >= 0
        ]


def format_context(results: list[RetrievedChunk], max_chars: int) -> str:
    parts: list[str] = []
    used = 0
    for result in results:
        text = f"[Nguồn: {result.chunk.source} | {result.chunk.heading}]\n{result.chunk.text}"
        remaining = max_chars - used
        if remaining <= 0:
            break
        parts.append(text[:remaining])
        used += len(parts[-1])
    return "\n\n---\n\n".join(parts)
