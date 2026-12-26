"""
Builds the FAISS vector index from the knowledge base JSON.

Run this whenever knowledge_base.json changes (from module_10_ai_chatbot/):
    python src/embed_index.py

If you forget, the retriever notices the index is out of date and rebuilds it
in memory at startup, so answers never come from an old knowledge base.
"""

import hashlib
import json
import os
import re

import faiss
from sentence_transformers import SentenceTransformer

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
KB_PATH = os.path.join(DATA_DIR, "knowledge_base.json")
INDEX_PATH = os.path.join(DATA_DIR, "kb_index.faiss")
METADATA_PATH = os.path.join(DATA_DIR, "kb_metadata.json")

MODEL_NAME = "all-MiniLM-L6-v2"

# Increase this if entry_texts() changes, so old index files are rebuilt.
INDEX_VERSION = 2


def load_knowledge_base(path=KB_PATH):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def kb_fingerprint(kb_entries):
    """Short code that changes whenever the knowledge base content changes."""
    content = json.dumps(kb_entries, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(f"v{INDEX_VERSION}:{content}".encode("utf-8")).hexdigest()


def entry_texts(entry):
    """
    The pieces of one entry that a parent's question can match.

    Matching only the stored question misses parents who describe what they see:
    "my child lines up toys" looks nothing like "What are examples of repetitive
    behaviors linked to ASD?", but it does match a sentence in the answer.
    """
    question, answer = entry["question"], entry["answer"]
    sentences = [s for s in re.split(r"(?<=[.!?])\s+", answer) if len(s.split()) >= 4]
    return [question, f"{question} {answer}", *sentences]


def build_index(kb_entries, model):
    """Returns (index, rows), where rows[i] is the entry that vector i came from."""
    texts, rows = [], []
    for position, entry in enumerate(kb_entries):
        for text in entry_texts(entry):
            texts.append(text)
            rows.append(position)

    embeddings = model.encode(texts, convert_to_numpy=True, show_progress_bar=False)

    # On normalized vectors, inner product = cosine similarity.
    faiss.normalize_L2(embeddings)
    index = faiss.IndexFlatIP(embeddings.shape[1])
    index.add(embeddings)
    return index, rows


def save_index(index, rows, kb_entries, index_path=INDEX_PATH, metadata_path=METADATA_PATH):
    faiss.write_index(index, index_path)
    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump({"fingerprint": kb_fingerprint(kb_entries), "rows": rows}, f)


def main():
    kb_entries = load_knowledge_base()
    index, rows = build_index(kb_entries, SentenceTransformer(MODEL_NAME))
    save_index(index, rows, kb_entries)
    print(f"Index built: {len(kb_entries)} entries, {index.ntotal} vectors.")


if __name__ == "__main__":
    main()
