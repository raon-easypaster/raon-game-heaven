@echo off
chcp 65001 >nul
title Raon Game Heaven
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is not installed on this computer.
  echo   1^) Download the "Windows Installer (.msi)" from the page that opens, and install it.
  echo   2^) Then double-click Start.bat again.
  echo.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

if not exist node_modules (
  echo First run: installing parts...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Install failed. Check the internet and try again.
    pause
    exit /b 1
  )
)

netstat -ano | findstr /r /c:":4800 .*LISTENING" >nul
if not errorlevel 1 (
  echo Already running. Opening the main screen.
  start "" "http://localhost:4800/"
  exit /b 0
)

if not exist data mkdir data
echo.
echo   ==============================================
echo    Raon Game Heaven is running.
echo    Keep this window open while you play.
echo    To stop the game, close this window.
echo   ==============================================
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:4800/"
rem exit code 75 = restart after an automatic update
set RAON_LAUNCHER_LOOP=1
:run
node server.js
if "%errorlevel%"=="75" (
  echo   Updated. Restarting with the new version...
  goto run
)
echo.
echo The game server stopped.
pause
