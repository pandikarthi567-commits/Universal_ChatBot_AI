# Landing animations, signup and application management

- Landing page: removed both signup CTAs; Sign in remains. Existing palette and layout retained. Added a local React Bits-style LandingCard component (Framer Motion reveal and cursor spotlight) to feature cards, architecture nodes, module cards, roadmap, hero source tiles, workflow and footer. This is a custom component, not an external React Bits package. Reduced motion is respected.
- Login and register retain their existing 3D animation and reciprocal Sign Up / Sign In links. Registration no longer requires a workspace invitation. Company profile fields have been removed from user registration. New accounts always have role=client, project_id=null; a client cannot self-assign access. In Applications select an active project, click Assign User, and enter the registered email. Existing project assignment is replaced only after confirmation. Sign out and sign in again. Signup rate limit: 10 attempts per IP per 15 minutes, in-memory per backend process; use persistent rate limiting and email verification before public production deployment.
- Delete Project: admin selects a project and confirms deletion. Backend disables it, removes chatbot configuration, endpoints, intents, knowledge, analysis, integration credentials and pending actions, unassigns users, and removes project record. External databases/application source and conversation/audit history are not removed. Cleanup is not transactional; on failure the disabled record can be retried. Back up before deleting. No live project was deleted during this update.
- Auth checks current user role/project assignment on authenticated JWT calls. Unassigned clients cannot use project chat or image generation. Existing unrelated public NLP routes are not changed; full production authorization review remains necessary.

## Run (Windows)
Extract source, retain your previous private backend/.env (or configure from .env.example). Old SIGNUP_INVITE_CODE and SIGNUP_PROJECT_ID are no longer used. Use three terminals at project root:

    cd backend
    npm ci
    npm start

    cd frontend
    npm ci
    npm run dev

    cd python
    py -3.11 -m pip install -r requirements.txt
    py -3.11 -m uvicorn main:app --host 127.0.0.1 --port 8001

Frontend http://localhost:5173 ; Swagger http://localhost:8000/docs. Optional local model instructions in SETUP_WINDOWS.md.

## Verification
Backend core suite: 11 assertions passed, including real SQLite count/list. Modified backend Node syntax and frontend JSX parsing passed. Full Vite build not run: uploaded dependencies contain Windows-only native esbuild/Rollup binaries. Live MongoDB signup/assignment/deletion and browser animation testing still needed. ZIP omits all .env files except examples, node_modules, virtualenvs and downloadable NLTK caches. Reinstall dependencies; NLTK setup can download resources. Notion guide read during update; no Notion write.
