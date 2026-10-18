@echo off
rem Beendet den Tunnel und den Enki-Container.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-enki.ps1" -Stop
echo.
pause
