"""Build the local FAISS index from markdown files in knowledge/."""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path

from app.settings import Settings, get_settings


@dataclass
class Chunk:
    id: int
    source: str
    heading: str
    text: str


def _words(text: str) -> list[str]:
    return re.findall(r"\S+", text)


def _split_text(text: str, size: int = 140, overlap: int = 28) -> list[str]:
    words = _words(text)
    if not words:
        return []
    chunks: list[str] = []
    start = 0
    while start < len(words):
        end = min(start + size, len(words))
        chunks.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start = end - overlap
    return chunks


def make_chunks(knowledge_dir: Path) -> list[Chunk]:
    chunks: list[Chunk] = []
    for document in sorted(knowledge_dir.glob("*.md")):
        current_heading = document.stem.replace("_", " ")
        section_lines: list[str] = []

        def flush() -> None:
            nonlocal section_lines
            body = "\n".join(section_lines).strip()
            for text in _split_text(body):
                chunks.append(Chunk(len(chunks), document.name, current_heading, text))
            section_lines = []

        for line in document.read_text(encoding="utf-8").splitlines():
            if line.startswith("#"):
                flush()
                current_heading = line.lstrip("#").strip() or current_heading
            else:
                section_lines.append(line)
        flush()
    return chunks


def build_index(settings: Settings) -> int:
    # Imports live here so utility functions remain usable before ML packages are installed.
    import faiss
    import numpy as np
    from sentence_transformers import SentenceTransformer

    chunks = make_chunks(settings.knowledge_dir)
    if not chunks:
        raise RuntimeError(f"No Markdown files found in {settings.knowledge_dir}")

    model = SentenceTransformer(settings.embedding_model)
    vectors = model.encode(
        [f"passage: {chunk.text}" for chunk in chunks],
        normalize_embeddings=True,
        show_progress_bar=True,
    )
    vectors = np.asarray(vectors, dtype="float32")
    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)

    settings.index_path.parent.mkdir(parents=True, exist_ok=True)
    faiss.write_index(index, str(settings.index_path))
    settings.chunks_path.write_text(
        json.dumps([asdict(chunk) for chunk in chunks], ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return len(chunks)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Create the local ArtMarket RAG index")
    parser.add_argument("--check", action="store_true", help="Only validate and count knowledge chunks")
    args = parser.parse_args()
    settings = get_settings()
    if args.check:
        print(f"Knowledge is valid: {len(make_chunks(settings.knowledge_dir))} chunks")
    else:
        print(f"Built {build_index(settings)} chunks at {settings.index_path}")
