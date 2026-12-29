# SPARK website

The React website that parents use. It talks to the FastAPI backend and to Supabase.

## Run it

1. Copy `.env.example` to `.env` and add your Supabase URL and anon key.
2. Start the backend first (see the [main README](../README.md#getting-started)).
3. From this folder:

```bash
npm install
npm run dev
```

Open http://localhost:5173. The backend accepts requests from port 5173 only.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the website for development |
| `npm run build` | Build the final version into `dist/` |
| `npm run preview` | Preview the built version |
| `npm run lint` | Check the code style |

## Folders

| Folder | Contents |
| --- | --- |
| `src/pages` | Sign-in, dashboard, questionnaire, video and results pages |
| `src/components` | Shared parts, such as the header and chatbot |
| `src/services` | Calls to the backend and Supabase |
| `src/styles` | SPARK's colours and fonts |
