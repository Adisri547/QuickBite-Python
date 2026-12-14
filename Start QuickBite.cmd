@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    py -3 -m venv .venv
    if errorlevel 1 goto :failed
)
".venv\Scripts\python.exe" -c "import fastapi, uvicorn, pymongo, python_multipart" >nul 2>&1
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 goto :failed
)
if not exist "frontend\dist\index.html" (
    call npm.cmd --prefix frontend ci
    if errorlevel 1 goto :failed
    call npm.cmd --prefix frontend run build
    if errorlevel 1 goto :failed
)
".venv\Scripts\python.exe" run.py --open %*
if errorlevel 1 goto :failed
exit /b 0
:failed
echo.
echo QuickBite could not start. See the message above.
pause
exit /b 1
