# Universal Chatbot Application Documentation

This guide covers installation, project registration, data access, chat behavior, local AI, integration APIs, and verification for the current workspace. It is intended for platform operators, application owners, developers, and testers.

## Contents

- [Architecture](#architecture)
- [Windows setup](#windows-setup)
- [Serving the built website](#serving-the-built-website)
- [Accounts and permissions](#accounts-and-permissions)
- [Application onboarding](#application-onboarding)
- [Chat workflow](#chat-workflow)
- [Local NLP, machine learning, and RAG](#local-nlp-machine-learning-and-rag)
- [API integration](#api-integration)
- [Storage and data boundaries](#storage-and-data-boundaries)
- [Verification and troubleshooting](#verification-and-troubleshooting)
- [Code map](#code-map)

## Architecture

| Component | Default address | Responsibility |
| --- | --- | --- |
| React and Vite | `http://localhost:5173` | Account workspace, application setup, chat, and answer export |
| Node.js and Express | `http://localhost:8000` | Authentication, permissions, project catalog, request routing, and read-only retrieval |
| Python FastAPI NLP | `http://127.0.0.1:8001` | Text normalization, tokenization, entity extraction, project intent classification, and application analysis |
| OpenAI generation | `https://api.openai.com/v1` | Text answers and generated images |
| Platform MongoDB | `MONGODB_URI` | Accounts, projects, access assignments, documentation, and conversation metadata |
| Application data sources | Per project | Approved application database resources and read-only API endpoints |

```mermaid
flowchart TD
    UI["React workspace or application client"] --> API["Express API"]
    API --> Catalog["MongoDB project catalog and access checks"]
    API --> NLP["Local FastAPI NLP and intent classifier"]
    API --> DB["Selected application's approved database"]
    API --> Upstream["Selected application's approved GET API"]
    API --> KB["Selected project's knowledge base"]
    API --> LLM["Local FastAPI LLM with PyTorch"]
    API --> Reply["Answer, source and optional records"]
```

Two storage connections may be involved in a single request. Platform MongoDB resolves the project and account. An approved application database supplies live business records and can use a different engine, host, and identity.

## Windows setup

Use Node.js 20 or newer, npm, Python 3.11, and a reachable MongoDB instance. Configure an OpenAI API key for generated answers and images. Open PowerShell in the repository root.

```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
python -m venv python/.venv
& .\python\.venv\Scripts\python.exe -m pip install -r python/requirements.txt
Copy-Item backend/.env.example backend/.env
```

Run the last command only for a new setup. Keep the existing local configuration on an established installation.

### Backend configuration

| Setting | What to supply |
| --- | --- |
| `MONGODB_URI` | Platform database connection. For a fully local runtime, use a local MongoDB instance. |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Different secrets of at least 32 characters each |
| `ENCRYPTION_KEY` | At least 32 characters for encrypted application connection settings |
| `DEFAULT_ADMIN_EMAIL`, `DEFAULT_ADMIN_PASSWORD` | Bootstrap credentials for the super administrator |
| `PORT`, `CORS_ORIGINS` | Backend listener port and allowed browser origins. Vite proxies to port 8000 by default. |
| `PYTHON_NLP_URL` | Python FastAPI base URL. Defaults to `http://127.0.0.1:8001`. For separate Render services in the same region, use `http://` followed by the Python Private Service's internal host and port. |
| `PYTHON_NLP_TOKEN` | Shared secret for a hosted Python service. Set the same value in the backend and the Python service. |
| `JWT_ACCESS_EXPIRES_IN` | Access-token lifetime. The example uses `120s`. |
| `OPENAI_API_KEY` | Private server-side key for generated text and images. |
| `OPENAI_MODEL`, `OPENAI_IMAGE_MODEL` | Text and image model IDs available to the configured OpenAI API project. |
| `GOOGLE_CLIENT_ID` | Optional Google sign-in configuration |

Use the included environment template and keep real credentials in the private runtime configuration. If the frontend is served separately from the built-in Vite development proxy, configure its API origin with `VITE_API_BASE_URL`.

### Deploy NLP to Hugging Face Spaces

Create a Space with the Docker SDK. Upload `Dockerfile`, `.dockerignore`, and `README.md` at the Space repository root. Preserve the `python/` paths when uploading `python/main.py`, `python/requirements.txt`, `python/nlp/`, and `python/analyzer/`. The image contains the NLTK resources and listens on port 7860.

In the Space settings, add a `PYTHON_NLP_TOKEN` secret containing a strong random value. In the Render Node service, set the same `PYTHON_NLP_TOKEN` and set `PYTHON_NLP_URL` to the Space's direct `https://…hf.space` app URL. Deploy the backend revision with those settings. Check the Space's `/health` endpoint and then ask a question from the frontend. The Space's runtime filesystem is temporary, so profile edits stored only in the container can disappear on restart.

### Start the services

Run the following in separate terminals. Install NLTK resources in advance when needed. That installation downloads public NLTK artifacts. The running NLP service checks its local files at startup.

```powershell
# Terminal 1, starting from the repository root
Set-Location python
& .\.venv\Scripts\python.exe -m nlp.nltk_setup
& .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001

# Terminal 2, starting from the repository root
npm.cmd run start --prefix backend

# Terminal 3, starting from the repository root
npm.cmd run dev --prefix frontend
```

`run_all.bat` is the single-command launcher. It builds the frontend, starts Python NLP, and starts Express to serve the site and API. Use the separate terminals above for development with Vite hot reload.

### Enable OpenAI generation

Set `OPENAI_API_KEY` in the ignored `backend/.env` file and restart the backend. The chat's **Send** button requests a text answer. **Generate Image** creates an image from the prompt, which can be downloaded from the chat. API clients can send `"mode": "image"` with the usual project chat request.

Chat text generation sends the question and any selected project evidence to OpenAI. Image mode sends the image prompt. Keep the API key in server configuration.

## Serving the built website

Run `run_all.bat` from the repository root. It reads the existing `backend/.env`, sets the browser-to-API connection to the same origin, and prints the website address and the service-log directory. `run_all.bat -Check` validates configuration and dependencies. `run_all.bat -SmokeTest` starts the configured services, checks the website, and stops the processes it started. Keep the launcher running during regular use.

Express can serve the production React build and the API from the same address. In the default configuration the browser sends `/api` requests to its own origin. Leave `VITE_API_BASE_URL` unset for this build.

```powershell
npm.cmd run build --prefix frontend
$env:HOST = '127.0.0.1'
npm.cmd run start --prefix backend
```

Open `http://127.0.0.1:8000/`. Start MongoDB and the Python services separately. This arrangement has no website hosting fee and keeps prompts on the machine when all of the storage and upstream services are local. Direct access from another device requires a reachable backend address and an appropriate deployment boundary.

For separately hosted sites, set the frontend build variable `VITE_API_BASE_URL` to the backend HTTPS origin and add the frontend's exact HTTPS origin to the backend's `CORS_ORIGINS`. The browser talks to Express. Express expects the NLP and LLM workers at loopback addresses on the same host or network namespace. Deploying the UI alone leaves these workers and application data connections to be provisioned. A hosted backend would receive login and chat traffic on the hosting provider's infrastructure.

## Accounts and permissions

| Identity | Access |
| --- | --- |
| Super administrator | Manages platform users, assignments, project ownership, and diagnostics. Project chat requires a separate workspace identity. |
| Workspace owner | Registers applications and manages the resources, endpoints, documents, and intents for applications they own. Can chat with owned projects. |
| Assigned workspace user | Can chat with the active application assigned to the account. |
| Application bearer token or API key | Authenticates chat requests as an identity scoped to its active application. |

Public signup creates a client account without a project assignment. Password login accepts email or username. The browser refreshes its short-lived access token with the refresh endpoint. The backend checks the account's current active status, role, and assignment when authenticating user requests.

## Application onboarding

1. Sign in with a workspace account and register the application. Set its project name, unique project code, base URL, and applicable integration credentials.
2. Optionally run the project analyzer using an OpenAPI specification, source ZIP, documentation, or a base-URL probe. Review the findings. ZIP analysis inspects input files statically. The base-URL option makes a network request to the configured application.
3. If the project needs live records, enable database access and provide the database engine, connection, and database name where applicable. Use a database identity with read access only to the intended scope.
4. Approve the exact tables or collections, output fields, filters, field types, and aliases that the assistant can use. For API retrieval, approve eligible same-origin GET endpoints and map them to resources.
5. Add documentation or FAQs through the project's knowledge base. The old inline registration answer field is absent from the current workflow.
6. Test the connection and verify sample questions. Have the super administrator assign users where needed. Open the correct project in chat or use its scoped integration credentials.

### Database resource example

Save this as part of the `resources` array for a project with a `products` table. Registration accepts database definitions as `database_resources`. Later updates use `PUT /api/projects/:id/universal` with a `resources` array.

```json
{
  "name": "products",
  "source": "database",
  "table": "products",
  "fields": ["name", "price", "qty", "status"],
  "filters": ["name", "price", "qty", "status"],
  "field_types": {
    "name": "string",
    "price": "number",
    "qty": "number",
    "status": "string"
  },
  "aliases": ["items", "catalog products"]
}
```

The universal connector supports MongoDB, PostgreSQL, Supabase through its PostgreSQL connection, MySQL, SQL Server, and SQLite. The connector needs an approved resource and a compatible schema for each application. Supported queries include counts, record lists, approved equality filters, and selected natural-language filters such as numeric price bounds, stock, or status when the matching fields are configured. The planner may ask for clarification on ambiguous requests or unsupported constraints. A record list is limited to 20 rows.

### API and documentation setup

An API resource uses `source: "api"`, an approved `endpoint_id`, and the explicit response fields it can expose. The generic chat connector requires an active, approved, same-origin GET endpoint without required parameters or endpoint role restrictions. It supports text, objects, and arrays in the configured response root. Outbound application authentication is optional and separately enabled. Generic list APIs cannot establish an authoritative total.

RAG retrieves passages from active knowledge items scoped to the selected project's ID. Organize documents by topic and use clear terminology that users are likely to ask about. Give recurring business questions an approved database or API resource when the answer depends on current records.

## Chat workflow

```mermaid
flowchart TD
    A["Submit question and session ID"] --> B["Authenticate and resolve active project"]
    B --> C{"Names another registered project?"}
    C -->|Yes| D["Return project mismatch"]
    C -->|No| E["Normalize text and resolve intent"]
    E --> F{"Eligible live database lookup?"}
    F -->|Yes| G{"Database result"}
    G -->|Rows or count| H["Format authoritative database answer"]
    G -->|Empty list| I["Report that no records matched"]
    G -->|Unavailable| J["Check approved project evidence"]
    F -->|No| J
    J --> K{"Matching API rows or RAG passages?"}
    K -->|Yes| L["Generate locally from evidence or return evidence"]
    K -->|No| M{"General question?"}
    M -->|Yes| N["Answer with OpenAI"]
    M -->|Project question| O["Ask for clarification or report source status"]
```

1. **Validate access.** The API resolves the active project and checks the user's ownership or assignment. It validates the question and session limits and checks for explicit references to another registered project before querying that project's sources or invoking AI.
2. **Understand the question.** NLP returns normalized text, language hints, lemmas, entities, and intent signals. Approved resource names and aliases help select the data source.
3. **Read the application database first when applicable.** The planner builds a bounded read using approved fields and filters. Counts and rows are formatted directly from the result. An empty list ends the lookup with an explicit message.
4. **Retrieve project evidence when applicable.** The engine can read an approved application API and rank passages from the project's knowledge base. It can ask OpenAI to compose a grounded answer. If the model fails, the engine can return the retrieved evidence.
5. **Answer general questions with OpenAI.** The backend can generate general answers even when application database access is disabled.
6. **Return and display the answer.** The UI preserves line breaks and shows the source when available. It can export an answer as PDF, plain text, Markdown, or JSON, and structured records as CSV.

| Example question | Expected behavior |
| --- | --- |
| How many products are in stock? | If the approved stock field and resource match, return the live count such as `Total: 14`. |
| Product A stock irukka? | Return matching approved fields on separate lines, such as `name: Product A` and `qty: 2`. |
| Show product B in stock | Report that no matching database records were found if the authorized query returns no rows. |
| When does the support desk open? | Retrieve relevant material from this project's knowledge base when available. |
| What is the difference between SQL and NoSQL? | Use OpenAI general answering if project evidence is unnecessary. |
| Show Payroll Hub records while Catalog is selected | Return `PROJECT_MISMATCH` when Payroll Hub is a recognized registered project. |

## Local NLP, machine learning, and RAG

- **NLP and NLTK:** The Python service cleans Unicode text, applies project vocabulary and spelling correction, and derives tokens, lemmas, keywords, entities, and language hints. English, Tamil, and Tanglish recognition depends on the words and project examples supplied.
- **Intent ML:** Project profiles contain examples, normalization rules, thresholds, and entity definitions. The detector uses exact and fuzzy matching plus word and character TF-IDF features with logistic regression. It can return `Unknown` when known features are absent. If a project's profile cannot fit a classifier, chat can fit and cache a separate classifier from examples derived from that project's approved resource names and aliases.
- **RAG:** The backend searches the selected project's knowledge and ranks matching passages with BM25. It checks keyword coverage before passing evidence to OpenAI. This retrieval path uses lexical features and NLP lemmas.
- **LLM and deep learning:** The optional Python model worker uses Transformers with PyTorch to run an existing causal language model. This is inference. Project intent training and generating an answer are separate operations from fine-tuning the LLM.
- **Evaluation:** `python scripts/evaluate.py --all-local` fits and cross-validates local profile classifiers. `python scripts/evaluate.py PROTECT` resolves and evaluates a specific profile. The reported percentage measures intent classification. Normal chat requires no expected-answer dataset.

## API integration

The backend serves Swagger UI at `/docs`, the active-project specification at `/swagger.json`, and project-specific specifications at `/swagger/project/:code.json`. Choose **Authorize** and enter the project's `X-API-Key`. Run `GET /api/chat/:projectCode` to verify the key, then use POST on the same path to test a chat question. Reload Swagger after creating or deleting a project to refresh the list.

| Purpose | Method and path |
| --- | --- |
| Sign up, log in, refresh | `POST /api/auth/signup`, `/api/auth/login`, `/api/auth/refresh` |
| View or edit own account | `GET`, `PATCH /api/auth/me` |
| List projects and chat choices | `GET /api/projects`, `GET /api/projects/chat-options` |
| Register, analyze or test app connection | `POST /api/projects/register`, `POST /api/projects/analyze`, `POST /api/projects/:id/test-connection` |
| Configure approved sources | `PUT /api/projects/:id/universal` |
| Manage project documents | `GET`, `POST /api/projects/:id/knowledge`; `PUT`, `DELETE /api/projects/:id/knowledge/:knowledgeId` |
| Manage endpoint and intent definitions | `/api/projects/:projectId/endpoints`, `/api/projects/:projectId/intents` |
| Approve an endpoint | `POST /api/projects/:id/endpoints/:endpointId/approve` |
| Assign an application | `POST /api/projects/:id/assign-user` |
| Ask a question | `POST /api/chat/:projectCode` or `POST /api/chat/ask` |
| Stream answer events | `POST /api/chat/:projectCode/stream` |
| Inspect project NLP | `POST /api/chat/analyze` |
| Inspect service health | `GET /api/health`, `GET /api/ai/health`, `GET /api/auth/ai-diagnostics` |
| Read or update a project intent profile | `GET`, `PUT /admin/profile/:project` |

### Chat request

```http
POST /api/chat/CATALOG HTTP/1.1
Host: localhost:8000
Content-Type: application/json
Authorization: Bearer <access-token>

{
  "session_id": "catalog-demo-001",
  "question": "How many products are in stock?"
}
```

Alternatively, an integration can use `X-API-Key` with its project's key. The question accepts 1–2000 characters and the session ID accepts 1–128 characters. Reuse the session ID for a conversation and change it when starting a new one. A supplied project code or ID must agree with the selected route project.

The JSON answer includes `answer`, `source`, `response_type`, `project_code`, and session identifiers. Normal successful responses can include `projectData.records`, `sources`, the NLP routing summary, and metadata such as `databaseQueried`. Common source values include `database`, `database_empty`, `application_api`, `project_context`, and `general_ai`. Evaluate `response_type` and `success` as well as the HTTP status because a project mismatch can be returned as a chat result.

Streaming uses Server-Sent Events. Read the initial `thinking` event and any `token` event, then use the `result` from the `done` event as the final response. A database answer can arrive entirely in the final event. Authentication failures return 401, project access failures return 403, missing active projects return 404, and chat throttling returns 429 after the configured code-level limit of 60 requests per minute for its caller key.

## Storage and data boundaries

- The backend scopes chats by project, caller, and session. Resource definitions and knowledge items are scoped to the selected application. Cross-project intent detection uses recognizable registered names or codes, while project authorization applies independently.
- Python NLP uses a loopback address. Generated text and images use the OpenAI API over HTTPS. Live web search is unavailable in the chat flow.
- Configured databases and approved application APIs can run on another host. Those connections are required for live records. The application API retrieves approved endpoints without forwarding the raw chat prompt. If the entire deployment must stay on one machine, use local storage and local upstream services.
- The backend validates identifiers, binds filter values, limits returned fields, and rejects sensitive resource fields by name. Database permissions remain responsible for applying any required business-level row restrictions.
- The active chat routes are read-only. Legacy complete and confirm routes return 403. A generated fallback remains useful for general information and does not replace authoritative application data.

## Verification and troubleshooting

```powershell
python -m pytest -q
node --test tests/test_chat_workflow.js tests/test_rag_retrieval.js tests/test_universal_core.js tests/test_universal_platform.js
npm.cmd run build --prefix frontend
```

Run these from the repository root with the required dependencies installed. The local Node tests cover real SQLite retrieval, scoped evidence retrieval, and cross-project rejection. OpenAI requests are mocked in the workflow tests. Verify live text and image generation with a configured key.

| Symptom | Check |
| --- | --- |
| Backend exits at startup | Verify the three required secret values, then check the backend log. |
| Frontend shows 502 | Ensure the Express process is listening on port 8000 or update the frontend API configuration. |
| Login or application list fails | Check platform MongoDB connectivity, bootstrap credentials, and account status. |
| Project does not appear | Check project activity, ownership, and user assignment. |
| Chat reports project mismatch | Select the relevant project and use its assigned account or application key. |
| No matching database records | Verify the actual values, allowed filters, aliases, and field types with a known record. |
| Chat cannot query the database | Check the approved resource, database type, connection settings, and the application's read-only account. |
| NLP falls back | Check port 8001 and its local NLTK resources. Use the NLP analysis route to inspect a sample question and intent. |
| OpenAI generation unavailable | Verify the server key and model access in the configured OpenAI API project. |
| Answer content is stale | Check the response source. Update outdated knowledge items and verify live database or API configuration for changing facts. |

For each real deployment, verify one live filtered lookup, one empty lookup, a documented project question, a general question with database access disabled, and a request that names another project. Confirm the response source and returned fields as well as the text.

## Code map

| Path | Responsibility |
| --- | --- |
| `frontend/src/pages/ApiCheckingPage.jsx` | Chat screen, source display, and exports |
| `frontend/src/api/chatApi.js` | JSON and streaming chat client |
| `backend/server.js` | Express startup, route mounts, CORS, and Swagger |
| `backend/middleware/auth.js` | Token authentication and project permissions |
| `backend/routes/projects.js` | Project registration, connection tests, and administration |
| `backend/universal/routes.js` | Active chat and streaming routes, validation, and universal source setup |
| `backend/universal/engine.js` | Project scope checks, database-first routing, fallback, and formatting |
| `backend/universal/planner.js` | Resource validation, lookup planning, and intent cues |
| `backend/universal/database.js` | Application database adapters and bounded retrieval |
| `backend/universal/retrieval.js` | Knowledge passage ranking |
| `backend/services/projectAnalyzer.js` | Application analysis and profile synchronization |
| `backend/services/nlpService.js` | Loopback NLP gateway and fallback |
| `backend/services/aiProviderManager.js` | Loopback generation gateway |
| `python/main.py`, `python/nlp/` | FastAPI NLP, intent ML, and text processing |
| `profiles/`, `scripts/evaluate.py` | Local project profiles and intent evaluation |

Related references include the [example environment](backend/.env.example), and the [Postman collection](Universal_ChatBot_API.postman_collection.json).
