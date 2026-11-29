@echo off
rem Starter GSM-R (udviklingsudgave, kræver Node installeret).
chcp 65001 >nul
cd /d "%~dp0"
title GSM-R
node src\server.js
pause
