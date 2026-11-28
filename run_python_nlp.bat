@echo off
setlocal
cd /d "%~dp0python"

echo ==================================================
echo  Universal Chatbot - Python NLP Microservice
echo  Port: 8001 ^| Zero Database Connection
echo ==================================================

set "PY_EXE="
if exist ".venv\Scripts\python.exe" (
    set "PY_EXE=.venv\Scripts\python.exe"
    set "UVICORN_EXE=.venv\Scripts\uvicorn.exe"
) else if exist "..\.venv\Scripts\python.exe" (
    set "PY_EXE=..\.venv\Scripts\python.exe"
    set "UVICORN_EXE=..\.venv\Scripts\uvicorn.exe"
) else (
    echo [ERROR] Python virtual environment missing in python\.venv or .venv.
    echo Please run: python -m venv python\.venv ^&^& python\.venv\Scripts\pip install -r python\requirements.txt
    exit /b 1
)

echo Starting FastAPI Uvicorn on http://127.0.0.1:8001 ...
"%UVICORN_EXE%" main:app --reload --host 127.0.0.1 --port 8001
