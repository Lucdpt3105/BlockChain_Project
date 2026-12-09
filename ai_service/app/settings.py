from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[1]


def _load_local_env() -> None:
    """Load the simple project-local .env without adding a runtime dependency."""
    env_file = ROOT_DIR / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if key:
            os.environ.setdefault(key, value.strip().strip('"').strip("'"))


def _path_from_env(name: str, default: str) -> Path:
    value = Path(os.getenv(name, default))
    return value if value.is_absolute() else ROOT_DIR / value


@dataclass(frozen=True)
class Settings:
    llama_server_url: str
    llama_model_name: str
    shared_secret: str
    knowledge_dir: Path
    index_path: Path
    chunks_path: Path
    embedding_model: str
    top_k: int
    max_context_chars: int


def get_settings() -> Settings:
    _load_local_env()
    return Settings(
        llama_server_url=os.getenv("LLAMA_SERVER_URL", "http://127.0.0.1:8080").rstrip("/"),
        llama_model_name=os.getenv("LLAMA_MODEL_NAME", "Qwen2.5-1.5B-Instruct-Q4_K_M.gguf"),
        shared_secret=os.getenv("AI_BOT_SHARED_SECRET", ""),
        knowledge_dir=_path_from_env("KNOWLEDGE_DIR", "knowledge"),
        index_path=_path_from_env("INDEX_PATH", "data/knowledge.faiss"),
        chunks_path=_path_from_env("CHUNKS_PATH", "data/chunks.json"),
        embedding_model=os.getenv("EMBEDDING_MODEL", "intfloat/multilingual-e5-small"),
        top_k=max(1, min(int(os.getenv("TOP_K", "4")), 8)),
        max_context_chars=max(1000, min(int(os.getenv("MAX_CONTEXT_CHARS", "5500")), 12000)),
    )
