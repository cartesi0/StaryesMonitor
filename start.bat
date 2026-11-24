@echo off
setlocal
cd /d "%~dp0"
if not exist "monitor.py" (
  echo ERRORE: metti questo file BAT nella stessa cartella di monitor.py.
  pause
  exit /b 1
)
python -c "import json,sys,urllib.request; r=urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:8765/state',timeout=2); d=json.load(r); sys.exit(0 if isinstance(d,dict) and isinstance(d.get('connected'),bool) else 1)" >nul 2>&1
if not errorlevel 1 exit /b 0
python monitor.py --open
if errorlevel 1 pause
endlocal
