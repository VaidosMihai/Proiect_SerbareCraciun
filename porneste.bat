@echo off
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Eroare: Node.js nu este instalat sau nu se afla in PATH.
  echo Poti totusi deschide index.html in browser si folosi butonul "Alege folderul Melodii".
  pause
  exit /b 1
)

echo Pornesc aplicatia Serbare de Craciun pe http://127.0.0.1:3005 ...
start "" "http://127.0.0.1:3005"
node server.js
pause
