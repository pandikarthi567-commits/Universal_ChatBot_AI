# Universal ChatBot AI setup

## Run on Windows

Install Node.js 22 LTS and Python 3.11. Provide a MongoDB connection for the
chatbot platform, even for registered applications that have no database.
From the extracted project directory, run these PowerShell commands:

```powershell
Copy-Item backend/.env.example backend/.env
npm ci --prefix backend
npm ci --prefix frontend
py -3.11 -m venv python/.venv
python/.venv/Scripts/python.exe -m pip install -r python/requirements.txt
```

Edit `backend/.env` with your platform MongoDB URI, administrator credentials,
and separate strong JWT access, JWT refresh, and encryption secrets. Set
`AI_PROVIDER=local` and start the local inference service to enable LLM responses. Keep the same encryption key across restarts so stored connections
remain readable. Run `run_all.bat` after configuration.

| Service | Local address |
| --- | --- |
| React Studio | http://localhost:5173 |
| Node API and Swagger | http://localhost:8000/docs |
| Python NLP | http://127.0.0.1:8001 |

## Retrieval and generation

The Python NLP service supplies intent, lemmas and topic keywords. To install
the NLTK language resources after installing Python dependencies, run
`python/.venv/Scripts/python.exe python/nlp/nltk_setup.py` from the project root.

For project questions, the chat engine first tries a matching approved database
resource or API. For text retrieval it uses NLP terms to rank overlapping passages
from registered answer text, active project knowledge and eligible configured
website pages. It passes up to five selected passages to the configured LLM.
This is lexical RAG and requires no vector database. The response identifies
the evidence sources and provider. With the provider offline, retrieved evidence
can still be returned directly. The response field `nlp.pipeline` identifies
whether Python NLP or a backend fallback processed the question.

## Register a database-backed project

Enable direct database access. Enter a read-only connection and approved
resources. The registration workflow checks the first supplied resource before
saving the project. Additional resources can be configured under **Universal
data sources** in the dashboard.

```json
[
  {
    "name": "products",
    "source": "database",
    "table": "products",
    "fields": ["name", "qty", "price", "category"],
    "filters": ["name", "qty", "price"],
    "field_types": { "qty": "number", "price": "number" },
    "aliases": ["items", "inventory"]
  }
]
```

The chat route uses approved resources only. Use PostgreSQL, Supabase
(PostgreSQL connector), MySQL, SQL Server, SQLite, or MongoDB. Use a table
or view for SQL and a collection name in the same table field for MongoDB.
Set a schema explicitly if required. The defaults are public for PostgreSQL
and dbo for SQL Server. SQLite needs an absolute path on the API server.
The project database user should only have read access to resources intended
for every authorized chatbot user of that project.

Try “How many products?”, “list products qty = 2”, or “Product A stock irukka?”.
Name or stock lookups need an approved name filter or numeric stock filter,
respectively. Existing projects relying on discovery need explicit resources.

## Register a project without a database

Leave direct database access disabled. Enter optional **Project answer text**
during registration or add project knowledge in the dashboard afterwards.
For an upstream API, approve a read-only GET endpoint for the same project and
add an API resource under **Universal data sources**. Use aliases that match the
terms used in questions.

```json
[
  {
    "name": "reset_help",
    "source": "api",
    "endpoint_id": 2,
    "fields": ["text"],
    "aliases": ["password reset", "account recovery"]
  }
]
```

Replace the endpoint ID with the approved endpoint ID. The endpoint can return
plain text, an object, or an array. Plain text maps to the field named `text`.
For JSON, list only the fields that can be shared with the chat caller and the
configured AI provider. Parameterless same-origin GET endpoints are supported.

## Call the chat API

Send a project API key or JWT and a JSON body with `session_id` and
`question`. Read the `answer` field for display. The `source` field tells
you whether the answer came from a database, application API, or project text.

```powershell
$headers = @{ 'X-API-Key' = '<project API key>' }
$body = @{ session_id = 'demo'; question = 'How do I reset my password?' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/chat/SUPPORT_PORTAL -Headers $headers -ContentType application/json -Body $body
```

The NLP service helps match the question to resources. The configured LLM
writes the answer from retrieved evidence. If the LLM is unavailable after
successful retrieval, the API returns text from the approved records or
project content. General AI and explicit web requests are reported separately
from project data.

## Verify locally

```powershell
node tests/test_universal_core.js
node tests/test_universal_platform.js
node --test tests/test_chat_workflow.js
python/.venv/Scripts/python.exe -m pytest -q
npm run build --prefix frontend
```

## Light and dark themes, streaming, and PDF

Use the sun/moon button to switch themes. The studio remembers your choice in the same browser.

The authenticated chat stream returns the completed local model response; token-by-token generation is not implemented.

Use **Save as PDF** below a completed answer, choose **Save as PDF** as the destination
in the browser print dialog, and save the file. The print layout includes the project, source,
question, and answer, and follows the fonts available on your device.

## Answer exports

Image generation is unavailable in this text-only local model release.

In Chat workspace, use **Export answer** to download TXT, Markdown, or JSON.
CSV is available when the answer contains structured records.
For a PDF, choose PDF and use the browser's **Save as PDF** destination.

### If the sign-in page says the API is unavailable

Run `run_backend.bat` from the extracted project folder and read the backend console.
Make sure `backend/.env` exists, the dependencies install successfully, and the configured
MongoDB connection is reachable. Use **Retry** on the sign-in page after restarting the API.

## Animation design

The studio uses local Framer Motion adaptations of React Bits effects.
Animated Content transitions connect the authenticated screens, the Aurora-inspired
background responds to the selected color theme, and Spotlight Card highlights the
chat controls. The shared loader covers API checks, sign-in,
project loading, and chat preparation. Reduced-motion settings
disable the moving background and pointer-following effects.

Effect references:
- https://reactbits.dev/get-started/index
- https://reactbits.dev/animations/animated-content
- https://reactbits.dev/backgrounds/aurora
- https://reactbits.dev/components/spotlight-card

## Startup animation

The opening splash uses a short UI-only reveal and exits independently of backend
availability. Reduced motion skips the timed splash. Signed-out users see the landing
page and can select **Open workspace** or **Sign in**. The sign-in screen reports API
availability separately. The original orbital artwork and shared loading track
carry the same styling into both light and dark modes.
