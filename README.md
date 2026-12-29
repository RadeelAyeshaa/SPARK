# SPARK

**Screening Program for Autism Risk in Kids**

SPARK is a web app that helps parents of toddlers (12 to 36 months) notice early signs of autism at home. A parent answers 10 short questions and can add a play video. SPARK then shows a risk level, the main reasons behind it, and what to do next.

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-login%20%26%20data-3FCF8E?logo=supabase&logoColor=white)

> **SPARK is a screening aid, not a diagnosis.** Only a qualified doctor can diagnose autism.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Results](#results)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [API](#api)
- [Project status](#project-status)
- [Future work](#future-work)
- [Team](#team)
- [References](#references)

## Features

- **Questionnaire:** 10 questions from Q-CHAT-10, a published autism screening questionnaire for toddlers.
- **Clear result:** Low Risk, Monitor or Refer, with the three answers that mattered most.
- **Play video:** looks at eye contact, response to name, facial expressions and repetitive movements.
- **Speech:** measures the child's words and sounds from the same video.
- **Chatbot:** answers parents' questions in English, Urdu and Roman Urdu, and links to CDC or NIH pages where they apply.
- **Child profiles:** secure sign-in, with a separate profile for each child.
- **Privacy:** a video is deleted from the server as soon as it has been analysed.

## Screenshots

| Questionnaire | Result |
| --- | --- |
| ![Questionnaire page with one question and its answers](docs/images/questionnaire.png) | ![Result page showing the risk level and main reasons](docs/images/result.png) |

| Dashboard | Chatbot |
| --- | --- |
| ![Dashboard with a child profile and the chat window open](docs/images/dashboard.png) | <img src="docs/images/chatbot.png" alt="Chatbot answering a question with a CDC source" width="300"> |

*The child shown is made up.*

## How it works

```mermaid
flowchart LR
    P([Parent]) --> W[React website]
    W --> A[FastAPI backend]
    W <--> S[(Supabase<br/>accounts, children, questions)]

    A --> Q[Questionnaire<br/>Logistic Regression]
    A --> V[Play video<br/>YOLO pose, expressions, movements]
    A --> H[Speech<br/>Whisper, Librosa]
    A --> C[Chatbot<br/>FAISS search, then LLM]

    Q --> R[Risk level and top 3 reasons]
    V --> O[Video observations]
    H --> O
    C --> T[Answer with its source]
```

1. **Questionnaire.** Each answer is scored 0 to 4. A Logistic Regression model gives a score from 0 to 100: Low Risk (0 to 30), Monitor (31 to 70) or Refer (71 to 100).
2. **Play video.** Body points are found in each frame and used to measure behaviour. The results are shown as observations beside the questionnaire result.
3. **Chatbot.** It finds the closest facts in its knowledge base, and the language model writes an answer using only those facts (retrieval-augmented generation, RAG).

## Results

| Part | Test | Result |
| --- | --- | --- |
| Questionnaire model, precision | 252 toddlers, nested cross-validation | 88.5% (target: over 80%) |
| Questionnaire model, accuracy | Same test | 86.1% |
| Questionnaire model, ROC-AUC | Same test | 0.943 |
| Movement model, right movement named | 141 labelled clips, videos not used in training | 80.1% |
| Chatbot, right facts found | 76 test questions | 71 of 76 |

These numbers are for each part, not for SPARK as a whole. The datasets are small, so they need checking on more children. The full method and limitations are in the [questionnaire](module_05_questionnaire/README.md) and [video](module_07_video/README.md) notes.

## Tech stack

| Layer | Tools |
| --- | --- |
| Website | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| Risk model | scikit-learn |
| Video | YOLO11 pose, OpenCV, PyTorch, VideoMAE |
| Speech | Whisper (faster-whisper), Librosa |
| Chatbot | FAISS, all-MiniLM-L6-v2, Groq API |
| Login and data | Supabase |

## Getting started

### You need

- Python 3.11 or newer
- Node.js 22 or newer
- A free [Supabase](https://supabase.com) project
- A free [Groq API key](https://console.groq.com/keys) for the chatbot

### 1. Get the code

```bash
git clone https://github.com/RadeelAyeshaa/SPARK.git
cd SPARK
```

### 2. Set up the database

In Supabase, open the **SQL Editor** and run these two files in order:

1. [`database/supabase_setup.sql`](database/supabase_setup.sql) creates the tables and their access rules.
2. [`module_05_questionnaire/results/seed_screening_questions.sql`](module_05_questionnaire/results/seed_screening_questions.sql) adds the 10 questions.

### 3. Add your keys

Copy each example file and fill in your own values. Never commit a `.env` file.

| Copy this | To this | Fill in |
| --- | --- | --- |
| `backend/.env.example` | `backend/.env` | Groq API key |
| `frontend/.env.example` | `frontend/.env` | Supabase URL and anon key |

### 4. Start the backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS or Linux
pip install -r requirements.txt
python -m uvicorn main:app --port 8000
```

Check http://127.0.0.1:8000/health. `"mode": "rag"` means the chatbot found its key.

### 5. Start the website

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### Large model files

Two model files are too big for GitHub, so the team shares them separately. Put them here:

| File | Used for |
| --- | --- |
| `backend/video/models/videomae_stim/model.safetensors` | Repetitive movements |
| `backend/video/models/vit_age_classifier/model.safetensors` | Checking that the video shows a young child |

The questionnaire, chatbot and other video measures work without them.

## Project structure

```text
SPARK/
├── backend/                    FastAPI server and the trained models
│   ├── questionnaire/          Risk model used by the app
│   ├── video/                  Eye contact, name, expressions, movements
│   └── audio/                  Speech analysis
├── frontend/                   React website
├── module_05_questionnaire/    Training and results of the risk model
├── module_07_video/            Training and results of the movement model
├── module_10_ai_chatbot/       Chatbot, knowledge base and search index
├── database/                   Supabase setup
└── docs/                       Requirements and images
```

## API

With the backend running, try every endpoint at http://127.0.0.1:8000/docs.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Chatbot status |
| GET | `/questionnaire/questions` | The 10 questions |
| POST | `/predict/questionnaire` | Risk level and reasons |
| POST | `/predict/questionnaire/batch` | Score many answer sets for testing |
| POST | `/predict/video` | Video and speech observations |
| POST | `/predict/audio` | Speech observations only |
| POST | `/chat` | Ask the chatbot |

## Project status

| Part | Status |
| --- | --- |
| Questionnaire and risk model | Complete and evaluated |
| Chatbot | Complete, search evaluated |
| Video analysis | Working, movement model evaluated |
| Speech analysis | Built, accuracy testing next |
| Web app, login and results | Working |
| Progress tracking | In progress |
| Late fusion, home exercises, PDF report | Planned |

Every requirement and its status is in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

## Future work

- [ ] **Larger dataset:** add more movement videos and ask an expert to review them
- [ ] **Late fusion:** join the questionnaire, vision, motion and speech scores into one result
- [ ] **Home exercises:** suggest activities that match the child's result
- [ ] **PDF report:** a report the parent can download and show to a doctor
- [ ] **Saved reports:** keep past results in Supabase and compare progress over time
- [ ] **Accuracy testing:** test the video and speech parts on toddlers, with their parents' permission

Planned completion: May 2027.

## Team

Final Year Project, Group 38, Department of Creative Technologies, Air University, Islamabad.
Supervisor: Dr. Danish Hamid

| Member | Main work |
| --- | --- |
| Sehar Tariq | Chatbot, its knowledge base, and the chat in the web app |
| Radeel Ayesha Khan | Risk model, video analysis, web app and backend |
| Hadia Afsheen | Finding and cleaning datasets, testing the app |

Contact: spark.screening@gmail.com

## References

- Allison, C., Auyeung, B., Baron-Cohen, S. (2012). Toward brief "red flags" for autism screening: the short AQ and the short Q-CHAT. *J Am Acad Child Adolesc Psychiatry*.
- Rajagopalan, S. S., Dhall, A., Goecke, R. (2013). Self-Stimulatory Behaviours in the Wild for Autism Diagnosis. *ICCV Workshops*.
- Lokegaonkar, V. et al. (2023). Introducing SSBD+ Dataset with a Convolutional Pipeline for detecting Self-Stimulatory Behaviours in Children using raw videos. *arXiv:2311.15072*.
- Tong, Z. et al. (2022). VideoMAE: Masked Autoencoders are Data-Efficient Learners for Self-Supervised Video Pre-Training. *NeurIPS*.
