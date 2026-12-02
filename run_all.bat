@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_chatbot.ps1" %*
exit /b %ERRORLEVEL%
