@echo off
title Otomax Monitor
echo ============================
echo   MENJALANKAN OTOMAX MONITOR
echo ============================

:: Arahkan ke folder script
cd /d %~dp0

:: Jalankan app.js
node app.js

echo.
echo Aplikasi telah berhenti.
pause
