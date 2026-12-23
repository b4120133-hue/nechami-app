@echo off
rem Opens the local demo. Nothing is uploaded and nothing is saved.
cd /d "%~dp0"
call npm run demo
pause
