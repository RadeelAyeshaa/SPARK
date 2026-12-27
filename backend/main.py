from typing import Dict, List

import json
import tempfile

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import logging
import sys
import os
from typing import Literal

logger = logging.getLogger(__name__)

BACKEND_PATH = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BACKEND_PATH)

# Path to module_10_ai_chatbot
CHATBOT_PATH = os.path.abspath(
    os.path.join(
        BACKEND_PATH,
        "..",
        "module_10_ai_chatbot"
    )
)

sys.path.append(CHATBOT_PATH)

from questionnaire import QuestionnairePredictor


app = FastAPI(
    title="SPARK API"
)


# Allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Initialize chatbot once (questionnaire API keeps working even if the chatbot fails to load)
try:
    from src.chatbot import Chatbot
    bot = Chatbot()
except Exception as e:  # missing chatbot dependencies, index files, etc.
    logger.error("Chatbot failed to load: %s", e)
    bot = None

# Initialize questionnaire model once
questionnaire_model = QuestionnairePredictor()

# Video analyzer (Module 7) – loaded on first use so the API starts quickly
video_analyzer = None
video_error = None


def get_video_analyzer():
    """Load the video models on first use. If loading fails (e.g. a package is missing) it is
    tried again on the next request, so installing the package doesn't need a server restart."""
    global video_analyzer, video_error
    if video_analyzer is None:
        try:
            import importlib
            importlib.invalidate_caches()
            from video import VideoAnalyzer
            video_analyzer = VideoAnalyzer()
            video_error = None
        except Exception as e:  # missing packages / model files
            video_error = f"{e} (server Python: {sys.executable})"
            logger.error("Video analyzer failed to load: %s", video_error)
    return video_analyzer
speech_analyzer = None
speech_error = None


def get_speech_analyzer():
    """Module 4 (speech). Loaded on first use, like the video models."""
    global speech_analyzer, speech_error
    if speech_analyzer is None:
        try:
            from audio import SpeechAnalyzer
            speech_analyzer = SpeechAnalyzer()
            print("[speech] Whisper loaded")
        except Exception as e:
            speech_error = str(e)
            logger.error("Speech analyzer failed to load: %s", e)
    return speech_analyzer


def run_speech(path, child_age_months, calls):
    sa = get_speech_analyzer()
    if sa is None:
        return {"measured": False, "flags": [], "checks_measured": 0,
                "note": f"Speech analysis is not available: {speech_error}"}
    try:
        return sa.analyze(path, child_age_months, calls)
    except Exception as e:
        logger.exception("Speech analysis failed")
        return {"measured": False, "flags": [], "checks_measured": 0,
                "note": f"Speech could not be analysed: {e}"}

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


class QuestionnaireRequest(BaseModel):
    # e.g. {"qchat1recode": 0, "qchat2recode": 3, ...} – each answer scored 0-4
    answers: Dict[str, float]
    child_age_months: int | None = None


class QuestionnaireAttempt(BaseModel):
    name: str | None = None
    answers: Dict[str, float]


class QuestionnaireBatchRequest(BaseModel):
    attempts: List[QuestionnaireAttempt]


@app.get("/")
def root():
    return {
        "message": "SPARK API is running",
        "chatbot_loaded": bot is not None,
        "questionnaire_model": questionnaire_model.bundle["model_name"],
    }


@app.get("/health")
def health():
    """Shows whether answers are written by the LLM or only copied from the FAQ."""
    if bot is None:
        return {"mode": "unavailable (the chatbot failed to load, see the server window)"}

    llm_ready = bot.generator.client is not None
    return {
        "mode": "rag" if llm_ready else "faq_only (GROQ_API_KEY is not set)",
        "model": bot.generator.model_name if llm_ready else None,
        "knowledge_base_entries": len(bot.retriever.kb_entries),
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    if bot is None:
        raise HTTPException(status_code=503, detail="Chatbot is not available")

    history = [message.model_dump() for message in request.history]

    return bot.get_response_with_metadata(request.message, history)


@app.get("/questionnaire/questions")
def questionnaire_questions():
    return questionnaire_model.questions


@app.post("/predict/questionnaire")
def predict_questionnaire(request: QuestionnaireRequest):
    missing, bad = questionnaire_model.validate(request.answers)
    if missing or bad:
        raise HTTPException(
            status_code=422,
            detail={"missing_answers": missing, "invalid_answers": bad},
        )

    result = questionnaire_model.predict(request.answers)

    age = request.child_age_months
    if age is not None and not 18 <= age <= 24:
        result["age_note"] = (
            "The questionnaire model was trained on children aged 18-24 months, "
            "so results for this age are less certain."
        )
    return result


@app.post("/predict/questionnaire/batch")
def predict_questionnaire_batch(request: QuestionnaireBatchRequest):
    """Run several answer sets through the model at once (Model Test Lab / testing)."""
    if len(request.attempts) > 200:
        raise HTTPException(status_code=422, detail="At most 200 attempts per request")
    results = []
    for i, attempt in enumerate(request.attempts):
        name = attempt.name or f"Attempt {i + 1}"
        missing, bad = questionnaire_model.validate(attempt.answers)
        if missing or bad:
            results.append({"name": name, "error": {"missing_answers": missing,
                                                    "invalid_answers": bad}})
            continue
        results.append({"name": name, "answers": attempt.answers,
                        **questionnaire_model.predict(attempt.answers)})
    return {"results": results}


MAX_VIDEO_MB = 200
VIDEO_TYPES = {".mp4", ".avi", ".mov", ".webm", ".mkv"}


@app.post("/predict/video")
def predict_video(
    video: UploadFile = File(...),
    name_calls: str = Form("[]"),           # JSON list of seconds when the parent called the name
    child_age_months: int | None = Form(None),
):
    import os
    ext = os.path.splitext(video.filename or "")[1].lower() or ".webm"
    if ext not in VIDEO_TYPES:
        raise HTTPException(status_code=422, detail="Please upload an MP4, AVI, MOV or WEBM video.")
    try:
        calls = [float(x) for x in json.loads(name_calls or "[]")]
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="name_calls must be a JSON list of seconds.")

    analyzer = get_video_analyzer()
    if analyzer is None:
        raise HTTPException(status_code=503, detail=f"Video analysis is not available: {video_error}")

    # The video is written to a temporary file, analysed, and deleted straight away
    # (raw videos are not stored).
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=ext)
    try:
        size = 0
        while chunk := video.file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_VIDEO_MB * 1024 * 1024:
                raise HTTPException(status_code=413, detail=f"The video is larger than {MAX_VIDEO_MB} MB.")
            tmp.write(chunk)
        tmp.close()
        try:
            result = analyzer.analyze(tmp.name, calls)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
        if result.get("relevant", True):
            result["speech"] = run_speech(tmp.name, child_age_months, calls)
    finally:
        tmp.close()
        try:
            os.remove(tmp.name)
        except OSError:
            pass

    if child_age_months is not None and not 12 <= child_age_months <= 72:
        result["age_note"] = "Video measures are designed for children aged 1-6 years."
    return result
@app.post("/predict/audio")
def predict_audio(media: UploadFile = File(...), child_age_months: int | None = Form(None)):
    """Speech analysis only (any audio or video file) – for testing in /docs."""
    ext = os.path.splitext(media.filename or "")[1].lower() or ".wav"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=ext)
    try:
        tmp.write(media.file.read())
        tmp.close()
        return run_speech(tmp.name, child_age_months, [])
    finally:
        tmp.close()
        try:
            os.remove(tmp.name)
        except OSError:
            pass
