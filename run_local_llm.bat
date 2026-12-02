@echo off
setlocal
cd /d "%~dp0python"

set "PY_EXE=python"
if exist "..\.venv\Scripts\python.exe" set "PY_EXE=..\.venv\Scripts\python.exe"
if exist ".venv\Scripts\python.exe" set "PY_EXE=.venv\Scripts\python.exe"

set "HF_HUB_OFFLINE=1"
set "TRANSFORMERS_OFFLINE=1"
set "LOCAL_LLM_WARMUP=1"
if /i "%~1"=="--check" goto check

if not defined LOCAL_MODEL_PATH (
    echo Set LOCAL_MODEL_PATH to the local model checkpoint directory.
    exit /b 1
)
if not exist "%LOCAL_MODEL_PATH%\config.json" (
    echo The local model checkpoint directory must contain config.json.
    exit /b 1
)
"%PY_EXE%" -c "import torch, transformers, safetensors"
if errorlevel 1 (
    echo Install python\requirements-local.txt using the selected Python interpreter.
    exit /b 1
)
"%PY_EXE%" -m uvicorn local_llm:app --host 127.0.0.1 --port 8002
exit /b %ERRORLEVEL%

:check
"%PY_EXE%" -m local_llm
exit /b %ERRORLEVEL%
