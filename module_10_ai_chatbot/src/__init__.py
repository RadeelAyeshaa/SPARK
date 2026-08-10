# module_10_ai_chatbot/src/__init__.py

from .chatbot import Chatbot
from .retriever import KnowledgeBaseRetriever
from .generator import ResponseGenerator

# Try to import embed_index functions if they exist
try:
    from .embed_index import main as embed_main
except ImportError:
    embed_main = None

__all__ = [
    "Chatbot",
    "KnowledgeBaseRetriever", 
    "ResponseGenerator",
    "embed_main"
]