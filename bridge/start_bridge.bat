@echo off
echo Starting ESP32 PC Bridge...
echo Press GPIO7 button to open weather. Close this window to stop.
echo.
node out/standalone-mcp.js
pause
