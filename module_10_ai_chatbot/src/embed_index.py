"""
Builds a FAISS vector index from the knowledge base JSON.
Run this script whenever the knowledge base changes:
    python src/embed_index.py
"""

import json
import os
import numpy as np
import faiss
from sentence_transformers import SentenceTransformer

# Paths
DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
KB_PATH = os.path.join(DATA_DIR, "knowledge_base.json")
INDEX_PATH = os.path.join(DATA_DIR, "kb_index.faiss")
METADATA_PATH = os.path.join(DATA_DIR, "kb_metadata.json")

MODEL_NAME = "all-MiniLM-L6-v2"


def load_knowledge_base(path=KB_PATH):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def build_index(kb_entries, model_name=MODEL_NAME):
    model = SentenceTransformer(model_name)

    # We embed the "question" field — this is what gets matched against user queries
    questions = [entry["question"] for entry in kb_entries]
    embeddings = model.encode(questions, convert_to_numpy=True, show_progress_bar=True)

    # Normalize embeddings for cosine similarity via inner product
    faiss.normalize_L2(embeddings)

    dimension = embeddings.shape[1]
    index = faiss.IndexFlatIP(dimension)  # Inner product = cosine similarity on normalized vectors
    index.add(embeddings)

    return index, kb_entries


def save_index(index, kb_entries, index_path=INDEX_PATH, metadata_path=METADATA_PATH):
    faiss.write_index(index, index_path)
    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump(kb_entries, f, ensure_ascii=False, indent=2)
    print(f"Saved FAISS index to {index_path}")
    print(f"Saved metadata to {metadata_path}")


if __name__ == "__main__":
    kb_entries = load_knowledge_base()
    print(f"Loaded {len(kb_entries)} knowledge base entries.")

    index, kb_entries = build_index(kb_entries)
    save_index(index, kb_entries)

    print("Done. Index built successfully.")