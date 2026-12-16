@echo off
setlocal
cd /d "%~dp0"
if not defined PORT set "PORT=4521"
where node >nul 2>nul
if errorlevel 1 goto :missing
node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/tenno/status',{signal:AbortSignal.timeout(1200)}).then(r=>r.json()).then(s=>process.exit(s.version==='ev-1'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:%PORT%/"
  exit /b 0
)
if not exist node_modules\@electric-sql\pglite\package.json (
  call npm.cmd install
  if errorlevel 1 goto :failed
)
if not exist dist\index.html (
  call npm.cmd run build
  if errorlevel 1 goto :failed
)
node server/main.ts --open
if errorlevel 1 goto :failed
exit /b 0
:missing
echo Node.js 22.18 or later is required.
:failed
echo Tenno OS could not start. See the error above.
pause
exit /b 1
