@echo off
setlocal
cd /d "%~dp0"

set "PORT=8777"
set "HELPER=dist\AdjutantHelper.exe"

where bun >nul 2>nul
if errorlevel 1 (
  echo bun was not found on PATH.
  echo Install Bun, or open Freebuff Desktop once so its bun folder is on PATH.
  exit /b 1
)

call :isup
if not errorlevel 1 (
  echo Deck server is already running on port %PORT%.
  goto helper
)

echo Starting the deck server on port %PORT% ...
set "LOG=%TEMP%\adjutant-server.log"
start "Adjutant Server" /min cmd /c "bun src\index.ts --host 0.0.0.0 --port %PORT% > %LOG% 2>&1 < nul" >nul 2>&1
call :waitfor
if errorlevel 1 (
  echo The server did not start in time. See the log: %LOG%
  exit /b 1
)

:helper
if not exist "%HELPER%" (
  echo Building the helper window...
  call bun run build:companion
  if errorlevel 1 (
    echo Helper build failed. The web UI is still at http://127.0.0.1:%PORT%
    exit /b 1
  )
)
tasklist /FI "IMAGENAME eq AdjutantHelper.exe" 2>nul | findstr /I "AdjutantHelper.exe" >nul
if errorlevel 1 (
  start "" "%HELPER%" >nul 2>&1
  echo Helper window started.
) else (
  echo Helper window is already running.
)

echo.
echo Adjutant Deck is up: http://127.0.0.1:%PORT%
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /I "IPv4"') do for /f "tokens=1" %%b in ("%%a") do echo   Phone URL: http://%%b:%PORT%
exit /b 0

:isup
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
exit /b %errorlevel%

:waitfor
set /a tries=0
:waitloop
ping -n 2 127.0.0.1 >nul
call :isup
if not errorlevel 1 exit /b 0
set /a tries+=1
if %tries% lss 15 goto waitloop
exit /b 1
