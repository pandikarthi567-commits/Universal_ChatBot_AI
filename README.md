---
title: Universal Chatbot NLP
sdk: docker
app_port: 7860
---

# Universal Project-Aware Chatbot

A shared chatbot for registered applications. Connect each application's database, approved read-only API endpoints, or documentation. The backend checks access to the selected project and uses OpenAI to write text answers from retrieved evidence or generate images from a prompt.

## Chat workflow

```mermaid
flowchart TD
    A["Select an application and enter a prompt"] --> B["Express checks project access"]
    B --> C{"Chat action"}
    C -->|Send| D["Interpret question and look up project evidence"]
    D --> E{"Evidence available?"}
    E -->|Yes| F["OpenAI Responses API writes a grounded answer"]
    E -->|"General question"| G["OpenAI Responses API writes a general answer"]
    E -->|"Project data unavailable"| H["Report unavailable or missing results"]
    C -->|"Generate Image"| I["OpenAI Images API creates a PNG"]
    F --> J["Show answer and source in chat"]
    G --> J
    H --> J
    I --> K["Show downloadable image in chat"]
```

## Quick start on Windows

Install Node.js 20+, Python 3.11, and configure a reachable MongoDB instance. From the repository root:

```powershell
Copy-Item backend/.env.example backend/.env
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
python -m pip install -r python/requirements.txt
```

If `backend/.env` already exists, edit that file directly. Set the MongoDB connection, JWT and encryption secrets, bootstrap admin credentials if needed, and your OpenAI configuration.

```dotenv
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.5
OPENAI_IMAGE_MODEL=gpt-image-2.5-flare
```

Put the real OpenAI key only in the private backend environment. Confirm that your OpenAI API project has access to the selected models. From the repository root, start the application with `.un_all.bat`. The launcher starts Express and the separate Python NLP service. Open the URL it prints, normally `http://127.0.0.1:8000`. Swagger is available at `/docs`.

## Connect an application

1. Register the application and configure its sources in the project workspace.
2. For database resources, configure the exposed fields and filters and use a read-only database account. For API resources, approve the supported read-only endpoints. For documentation, add project knowledge.
3. Select the registered application in chat. Use **Send** for an answer or **Generate Image** for a downloadable PNG.
4. Application clients can call `POST /api/chat/:projectCode`. Include a `session_id` and `question`. Set `mode` to `image` for an image request.

The text generation request may include selected project evidence. Review which fields and documents your application makes available before enabling cloud generation.

## Documentation

- [Project onboarding and operating workflow](PROJECT_WORKFLOW.md)
- [Architecture, configuration, API contracts, and troubleshooting](PROJECT_DOCUMENTATION.md)
- [Backend environment example](backend/.env.example)

## Verify

```powershell
node --test tests/test_chat_workflow.js tests/test_rag_retrieval.js tests/test_swagger_projects.js tests/test_universal_core.js tests/test_universal_platform.js
python -m pytest -q
npm.cmd run build --prefix frontend
```

The workflow tests mock OpenAI. With your own configured key, verify a general answer, an application-specific answer against its source, and an image download.
