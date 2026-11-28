@echo off
setlocal
cd /d "%~dp0python"

set "PY_EXE="
if exist ".venv\Scripts\python.exe" set "PY_EXE=.venv\Scripts\python.exe"
if not defined PY_EXE if exist "..\.venv\Scripts\python.exe" set "PY_EXE=..\.venv\Scripts\python.exe"
if not defined PY_EXE set "PY_EXE=python"

if not defined LOCAL_MODEL_PATH set "LOCAL_MODEL_PATH=%~dp0models\Qwen2.5-1.5B-Instruct"
if not exist "%LOCAL_MODEL_PATH%\config.json" (
    echo [ERROR] Local model files missing at "%LOCAL_MODEL_PATH%".
    echo See LOCAL_AI_ONLY.md for model setup, or set LOCAL_MODEL_PATH to your existing model.
    exit /b 1
)

"%PY_EXE%" -c "import torch, transformers, uvicorn"
if errorlevel 1 (
    echo [ERROR] Install the dependencies from python\requirements.txt and python\requirements-local.txt in the selected Python environment.
    exit /b 1
)

set "HF_HUB_OFFLINE=1"
set "TRANSFORMERS_OFFLINE=1"
echo Starting the local LLM service on http://127.0.0.1:8002 ...
"%PY_EXE%" -m uvicorn local_llm:app --host 127.0.0.1 --port 8002
