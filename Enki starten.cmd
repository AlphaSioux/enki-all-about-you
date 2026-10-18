@echo off
rem Startet Docker, den Enki-Server und den Tunnel. Doppelklick genuegt.
rem Mit "Enki starten.cmd -Build" wird das Image vorher neu gebaut.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-enki.ps1" %*
echo.
pause
