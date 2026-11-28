# Universal AI Chatbot — updated source

## Prerequisites
Node.js 20+ (22 LTS recommended), Python 3.11, MongoDB running locally or an authorized MongoDB Atlas cluster, PowerShell. Install dependencies with internet access. The 3D preview uses the supplied Three.js CDN scripts; authentication remains usable without WebGL. No model weights are bundled.

From the extracted Universal_ChatBot_AI directory:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
notepad .env
cd ..\frontend
npm ci
cd ..
py -3.11 -m venv python\.venv
.\python\.venv\Scripts\python.exe -m pip install -r python\requirements.txt
```

Configure backend/.env with your real MONGODB_URI (for local MongoDB use mongodb://127.0.0.1:27017/universal_chatbot), three distinct strong secrets for JWT_SECRET, JWT_REFRESH_SECRET and ENCRYPTION_KEY, your DEFAULT_ADMIN_EMAIL and a strong DEFAULT_ADMIN_PASSWORD (at least 12 characters). Generate each secret separately with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set AI_PROVIDER=local. Existing admin passwords are not reset by seeding. Rotate any previously exposed passwords. Do not commit .env.

Start three terminals from project root:

```powershell
# Terminal 1
cd python
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
# Terminal 2
cd backend
npm start
# Terminal 3
cd frontend
npm run dev
```

Open http://localhost:5173. API docs: http://localhost:8000/docs. `npm run build` in frontend builds production assets.

## Registration
Public signup is available from the login page, no invitation required. New users are unassigned clients. In Applications, an administrator selects an active project and uses Assign User with the registered email. Sign out and back in after assignment. OAuth and email password reset are not implemented.

## Optional local model
Install local inference dependencies:

```powershell
.\python\.venv\Scripts\python.exe -m pip install -r python\requirements-local.txt
```

Obtain an approved compatible instruction model (for example Qwen2.5-1.5B-Instruct) and its tokenizer files from the publisher; review license and machine requirements. Save the files locally. In a fourth terminal at project root:

```powershell
$env:LOCAL_MODEL_PATH='C:\Models\Qwen2.5-1.5B-Instruct'
$env:HF_HUB_OFFLINE='1'
$env:TRANSFORMERS_OFFLINE='1'
cd python
.\.venv\Scripts\python.exe -m uvicorn local_llm:app --host 127.0.0.1 --port 8002
```

The model is loaded lazily on the first generation. CPU or CUDA supported depending on installed PyTorch. In local mode the centralized AI provider manager does not use external fallback or web search. Verified database count results bypass generation. Other legacy features (e.g. image studio, registered external APIs or websites) may still make external calls; do not treat this as an audited air-gapped deployment. The local endpoint is loopback-only and should not be publicly exposed. Local streaming emits the completed answer rather than token-by-token generation.

## Verification and limitations
Node syntax and Python compile checks passed for edited backend/local inference files. npm offline install could not complete because dependencies were not cached. Browser rendering, production build, DB integration, actual model inference and end-to-end security have not been verified. Existing application modules retained; full tenant/row-level authorization, advanced vector RAG, one-time invitations, OAuth, email reset and comprehensive testing remain future work. Do not deploy for sensitive production use without completing these checks. Existing access tokens issued before the auth fix should be invalidated by rotating JWT secrets. Run `npm test` in backend and `npm run build` in frontend after installation.
