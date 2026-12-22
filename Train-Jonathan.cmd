@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto setup
if not exist "node_modules\.bin\vite.cmd" goto setup
".venv\Scripts\python.exe" -m chess_ml_baseline.auto %*
if errorlevel 1 goto failed
echo Training round finished. See runs\auto for the results.
pause
exit /b 0
:setup
echo Complete the Node and Python setup in docs\SETUP.md first.
:failed
pause
exit /b 1
