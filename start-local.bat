@echo off
setlocal
title BAGWIS local preview
cd /d "%~dp0"
set "PORT=8000"
set "URL=http://localhost:%PORT%/"

rem --- 1. Already running? Open it only if the response is BAGWIS. ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%' -TimeoutSec 2; if ($r.Content -match 'BAGWIS') { exit 0 } else { exit 2 } } catch { exit 1 }"
if "%errorlevel%"=="0" goto :open
if "%errorlevel%"=="2" goto :busy

rem --- 2. Local key check (warning only; the page shows full diagnostics). ---
if not exist "js\config.local.js" (
  echo.
  echo WARNING: js\config.local.js was not found.
  echo Copy js\config.local.example.js to js\config.local.js and add the
  echo CARTO key that is restricted to localhost and 127.0.0.1.
  echo Without it, the local server falls back to the production key,
  echo which CARTO rejects on localhost.
  echo.
)

rem --- 3. Find Python 3. ---
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY goto :nopython

rem --- 4. Start a static server for this folder, wait for it, then open the browser. ---
start "BAGWIS local server - close this window to stop" /min cmd /c "%PY% -m http.server %PORT%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%' -TimeoutSec 1; if ($r.StatusCode -eq 200 -and $r.Content -match 'BAGWIS') { exit 0 } } catch {}; Start-Sleep -Milliseconds 250 }; exit 1"
if errorlevel 1 goto :failed
goto :open

:open
start "" "%URL%"
exit /b 0

:busy
echo.
echo Port %PORT% is already in use by something that is not BAGWIS.
echo Close that program, or change PORT in this file, then try again.
echo.
pause
exit /b 1

:nopython
echo.
echo Python 3 was not found on this computer.
echo Install Python 3, or serve this BAGWIS folder with any static web server
echo and open %URL% - do not open index.html directly from disk.
echo.
pause
exit /b 1

:failed
echo.
echo The local BAGWIS server did not start on port %PORT%.
echo Check whether Python works by running:  %PY% --version
echo.
pause
exit /b 1