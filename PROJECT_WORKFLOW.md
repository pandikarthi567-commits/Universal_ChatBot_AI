# Universal Chatbot — implementation and operating workflow

## Start the application
Follow SETUP_WINDOWS.md for environment variables and dependency installation. From the project root, run each service in its own PowerShell terminal:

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
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```
Open http://localhost:5173. MongoDB must be running and backend/.env configured. For optional local inference see SETUP_WINDOWS.md; model weights are not bundled.

## Setup and use
1. Configure the admin credentials in backend/.env and start the server. Sign in as the admin.
2. Register a project; configure approved endpoints, database resources or project knowledge. Test connections using read-only credentials. Disable mutating actions for read-only pilots.
3. Admin registers an active application. New accounts have no project access until an administrator assigns them.
4. Open landing page → Sign in → Sign Up. Complete the registration profile; no invitation is needed.
5. Signup creates an unassigned client account. Admin selects the application and uses Assign User. Login again after assignment.
6. Ask a question in the assigned project. Backend checks project access, interprets intent, retrieves configured data and returns the result or uses the configured AI provider. Validate direct-result routing and local-only behavior before relying on them in private deployment.
7. Validate results against source data, unauthorized access, missing evidence and provider failures.

## Registration schema
| Field | Origin |
|---|---|
| _id, __v | MongoDB/Mongoose |
| id | Server sequence |
| username, email | Form; normalized lowercase |
| password_hash | bcrypt hash of submitted password; never displayed |
| role | Server sets client; admin is provisioned separately |
| project_id | Administrator assignment |
| is_active, created_at | Server schema defaults |

## Next implementation phases
- Stabilize builds and test actual signup/login against a development MongoDB.
- Validate authorization for every source and response; implement tenant and row-level policies before production.
- Validate local Transformers inference and all private fallback paths; use deterministic database answers for exact counts.
- Add project-scoped semantic retrieval and verifiable source citations.
- Pilot two projects (live database and document retrieval), benchmark multilingual queries, and deploy with monitoring and backups.

## Verification
Syntax checks are not runtime tests. The new landing workflow is a target architecture illustration, not a claim that every security or AI milestone is complete. No credentials or user record supplied in the request were inserted into the archive.
