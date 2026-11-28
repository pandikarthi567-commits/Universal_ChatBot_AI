# Super Admin / workspace / loading update

## Existing database setup (important)
Keep your existing private backend `.env`. Set DEFAULT_ADMIN_EMAIL to the existing administrator's exact email and DEFAULT_ADMIN_PASSWORD to that account's current password (minimum 12 characters). Restart backend. Bootstrap promotes only an active legacy `admin` whose email and bcrypt password both match the deployment configuration. It never promotes a public signup. A new install seeds a Super Admin only with non-placeholder credentials and an unused username/email. Sign out and sign in again after promotion. If bootstrap cannot promote, verify server configuration rather than exposing credentials or changing the database blindly. No live database changes were performed in preparing this ZIP.

- `super_admin`: existing global Applications management, all users, access assignment, platform counts, own profile and chat/image tools.
- `admin`: assigned application cards, own profile, chat/image access if assigned. No global management or other user directory access. This release deliberately restricts all previously global admin endpoints to Super Admin; delegated project-editing permissions are not implemented.
- `client`: public signup, own profile, assigned application cards, scoped chat/image access. No automatic project assignment.
- Super Admin opens Users & overview and selects Admin/User and an active application, then saves access. Only one assigned application per account is supported. Role changes are verified server-side on each authenticated request. Sign out/in to immediately update navigation after access changes.
- User directory is paginated at 200 accounts per page. Search filters the current page. API responses omit password hashes and credentials. No deletion of accounts or historic profile fields.
- Startup and browser reload use the medium branded 300px card for 1400ms. Foreground API requests use a 48px circular overlay, minimum 600ms, with concurrent request tracking. Background health/refresh remain silent. Existing chat streaming indicators are preserved.

## Run (separate terminals)
`cd backend; npm ci; npm start` (copy your private .env first)
`cd frontend; npm ci; npm run dev`
`cd python; pip install -r requirements.txt; python -m uvicorn main:app --host 127.0.0.1 --port 8001`

## Validation
47 frontend JS/JSX files parsed without errors; backend JS syntax checks passed; existing core tests passed (11 assertions including SQLite). Full Vite build blocked by offline dependency cache. Live MongoDB and browser verification pending. Existing system does not implement complete tenant/row-level isolation. Public NLP routes and other legacy surfaces are not audited by this update. Local model weights not bundled.

## AI & history
Super Admin navigation includes AI & history, with live NLP health, installed NLTK version, knowledge count, retrieval method, local service reachability, loaded model, Transformers/PyTorch versions and device, plus paginated global chat history. Raw integration responses and credential fields are omitted. Chat text itself can contain sensitive business information; restrict access and establish retention policy. Local inference requires separately installed requirements-local.txt and local model weights. New endpoints have syntax checks only; live MongoDB, model and browser tests are pending.
