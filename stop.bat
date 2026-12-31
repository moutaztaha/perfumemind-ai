@echo off
title PerfumeMind AI - Stopping Services
color 0E
cd /d "%~dp0"

echo.
echo  ============================================================
echo   PerfumeMind AI - Stopping All Services
echo  ============================================================
echo.

:: Kill processes on all PerfumeMind ports
echo   Stopping Frontend (port 3000)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3001" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping API Server (port 4000)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4000" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping Crawler Service (port 4001)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4001" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping AI Analysis Service (port 4002)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4002" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping Image Service (port 4003)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4003" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping Search Service (port 4004)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4004" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

echo   Stopping Redis (port 6379)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":6379" ^| findstr "LISTENING" 2^>nul') do taskkill /PID %%a /F >nul 2>nul

:: Kill any windows with PerfumeMind in the title
taskkill /FI "WINDOWTITLE eq PerfumeMind*" /F >nul 2>nul

echo.
echo  [OK] All PerfumeMind services stopped.
echo.
pause
