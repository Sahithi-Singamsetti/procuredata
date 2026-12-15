"""
Bonus: sentence embeddings for the product descriptions.

An embedding model reads a whole description and returns a list of 384
numbers that captures its meaning, so "laptop computers" and "notebook PCs"
land close together even though they share no words. TF-IDF cannot do
that: it only counts the exact words.

The model (BAAI/bge-small-en-v1.5, about 65 MB) runs locally on the CPU
through fastembed. It is downloaded once from Hugging Face into
models/fastembed_cache/ (git-ignored). No API key and no cost per use.
"""

import re
import time
from pathlib import Path

import numpy as np


EMBEDDING_MODEL = "BAAI/bge-small-en-v1.5"
BATCH_SIZE = 64

# Contract numbers, tags and long runs of digits add noise without meaning.
IGF_TAG = re.compile(r"\bIGF\s*::\s*\w+\s*::\s*IGF\b", re.IGNORECASE)
CONTRACT_NUMBER = re.compile(r"\b\w*\d\w*\d\w*\b")
SPACES = re.compile(r"\s+")


def prepare_embedding_text(text, max_chars=1000):
    """
    Light cleaning for the embedding model: it reads natural sentences, so
    keep the words and their order, lower-case the ALL-CAPS text, and drop
    tags and contract numbers. Long descriptions are cut at ``max_chars``.
    """

    if text is None:
        return ""

    value = str(text)

    if value.lower() == "nan":
        return ""

    value = IGF_TAG.sub(" ", value)
    value = CONTRACT_NUMBER.sub(" ", value)
    value = SPACES.sub(" ", value).strip().lower()

    return value[:max_chars]


def load_embedder(cache_dir):
    """The fastembed model (downloads it on first use)."""

    from fastembed import TextEmbedding  # imported here: optional dependency

    Path(cache_dir).mkdir(parents=True, exist_ok=True)
    return TextEmbedding(model_name=EMBEDDING_MODEL, cache_dir=str(cache_dir))


def embed_texts(embedder, texts):
    """
    Embed texts. Returns (matrix of shape [n, 384], seconds taken).
    The vectors are already unit length, so they can go straight into a
    linear model.
    """

    started = time.perf_counter()
    vectors = np.array(list(embedder.embed(list(texts), batch_size=BATCH_SIZE)), dtype=np.float32)
    return vectors, time.perf_counter() - started


def folder_size_mb(folder):
    """Disk size of a folder in MB (used to report the model's size)."""

    folder = Path(folder)

    if not folder.exists():
        return 0.0

    total = sum(path.stat().st_size for path in folder.rglob("*") if path.is_file())
    return total / (1024 * 1024)
