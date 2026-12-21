@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 20 or newer from https://nodejs.org/ to host Adventure Frame.
  pause
  exit /b 1
)
node server/index.mjs %*
if errorlevel 1 pause
