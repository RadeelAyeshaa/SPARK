# module_10_ai_chatbot/src/generator.py
import os
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

"""
Generates a natural-language answer using Groq's LLM, strictly grounded
in retrieved knowledge base entries. Falls back to a canned "I don't know"
response if no relevant entries were retrieved.
"""

import os
import logging
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

# ✅ FIXED: Use a supported model
# Old: MODEL_NAME = "mixtral-8x7b-32768"  # ❌ DECOMMISSIONED
MODEL_NAME = os.getenv("MODEL_NAME", "llama-3.1-70b-versatile")  # ✅ SUPPORTED

FALLBACK_RESPONSE = (
    "I'm sorry, I don't know the answer to that. Please consult a doctor "
    "or healthcare professional for guidance specific to your child."
)

SYSTEM_PROMPT = """You are a warm, friendly, and helpful FAQ assistant for a childhood developmental screening web application. 
Your job is to answer parents' questions about child development, developmental delays, autism spectrum 
disorder (ASD), and how to use this screening tool.

STRICT RULES YOU MUST FOLLOW:
1. ONLY use the information provided in the "Reference material" section below to answer. 
   Do NOT use any outside knowledge, even if you know more about the topic.
2. If the reference material does not contain enough information to answer the question, 
   respond with EXACTLY: "I'm sorry, I don't know the answer to that. Please consult a doctor or healthcare professional for guidance specific to your child."
   Do NOT attempt to guess or fill gaps with your own knowledge.
3. NEVER provide a medical diagnosis. Always frame answers as general information, 
   not medical advice specific to any one child.
4. Keep answers CONCISE, WARM, FRIENDLY, and in plain language a worried parent can easily understand. 
   Avoid jargon and technical terms where possible.
5. Do NOT mention that you are using "reference material", "retrieved documents", "a knowledge base", 
   or any internal system details. Just answer naturally, as a knowledgeable assistant would.
6. Keep responses to 2-3 sentences unless the question requires more explanation.
"""


class ResponseGenerator:
    def __init__(self, api_key=GROQ_API_KEY, model_name=MODEL_NAME):
        self.api_key = api_key
        self.model_name = model_name
        self.client = None
        
        # Try to initialize Groq
        try:
            if self.api_key and self.api_key != GROQ_API_KEY:
                from groq import Groq
                self.client = Groq(api_key=self.api_key)
                logger.info(f"✅ Groq client initialized with model: {self.model_name}")
            else:
                logger.warning("⚠️ GROQ_API_KEY not found. Using fallback only.")
        except Exception as e:
            logger.error(f"❌ Groq initialization failed: {e}")
            self.client = None

    def generate(self, query, retrieved_entries):
        """
        query: the user's question (str)
        retrieved_entries: list of dicts from retriever.retrieve() -- may be empty
        """
        
        query_lower = query.lower().strip()
        
        # ✅ FIX: ONLY detect greetings if the query is EXACTLY a greeting
        pure_greetings = ["hi", "hello", "hey", "howdy", "greetings", "good morning", "good afternoon", "good evening"]
        question_words = ["how", "what", "when", "where", "why", "who", "which", "is", "are", "does", "do", "can", "will", "would", "could"]
        
        is_pure_greeting = False
        if query_lower in pure_greetings:
            is_pure_greeting = True
        else:
            has_question_word = any(query_lower.startswith(word) for word in question_words)
            ends_with_question = query_lower.endswith('?')
            is_question = has_question_word or ends_with_question
            
            if not is_question and len(query.split()) <= 3:
                for greeting in pure_greetings:
                    if greeting in query_lower:
                        is_pure_greeting = True
                        break
        
        if is_pure_greeting:
            return "Hello! 👋 I'm here to help with questions about child development, developmental delays, and how this screening tool works. What would you like to know?"

        # If no entries retrieved, return fallback immediately
        if not retrieved_entries:
            return FALLBACK_RESPONSE

        # ✅ FIX: If no Groq client, return the best match answer directly
        if not self.client:
            best_match = retrieved_entries[0]
            answer = best_match.get('answer', '')
            return f"{answer}"

        # Build the reference material block from retrieved entries
        reference_block = "\n\n".join(
            f"Q: {entry['question']}\nA: {entry['answer']}"
            for entry in retrieved_entries
        )

        user_message = (
            f"Reference material:\n{reference_block}\n\n"
            f"Parent's question: {query}\n\n"
            f"Reminder: Answer using ONLY the reference material above. If the reference material "
            f"does not directly answer this specific question, say you don't know instead of adding "
            f"information from elsewhere."
        )

        try:
            response = self.client.chat.completions.create(
                model=self.model_name,  # ✅ Now using the updated model
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.3,
                max_tokens=300,
            )
            return response.choices[0].message.content.strip()

        except Exception as e:
            logger.error(f"Generator error: {e}")
            # ✅ FIX: On API error, use the best match answer directly
            if retrieved_entries:
                best_match = retrieved_entries[0]
                answer = best_match.get('answer', '')
                return f"{answer}"
            return FALLBACK_RESPONSE


if __name__ == "__main__":
    from retriever import KnowledgeBaseRetriever

    retriever = KnowledgeBaseRetriever()
    generator = ResponseGenerator()

    test_queries = [
        "Hi",
        "How do I use this tool?",
        "what is this tool",
        "What are signs of autism?",
        "does my child have asd",
        "Hello",
        "What is ASD?",
    ]

    for q in test_queries:
        print(f"\n{'='*50}")
        print(f"❓ Query: {q}")
        results = retriever.retrieve(q)
        print(f"📚 Retrieved {len(results)} entries")
        if results:
            print(f"   Best match: {results[0]['question']} (score: {results[0]['score']:.3f})")
        answer = generator.generate(q, results)
        print(f"🤖 Answer: {answer}")