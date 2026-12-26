"""
Retrieves the most relevant knowledge base entries for a user's question.
"""

import json
import logging
import os

import faiss
from sentence_transformers import SentenceTransformer

try:
    from . import embed_index
except ImportError:  # running this file directly
    import embed_index

logger = logging.getLogger(__name__)

# Cosine similarity: higher = more similar. This only filters out clearly
# unrelated questions; the LLM then decides whether the entries answer it.
SIMILARITY_THRESHOLD = 0.30
TOP_K = 6


class KnowledgeBaseRetriever:
    def __init__(self, model_name=embed_index.MODEL_NAME):
        self.kb_entries = embed_index.load_knowledge_base()
        self.model = SentenceTransformer(model_name)

        saved = self._load_saved_index()
        if saved is None:
            logger.warning(
                "Saved index is missing or out of date; rebuilding it in memory. "
                "Run 'python src/embed_index.py' and commit the result."
            )
            saved = embed_index.build_index(self.kb_entries, self.model)
        self.index, self.rows = saved
        logger.info("Retriever ready with %d entries", len(self.kb_entries))

    def _load_saved_index(self):
        """Returns (index, rows), or None if they don't match the knowledge base."""
        try:
            with open(embed_index.METADATA_PATH, "r", encoding="utf-8") as f:
                metadata = json.load(f)
            if metadata["fingerprint"] != embed_index.kb_fingerprint(self.kb_entries):
                return None
            index = faiss.read_index(embed_index.INDEX_PATH)
        except (OSError, RuntimeError, ValueError, KeyError, TypeError):
            return None
        return (index, metadata["rows"]) if index.ntotal == len(metadata["rows"]) else None

    def retrieve(self, query, top_k=TOP_K, threshold=SIMILARITY_THRESHOLD):
        """
        Returns the best matching KB entries with their scores, best first,
        or an empty list if nothing clears the threshold.
        """
        query_embedding = self.model.encode(
            [query], convert_to_numpy=True, show_progress_bar=False
        )
        faiss.normalize_L2(query_embedding)
        scores, indices = self.index.search(query_embedding, self.index.ntotal)

        # Several vectors belong to one entry; results are sorted, so the first
        # time an entry appears is its best score.
        results, seen = [], set()
        for score, vector in zip(scores[0], indices[0]):
            if score < threshold or len(results) == top_k:
                break
            position = self.rows[vector]
            if position in seen:
                continue
            seen.add(position)
            results.append({**self.kb_entries[position], "score": float(score)})
        return results


if __name__ == "__main__":
    retriever = KnowledgeBaseRetriever()
    for q in ["What is this tool for?", "my child lines up toys", "What's the weather today?"]:
        print(f"\nQuery: {q}")
        for r in retriever.retrieve(q) or [{"score": 0, "question": "(no match)"}]:
            print(f"  [{r['score']:.3f}] {r['question']}")
