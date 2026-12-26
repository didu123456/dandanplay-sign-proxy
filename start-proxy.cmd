@echo off
cd /d "%~dp0"
node "%~dp0proxy.mjs" %*
if errorlevel 1 pause
