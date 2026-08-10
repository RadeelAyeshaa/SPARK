# module_10_ai_chatbot/src/retriever.py

"""
Retrieves the most relevant knowledge base entries for a user's question.
"""

import os
import json
import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

# Get the absolute path to the data directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
INDEX_PATH = os.path.join(DATA_DIR, "kb_index.faiss")
METADATA_PATH = os.path.join(DATA_DIR, "kb_metadata.json")

MODEL_NAME = "all-MiniLM-L6-v2"

# Similarity threshold: since we're using normalized embeddings + inner product,
# scores range roughly from -1 to 1 (cosine similarity). Higher = more similar.
SIMILARITY_THRESHOLD = 0.45
TOP_K = 3


class KnowledgeBaseRetriever:
    def __init__(self, index_path=INDEX_PATH, metadata_path=METADATA_PATH, model_name=MODEL_NAME):
        if not os.path.exists(index_path) or not os.path.exists(metadata_path):
            raise FileNotFoundError(
                f"Index or metadata not found.\n"
                f"Index path: {index_path}\n"
                f"Metadata path: {metadata_path}\n"
                "Run 'python src/embed_index.py' first."
            )

        self.index = faiss.read_index(index_path)
        with open(metadata_path, "r", encoding="utf-8") as f:
            self.kb_entries = json.load(f)

        self.model = SentenceTransformer(model_name)
        print(f"✅ Retriever loaded with {len(self.kb_entries)} entries")

    def retrieve(self, query, top_k=TOP_K, threshold=SIMILARITY_THRESHOLD):
        """
        Returns a list of matching KB entries (with similarity scores),
        or an empty list if nothing clears the threshold.
        """
        query_embedding = self.model.encode([query], convert_to_numpy=True)
        faiss.normalize_L2(query_embedding)

        scores, indices = self.index.search(query_embedding, top_k)

        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx == -1:
                continue
            if score >= threshold:
                entry = self.kb_entries[idx]
                results.append({
                    "score": float(score),
                    "question": entry["question"],
                    "answer": entry["answer"],
                    "source": entry.get("source"),
                    "source_url": entry.get("source_url"),
                    "id": entry.get("id"),
                })

        return results


if __name__ == "__main__":
    # Quick manual test
    retriever = KnowledgeBaseRetriever()

    test_queries = [
        "What is this tool for?",
        "How old should my child be to use this?",
        "What's the weather today?",
        "What are signs of autism?",
    ]

    for q in test_queries:
        print(f"\nQuery: {q}")
        results = retriever.retrieve(q)
        if not results:
            print("  -> No good match found (would trigger 'I don't know').")
        else:
            for r in results:
                print(f"  -> [{r['score']:.3f}] {r['question']}")