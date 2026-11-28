# Universal AI chatbot upgrade

The active `/api/chat/:projectCode` and `/api/chat/ask` routes use Python NLTK analysis, an LLM-generated validated retrieval plan, project-scoped approved sources, and LLM-generated Markdown answers. No pharmacy catalog or hardcoded business answers are used by these routes.

## Setup (PowerShell, from ChatBot_Module_API)
1. Install Node 22.13+ and Python 3.11. Copy `backend/.env.example` to `backend/.env`.
2. Set MongoDB platform URI, distinct strong JWT secrets, encryption key and optionally administrator credentials (password at least 12 characters). For an existing deployment preserve the existing encryption key locally or re-register encrypted database credentials. Do not commit `.env`. Rotate exposed credentials from the original archive.
3. Configure local inference using the instructions in LOCAL_AI_ONLY.md.
4. Start three terminals:
```
# Terminal 1 (module root)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r python\requirements.txt
cd python
..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
# Terminal 2 (module root)
cd backend
npm ci
npm start
# Terminal 3 (module root)
cd frontend
npm ci
npm run dev
```
5. Open frontend at http://localhost:5173 or Swagger at http://localhost:8000/docs. Register the project using the existing admin UI. Configure its DB connection and explicitly approve resources through Universal Source Editor (tables/collections, permitted fields and filter types), GET endpoints and website paths. Use a read-only database account. Each project must be configured separately. Website paths must be same-origin; dynamic SPA content needs an approved API or uploaded knowledge.

## Request
POST /api/chat/{projectCode} with Authorization: Bearer <project token>
```
{"session_id":"session-unique","question":"How many products are available?"}
```
Response includes answer, source, provider, citations, data, NLP metadata, and success flag. Session history is scoped by project and user.

## Limits
Database adapters: MongoDB, PostgreSQL/Supabase, MySQL, SQL Server and SQLite. Supported plans: list (up to 20 rows) or count, single approved typed filter (equality, comparison, prefix, contains). No arbitrary SQL, joins, multi-condition queries, mutations, or non-count aggregates. API retrieval remains approved GET lists only; unsupported API counts/filters fail explicitly. No automatic schema-wide data exposure. Live web lookup is disabled. No token streaming. Only authorized non-sensitive fields should be approved; AI inference is local. Project-scoped access is not row-level access; configure only sources safe for all users of that project.
Existing legacy admin tools and test fixtures remain; they are not the active chat response path.

## Verification
All backend JavaScript syntax checks passed. Existing universal core test passed 11 assertions, including real SQLite count/list. External provider, database and full browser integration were not tested; configure credentials and test before deployment.
