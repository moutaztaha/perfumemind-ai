@echo off
title PerfumeMind AI
color 0B
cd /d %~dp0

echo.
echo  ============================================================
echo   PerfumeMind AI - Starting
echo  ============================================================
echo.

echo [1/7] Killing processes on used ports...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3001 " ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4002 " ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>nul
timeout /t 3 /nobreak >nul
echo   Done.

echo [2/7] Checking Node.js...
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo   ERROR: Node.js not installed
    pause
    exit /b 1
)
echo   OK

echo [3/7] Starting Redis...
netstat -ano | findstr ":6379 " | findstr "LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 goto redis_ok
if exist C:\tools\Redis\redis-server.exe (
    start "PerfumeMind - Redis" /min C:\tools\Redis\redis-server.exe
    timeout /t 2 /nobreak >nul
    echo   Redis started.
    goto redis_ok
)
echo   Redis not found - skipping
:redis_ok

echo [4/7] Setting up environment...
if not exist frontend\.env.local echo NEXT_PUBLIC_API_URL=http://localhost:4000/api> frontend\.env.local
if not exist storage\perfumes mkdir storage\perfumes
echo   Done.

echo [5/7] Installing dependencies...
cd /d %~dp0api-server
call npm install --silent >nul 2>nul
call npx prisma generate >nul 2>nul
cd /d %~dp0frontend
call npm install --silent >nul 2>nul
cd /d %~dp0ai-analysis-service
call npm install --silent >nul 2>nul
cd /d %~dp0
echo   Done.

echo [6/7] Running migrations...
cd /d %~dp0api-server
call npx prisma migrate deploy >nul 2>nul
cd /d %~dp0
echo   Done.

echo [7/7] Starting services...

echo   Clearing frontend cache...
rmdir /s /q "%~dp0frontend\.next" >nul 2>nul

echo   Starting API Server on port 4000...
start "PerfumeMind - API" /min cmd /k "cd /d %~dp0api-server && npm run start:dev"
timeout /t 8 /nobreak >nul

echo   Starting AI Analysis on port 4002...
start "PerfumeMind - AI" /min cmd /k "cd /d %~dp0ai-analysis-service && npm run start:dev"
timeout /t 5 /nobreak >nul

echo   Starting Frontend on port 3000...
start "PerfumeMind - Web" /min cmd /k "cd /d %~dp0frontend && npm run dev"
timeout /t 5 /nobreak >nul

echo.
color 0A
echo  ============================================================
echo   All services running!
echo   Frontend:    http://localhost:3000
echo   API:         http://localhost:4000/api
echo   Admin:       http://localhost:3000/admin
echo  ============================================================
echo.
echo   Press any key to open browser...
pause >nul
start http://localhost:3000
