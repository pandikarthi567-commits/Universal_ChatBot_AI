@echo off
setlocal
cd /d "%~dp0backend"

echo ==================================================
echo  Universal Chatbot API - Node.js Backend
echo  Port: 8000 ^| Database: MongoDB Atlas
echo ==================================================

if not exist ".env" (
    echo [ERROR] backend\.env is missing. Copy backend\.env.example to backend\.env and configure MongoDB and the authentication secrets.
    exit /b 1
)

if not exist "node_modules" (
    echo Installing backend dependencies...
    call npm ci
    if errorlevel 1 exit /b 1
)

call npm start

