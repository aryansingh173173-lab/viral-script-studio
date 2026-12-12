@echo off
setlocal
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Viral Script Studio requires Node.js 18 or newer. Download it from https://nodejs.org/
  pause
  popd
  exit /b 1
)
node.exe server.js --open
if errorlevel 1 pause
popd
