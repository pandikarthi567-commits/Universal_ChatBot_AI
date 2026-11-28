# Registration and shared loading update — 26 November 2026

- Registration now accepts username, email and password; confirm password is client-side only. The existing minimum 12-character password policy and administrator project assignment are preserved. The removed company name, company details, company location and phone fields are absent from signup payload, authentication response, User schema, admin seed and project-created user accounts. Project-level company metadata is distinct and retained. No destructive MongoDB migration is performed; legacy records may still contain old fields.
- Startup and full browser reload show a compact phone/robot animation for 1.4 seconds (formerly 850 ms). Login/signup and normal data requests show the same compact illustration over the current view. The request loader tracks concurrent requests, errors and token retries and stays visible at least 600 ms once shown. Health polling and automatic token refresh are silent; streamed chat uses its existing inline progress after headers. Reduced-motion preference is respected. This is a lightweight recreation using Framer Motion, not a second WebGL scene.
- Existing landing screen, full 3D auth intro, project deletion and user assignment retained.

## Setup (Windows PowerShell)
Restore your own backend/.env from the prior installation. Do not share secrets. In separate terminals from the extracted project root:

```powershell
cd backend
npm ci
npm start
```

```powershell
cd frontend
npm ci
npm run dev
```

```powershell
cd python
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Open http://localhost:5173. Verify `npm run build` inside frontend after installing dependencies. Local LLM setup remains in SETUP_WINDOWS.md.

## Verification
Frontend source parser: 46 JS/JSX files, zero syntax errors. Modified backend JS and HTTP client passed Node syntax checks. Request counter concurrency/idempotency test passed. Offline npm ci blocked by uncached yallist dependency; production build, live registration and browser loader behavior not verified here. No live database records modified.
