@echo off
setlocal
if not exist "%~dp0BLUEWATER-v1.exe" (
  echo Missing BLUEWATER-v1.exe. Extract the complete ZIP or rebuild the launcher as described in README.md.
  pause
  exit /b 1
)
if /I "%~1"=="--no-browser" (
  "%~dp0BLUEWATER-v1.exe" --no-browser
) else (
  "%~dp0BLUEWATER-v1.exe"
)
if errorlevel 1 (
  if /I not "%~1"=="--no-browser" pause
  exit /b 1
)
