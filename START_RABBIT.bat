@echo off
title Rabbit - Reading Habit Activity (Labschool Cibubur)
cd /d "%~dp0"
echo Starting Rabbit Reading Journal...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
node server.js
pause
