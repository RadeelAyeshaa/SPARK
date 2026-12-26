"""
SPARK FAQ chatbot: retrieve matching knowledge base entries, then generate an
answer from them (RAG).

Chat with it in the terminal, from module_10_ai_chatbot/:
    python src/chatbot.py
"""

import logging
import re

try:
    from . import language
    from .generator import ResponseGenerator
    from .retriever import KnowledgeBaseRetriever
except ImportError:  # running this file directly
    import language
    from generator import ResponseGenerator
    from retriever import KnowledgeBaseRetriever

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

GREETING_RESPONSE = (
    "Hello! 👋 I'm here to help with questions about autism, child development, and how "
    "SPARK works. What would you like to know?"
)
THANKS_RESPONSE = "You're welcome! Feel free to ask if anything else comes up."
EMPTY_RESPONSE = "Please type a question. I'm here to help with child development and using SPARK!"
UNAVAILABLE_RESPONSE = "I'm having trouble right now. Please try again in a moment."
DIAGNOSIS_RESPONSE = (
    "I can't tell whether your child has autism or a developmental delay. Only a qualified "
    "professional can, after a proper evaluation. SPARK's screening can point out early signs "
    "to discuss with your child's doctor. How old is your child, and what have you noticed? "
    "I can explain what is typical at that age and what to do next."
)

# How much of the conversation the AI sees
MAX_HISTORY = 6
MAX_HISTORY_CHARS = 800

# How many knowledge base entries the AI reads for one answer
MAX_ENTRIES = 7

# Below this score the first search probably missed (typos, Urdu), so try rewording it.
WEAK_MATCH = 0.45

# In a conversation, a message needs its context unless it matches this well on its own
# and has no word pointing back to something said earlier.
CLEAR_MATCH = 0.6
CONTEXT_WORDS = set("he she it they him her them his hers its their that those".split())

# Messages made up ONLY of these words are small talk, not questions.
GREETING_WORDS = set(
    "hi hello hey hii heyy salam salaam assalam assalamualaikum aoa o alaikum "
    "good morning afternoon evening there spark".split()
)
THANKS_WORDS = set("thanks thank you thankyou thx so much a lot ok okay great very shukriya".split())
THANKS_CORE = {"thanks", "thank", "thankyou", "thx", "shukriya"}
GREETING_CORE = GREETING_WORDS - {"there", "spark", "o", "good"}

# "Does my child have autism?", "is my son autistic", "do you think she has ASD"
DIAGNOSIS_QUESTION = re.compile(
    r"\b(?:does|do|is|has|have|could|can|might|if|think|whether)\s+(?:that\s+)?"
    r"(?:(?:my|our)\s+(?:\w+\s+){0,3}?(?:child|kid|son|daughter|baby|toddler|boy|girl)|he|she)\s+"
    r"(?:(?:have|has|be|is|got|really|actually|might|a|an|developmentally|speech)\s+)*"
    r"(?:autism|autistic|asd|delay|delayed|adhd)\b",
    re.IGNORECASE,
)


def small_talk(message):
    """Returns a reply for greetings and thanks, or None for anything else."""
    words = set(re.findall(r"[a-z]+", message.lower()))
    if words and words <= GREETING_WORDS and words & GREETING_CORE:
        return GREETING_RESPONSE
    if words and words <= THANKS_WORDS and words & THANKS_CORE:
        return THANKS_RESPONSE
    return None


class Chatbot:
    def __init__(self):
        # If either of these fails, the server should stop with a clear error
        # instead of quietly giving wrong answers.
        self.retriever = KnowledgeBaseRetriever()
        self.generator = ResponseGenerator()

    def get_response(self, user_message: str, history=()) -> str:
        return self.get_response_with_metadata(user_message, history)["response"]

    def get_response_with_metadata(self, user_message: str, history=()) -> dict:
        """
        Returns the response, how it was made, and the entries it is based on.
        history: earlier messages, oldest first, as {"role": "user" | "assistant", "content": str}
        """
        message = (user_message or "").strip()
        if len(message) < 2:
            return self._result(EMPTY_RESPONSE, "small_talk")

        reply = small_talk(message)
        if reply:
            return self._result(reply, "small_talk")

        if DIAGNOSIS_QUESTION.search(message):
            return self._result(DIAGNOSIS_RESPONSE, "safety")

        history = [
            {"role": m["role"], "content": m["content"][:MAX_HISTORY_CHARS]}
            for m in list(history)[-MAX_HISTORY:]
        ]
        reply_in = language.reply_language(message, history)
        if language.is_language_request(message):
            # "English please": answer their last question again in that language
            message = next(
                (
                    m["content"]
                    for m in reversed(history)
                    if m["role"] == "user" and not language.is_language_request(m["content"])
                ),
                message,
            )

        try:
            entries = self._search(message, history)
            response, source, used = self.generator.generate(message, entries, history, reply_in)
        except Exception:
            logger.exception("Could not answer")
            return self._result(UNAVAILABLE_RESPONSE, "error")

        logger.info("source=%s used=%s", source, [e["id"] for e in used])
        return self._result(response, source, used)

    def _search(self, message, history):
        """Searches for the message and, when it depends on context, a reworded version."""
        entries = self.retriever.retrieve(message)
        score = entries[0]["score"] if entries else 0
        needs_context = history and (
            score < CLEAR_MATCH or CONTEXT_WORDS & set(re.findall(r"[a-z]+", message.lower()))
        )
        if needs_context or score < WEAK_MATCH:
            query = self.generator.search_query(message, history)
            if query != message:
                best = {}
                for entry in entries + self.retriever.retrieve(query):
                    if entry["score"] > best.get(entry["id"], {"score": -1})["score"]:
                        best[entry["id"]] = entry
                entries = sorted(best.values(), key=lambda e: -e["score"])[:MAX_ENTRIES]
        return entries

    @staticmethod
    def _result(response, source, entries=()):
        sources = {(e["source"], e["source_url"]) for e in entries if e.get("source_url")}
        return {
            "response": response,
            "source": source,
            "entries": [e["id"] for e in entries],
            "sources": [{"name": name, "url": url} for name, url in sorted(sources)],
        }


if __name__ == "__main__":
    bot = Chatbot()
    chat = []
    print("\nAsk a question (or type 'exit').")
    while (question := input("\nYou: ").strip()).lower() not in ("exit", "quit"):
        answer = bot.get_response(question, chat)
        print(f"Bot: {answer}")
        chat += [{"role": "user", "content": question}, {"role": "assistant", "content": answer}]
