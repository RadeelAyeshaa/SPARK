from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import sys
import os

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
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Initialize chatbot once
bot = Chatbot()


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    response: str


@app.get("/")
def root():
    return {
        "message": "SPARK Chatbot API is running"
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):

    response = bot.get_response(request.message)

    return {
        "response": response
    }