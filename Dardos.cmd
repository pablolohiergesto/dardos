@echo off
title Dardos
cd /d "%~dp0"
where node >nul 2>nul || set "PATH=%ProgramFiles%\nodejs;%PATH%"
if not exist dist call npm run build
node scripts\launch.mjs
if errorlevel 1 pause
