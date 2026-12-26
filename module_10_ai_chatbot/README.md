# Module 10: AI chatbot (RAG)

Parent's question → find the closest knowledge base entries (FAISS) → Groq's LLM writes an answer using only those entries.

## Run it

1. Get a free Groq key: https://console.groq.com/keys
2. Copy `backend/.env.example` to `backend/.env` and paste your key there. Don't commit `.env`.
3. From the project root:

```
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --port 8000
```

4. Open http://127.0.0.1:8000/health. `"mode": "rag"` means the LLM is on; `faq_only` means the key wasn't found.
5. Try questions at http://127.0.0.1:8000/docs (`POST /chat`), or in the website's chat bubble after signing in.

## Groq limits

The free Groq plan allows a limited number of requests per model per day, and each chat message uses one or two. When the main model is used up, two backup models take over. If all three are, the bot shows stored answers or asks the parent to try again. Check your usage at https://console.groq.com/settings/limits, and avoid heavy testing on the day of a demo.

## Change the answers

Edit `data/knowledge_base.json`, then rebuild the index and commit the whole `data` folder:

```
cd module_10_ai_chatbot
python src/embed_index.py
```
