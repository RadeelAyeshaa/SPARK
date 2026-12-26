from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import sys
import os
from typing import Literal

# Path to module_10_ai_chatbot
CHATBOT_PATH = os.path.abspath(
    os.path.join(
        os.path.dirname(__file__),
        "..",
        "module_10_ai_chatbot"
    )
)

sys.path.append(CHATBOT_PATH)

from src.chatbot import Chatbot


app = FastAPI(
    title="SPARK AI Chatbot API"
)


# Allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Initialize chatbot once
bot = Chatbot()


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(max_length=1000)
    history: list[ChatMessage] = []


class Source(BaseModel):
    name: str
    url: str


class ChatResponse(BaseModel):
    response: str
    sources: list[Source] = []


@app.get("/")
def root():
    return {
        "message": "SPARK Chatbot API is running"
    }


@app.get("/health")
def health():
    """Shows whether answers are written by the LLM or only copied from the FAQ."""
    llm_ready = bot.generator.client is not None
    return {
        "mode": "rag" if llm_ready else "faq_only (GROQ_API_KEY is not set)",
        "model": bot.generator.model_name if llm_ready else None,
        "knowledge_base_entries": len(bot.retriever.kb_entries),
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):

    history = [message.model_dump() for message in request.history]

    return bot.get_response_with_metadata(request.message, history)