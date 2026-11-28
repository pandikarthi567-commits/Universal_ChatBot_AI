# Local AI only
The provider manager always uses http://127.0.0.1:8002, even if old provider environment variables remain. Remove obsolete provider variables from your private backend/.env; retain database, JWT, encryption and admin settings. AI_PROVIDER=local and LOCAL_LLM_TIMEOUT_MS=180000 are the only AI settings in the example.

From the project root on Windows, create the Python environment and set up the existing default model:

```bat
python -m venv python\.venv
python\.venv\Scripts\python.exe -m pip install -r python\requirements.txt -r python\requirements-local.txt
python\.venv\Scripts\python.exe python\download_model.py --output models\Qwen2.5-1.5B-Instruct
npm ci --prefix backend
npm ci --prefix frontend
run_all.bat
```

Set `LOCAL_MODEL_PATH` before launching to use an existing model directory on another drive. The launcher runs NLP/NLTK on 8001 and the Transformers/PyTorch runtime on 8002. Model weights load when the first eligible request needs generation. AI Models reports service reachability, installed library versions, and whether a model is loaded.

Chat uses NLP to route requests. Project knowledge retrieval provides context when an exact live result is unavailable. The LLM generates eligible answers from that context. Exact database counts can be returned directly.


External image generation and live web search are removed/disabled. Registered project APIs and databases remain available; their credentials are separate from AI provider credentials. Existing MongoDB records are not migrated or deleted. Local text output is delivered as a complete chunk, not token streaming.
