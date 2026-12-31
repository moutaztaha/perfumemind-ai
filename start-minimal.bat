@echo off
title PerfumeMind AI - Minimal Start (Frontend + API only)
color 0B

echo.
echo  ============================================================
echo   PerfumeMind AI - Minimal Start
echo   (Frontend + API Server only)
echo  ============================================================
echo.

:: Check Node.js
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    color 0C
    echo [ERROR] Node.js is not installed!
    pause
    exit /b 1
)

:: Load .env
if not exist ".env" (
    if exist ".env.local" (
        copy .env.local .env >nul
    ) else (
        echo [ERROR] No .env file found!
        pause
        exit /b 1
    )
)

:: Install if needed
if not exist "api-server\node_modules" (
    echo Installing API Server...
    cd api-server
    call npm install
    call npx prisma generate
    cd ..
)

if not exist "frontend\node_modules" (
    echo Installing Frontend...
    cd frontend
    call npm install
    cd ..
)

:: Start API Server
echo Starting API Server on port 4000...
start "PerfumeMind - API Server" /min cmd /c "cd /d %~dp0api-server && set NODE_ENV=development && set DATABASE_URL=postgresql://perfumemind:perfumemind123@localhost:5432/perfumemind && npm run start:dev"
timeout /t 8 /nobreak >nul

:: Start Frontend
echo Starting Frontend on port 3000...
start "PerfumeMind - Frontend" /min cmd /c "cd /d %~dp0frontend && set NODE_ENV=development && set NEXT_PUBLIC_API_URL=http://localhost:4000 && npm run dev"
timeout /t 5 /nobreak >nul

echo.
echo  ============================================================
echo.
echo   Frontend:     http://localhost:3000
echo   API Server:   http://localhost:4000/api
echo.
echo   NOTE: This is minimal mode. For full features, run start.bat
echo   which also starts crawler, AI, image, and search services.
echo.
echo  ============================================================
echo.
echo   Press any key to open in browser...
pause >nul
start http://localhost:3000
