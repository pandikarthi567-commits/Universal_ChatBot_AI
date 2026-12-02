# Local AI only
The provider manager always uses http://127.0.0.1:8002, even if old provider environment variables remain. Remove obsolete provider variables from your private backend/.env; retain database, JWT, encryption and admin settings. AI_PROVIDER=local and LOCAL_LLM_TIMEOUT_MS=180000 are the only AI settings in the example.

From project root: npm ci --prefix backend; npm ci --prefix frontend. In python, install requirements.txt and requirements-local.txt. Download weights once: python download_model.py --model Qwen/Qwen2.5-1.5B-Instruct --output C:\Models\Qwen2.5-1.5B-Instruct. Set LOCAL_MODEL_PATH to that directory and HF_HUB_OFFLINE=1 and TRANSFORMERS_OFFLINE=1; run python -m uvicorn local_llm:app --host 127.0.0.1 --port 8002. Run NLP on 8001 and backend/frontend as before. No model weights included.

External image generation and live web search are removed/disabled. Registered project APIs and databases remain available; their credentials are separate from AI provider credentials. Existing MongoDB records are not migrated or deleted. Local text output is delivered as a complete chunk, not token streaming.

Chat uses NLP on `127.0.0.1:8001` and generation on `127.0.0.1:8002`, with proxies and redirects disabled. Provision NLTK data in advance by running `python -m nlp.nltk_setup` from the `python` directory. The NLP service checks local data at startup.

Approve read-only database resources per application. The chatbot renders matching rows and counts directly from the selected database. It uses approved APIs and project documentation for other project questions, and the offline model for general knowledge. A question that explicitly targets another registered project is rejected before retrieval.
