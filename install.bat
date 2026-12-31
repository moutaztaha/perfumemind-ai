@echo off
title PerfumeMind AI - Install Dependencies
color 0B

echo.
echo  ============================================================
echo   PerfumeMind AI - Installing All Dependencies
echo  ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    color 0C
    echo [ERROR] Node.js is not installed!
    echo         Download from: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/7] Installing API Server...
cd api-server
call npm install
call npx prisma generate
cd ..
echo   Done.
echo.

echo [2/7] Installing Frontend...
cd frontend
call npm install
cd ..
echo   Done.
echo.

echo [3/7] Installing Crawler Service...
cd crawler-service
call npm install
cd ..
echo   Done.
echo.

echo [4/7] Installing AI Analysis Service...
cd ai-analysis-service
call npm install
cd ..
echo   Done.
echo.

echo [5/7] Installing Image Service...
cd image-service
call npm install
cd ..
echo   Done.
echo.

echo [6/7] Installing Search Service...
cd search-service
call npm install
cd ..
echo   Done.
echo.

echo [7/7] Setting up environment...
if not exist ".env" (
    copy .env.local .env
    echo   Created .env from .env.local
    echo   IMPORTANT: Edit .env and add your NVIDIA_API_KEY
) else (
    echo   .env already exists
)

if not exist "storage\perfumes" mkdir "storage\perfumes"

echo.
echo  ============================================================
echo   Installation complete!
echo  ============================================================
echo.
echo   Next steps:
echo     1. Install PostgreSQL: https://www.postgresql.org/download/windows/
echo     2. Install Redis: https://github.com/tporadowski/redis/releases
echo     3. Install Elasticsearch: https://www.elastic.co/downloads/elasticsearch
echo     4. Install Neo4j: https://neo4j.com/download/ (optional)
echo     5. Edit .env with your database credentials and NVIDIA API key
echo     6. Run: setup-db.bat (to create database and run migrations)
echo     7. Run: start.bat (to start all services)
echo.
pause
