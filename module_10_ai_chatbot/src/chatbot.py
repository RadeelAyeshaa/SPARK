# module_10_ai_chatbot/src/chatbot.py

import os
import sys
import logging
from typing import Optional, Dict, Any

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from src.retriever import KnowledgeBaseRetriever
    from src.generator import ResponseGenerator
except ImportError:
    try:
        from .retriever import KnowledgeBaseRetriever
        from .generator import ResponseGenerator
    except ImportError:
        from retriever import KnowledgeBaseRetriever
        from generator import ResponseGenerator

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class Chatbot:
    def __init__(self):
        self.retriever = None
        self.generator = None
        self._init_errors = []
        
        # Initialize retriever
        try:
            self.retriever = KnowledgeBaseRetriever()
            logger.info("✅ KnowledgeBaseRetriever initialized")
        except Exception as e:
            error_msg = f"Retriever initialization failed: {e}"
            self._init_errors.append(error_msg)
            logger.error(f"❌ {error_msg}")
            self.retriever = None
        
        # Initialize generator
        try:
            self.generator = ResponseGenerator()
            logger.info("✅ ResponseGenerator initialized")
        except Exception as e:
            error_msg = f"Generator initialization failed: {e}"
            self._init_errors.append(error_msg)
            logger.error(f"❌ {error_msg}")
            self.generator = None
        
        if self.retriever and self.generator:
            logger.info("✅ Chatbot fully initialized with RAG pipeline")
        else:
            logger.warning("⚠️ Chatbot initialized with limited functionality")
    
    def get_response(self, user_message: str) -> str:
        """Get response using RAG pipeline (retriever + generator)"""
        
        if not user_message or len(user_message.strip()) < 2:
            return "Please ask a valid question. I'm here to help with child development and screening tools!"
        
        # Check if retriever and generator are available
        if not self.retriever or not self.generator:
            return self._get_fallback_response(user_message)
        
        try:
            # Step 1: Retrieve relevant knowledge base entries
            retrieved_entries = self.retriever.retrieve(user_message)
            
            # 🔍 Debug output (shows in terminal)
            print(f"🔍 Query: '{user_message}'")
            print(f"📚 Retrieved {len(retrieved_entries)} entries")
            if retrieved_entries:
                print(f"   Best match: {retrieved_entries[0].get('question', '')} (score: {retrieved_entries[0].get('score', 0):.3f})")
            
            # Step 2: Generate response using retrieved entries
            response = self.generator.generate(user_message, retrieved_entries)
            
            # 🔍 Show what was returned
            print(f"💬 Response: {response[:100]}...")
            
            return response
            
        except Exception as e:
            logger.error(f"Error getting response: {e}")
            return "I'm having trouble right now. Please try again later."
    
    def get_response_with_metadata(self, user_message: str) -> Dict[str, Any]:
        """Get response with metadata for debugging"""
        import time
        start_time = time.time()
        
        try:
            if not self.retriever or not self.generator:
                return {
                    "response": self._get_fallback_response(user_message),
                    "source": "fallback",
                    "confidence": 0.0,
                    "processing_time": time.time() - start_time,
                    "success": False,
                    "error": "Retriever or generator not initialized"
                }
            
            retrieved_entries = self.retriever.retrieve(user_message)
            response = self.generator.generate(user_message, retrieved_entries)
            
            is_fallback = "I'm sorry, I don't know" in response or "I don't know" in response
            
            return {
                "response": response,
                "source": "fallback" if is_fallback else "rag_generated",
                "confidence": retrieved_entries[0].get('score', 0.0) if retrieved_entries else 0.0,
                "processing_time": time.time() - start_time,
                "success": True,
                "retrieved_count": len(retrieved_entries),
                "is_fallback": is_fallback,
                "init_errors": self._init_errors
            }
            
        except Exception as e:
            return {
                "response": "I'm sorry, I encountered an error. Please try again.",
                "source": "error",
                "confidence": 0.0,
                "processing_time": time.time() - start_time,
                "success": False,
                "error": str(e)
            }
    
    def _get_fallback_response(self, user_message: str) -> str:
        """Fallback response when retriever/generator are not available"""
        fallback_messages = [
            "I'm sorry, I don't know the answer to that. Please consult a doctor or healthcare professional for guidance specific to your child.",
            "I don't have information about that. Please ask me about child development, ASD signs, or how to use this screening tool.",
            "That's outside my knowledge base. I'd recommend speaking with your child's doctor about this.",
        ]
        
        # Check if it's a greeting
        greetings = ["hi", "hello", "hey", "howdy", "greetings"]
        if any(greeting in user_message.lower() for greeting in greetings):
            return "Hello! 👋 I'm here to help with questions about child development, developmental delays, and how this screening tool works. What would you like to know?"
        
        import random
        return random.choice(fallback_messages)


if __name__ == "__main__":
    bot = Chatbot()
    print("\n" + "="*50)
    print("Testing Chatbot...")
    print("="*50)
    
    test_questions = [
        "Hi",
        "How do I use this tool?",
        "what is this tool",
        "What are signs of autism?",
        "does my child have asd",
    ]
    
    for q in test_questions:
        print(f"\n❓ User: {q}")
        response = bot.get_response(q)
        print(f"🤖 Bot: {response}")
        print("-"*30)