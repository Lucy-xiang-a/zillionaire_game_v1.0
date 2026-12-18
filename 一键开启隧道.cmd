@echo off
setlocal
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS and reopen this window.
  pause
  exit /b 1
)
node "%~dp0scripts\start-tunnel.mjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
