@echo off
title PerfumeMind AI - Database Setup
color 0B

echo.
echo  ============================================================
echo   PerfumeMind AI - Database Setup
echo  ============================================================
echo.

:: ─── Check PostgreSQL ────────────────────────────────────────
echo [1/4] Checking PostgreSQL...

where psql >nul 2>nul
if %ERRORLEVEL% neq 0 (
    color 0C
    echo [ERROR] PostgreSQL is not installed or not in PATH!
    echo.
    echo   Download PostgreSQL from:
    echo   https://www.postgresql.org/download/windows/
    echo.
    echo   After installation, add to PATH:
    echo   C:\Program Files\PostgreSQL\16\bin
    echo.
    pause
    exit /b 1
)
echo   PostgreSQL found

:: ─── Create Database ─────────────────────────────────────────
echo [2/4] Creating database...

:: Read credentials from .env
set PG_USER=perfumemind
set PG_PASSWORD=perfumemind123
set PG_DB=perfumemind

if exist ".env" (
    for /f "tokens=1,2 delims==" %%a in (.env) do (
        if "%%a"=="PG_USER" set PG_USER=%%b
        if "%%a"=="PG_PASSWORD" set PG_PASSWORD=%%b
        if "%%a"=="PG_DB" set PG_DB=%%b
    )
)

:: Create user and database
echo   Creating user '%PG_USER%' and database '%PG_DB%'...
set PGPASSWORD=postgres

psql -U postgres -c "CREATE USER %PG_USER% WITH PASSWORD '%PG_PASSWORD%';" 2>nul
psql -U postgres -c "CREATE DATABASE %PG_DB% OWNER %PG_USER%;" 2>nul
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE %PG_DB% TO %PG_USER%;" 2>nul

echo   Database created (or already exists)

:: ─── Run Migrations ──────────────────────────────────────────
echo [3/4] Running Prisma migrations...
cd api-server

:: Set DATABASE_URL for local PostgreSQL
set DATABASE_URL=postgresql://%PG_USER%:%PG_PASSWORD%@localhost:5432/%PG_DB%?schema=public

call npx prisma migrate deploy
if %ERRORLEVEL% neq 0 (
    echo   No existing migrations, creating initial...
    call npx prisma migrate dev --name init
)
call npx prisma generate
cd ..
echo   Migrations complete

:: ─── Seed Database ───────────────────────────────────────────
echo [4/4] Seeding database with sample data...
cd api-server
set DATABASE_URL=postgresql://%PG_USER%:%PG_PASSWORD%@localhost:5432/%PG_DB%?schema=public
call npx prisma db seed
cd ..
echo   Seed data loaded

echo.
echo  ============================================================
echo   Database setup complete!
echo  ============================================================
echo.
echo   Database: %PG_DB%
echo   User:     %PG_USER%
echo   Host:     localhost:5432
echo.
echo   You can now run: start.bat
echo.
pause
