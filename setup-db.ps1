# ============================================================
# PerfumeMind AI - Database Setup Script
# ============================================================
# Creates the database and runs migrations
# ============================================================

param(
    [switch]$CreateDb,    # Create the database
    [switch]$Migrate,     # Run migrations
    [switch]$Seed,        # Seed the database
    [switch]$Full         # Full setup (create + migrate + seed)
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  PerfumeMind AI - Database Setup" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Load environment variables
$envFile = Join-Path $ProjectRoot ".env"
if (-not (Test-Path $envFile)) {
    Write-Host "[ERROR] .env file not found!" -ForegroundColor Red
    Write-Host "Please copy .env.example to .env and configure your database connection." -ForegroundColor Yellow
    exit 1
}

# Parse .env file
Get-Content $envFile | ForEach-Object {
    if ($_ -match "^([^#][^=]+)=(.*)$") {
        $name = $matches[1].Trim()
        $value = $matches[2].Trim()
        if ($value -match '^"(.*)"$') { $value = $matches[1] }
        [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }
}

$dbName = $env:PG_DB ?? "perfumemind"
$dbUser = $env:PG_USER ?? "postgres"
$dbPassword = $env:PG_PASSWORD ?? "postgres"

if ($Full) {
    $CreateDb = $true
    $Migrate = $true
    $Seed = $true
}

if (-not $CreateDb -and -not $Migrate -and -not $Seed) {
    Write-Host "Usage:" -ForegroundColor Yellow
    Write-Host "  .\setup-db.ps1 -CreateDb   # Create database"
    Write-Host "  .\setup-db.ps1 -Migrate    # Run migrations"
    Write-Host "  .\setup-db.ps1 -Seed       # Seed data"
    Write-Host "  .\setup-db.ps1 -Full       # Complete setup"
    exit 0
}

# Create database
if ($CreateDb) {
    Write-Host "[1/3] Creating database '$dbName'..." -ForegroundColor Yellow
    
    # Check if psql is available
    $psqlAvailable = $false
    try {
        $null = psql --version 2>$null
        $psqlAvailable = $true
    } catch {}
    
    if ($psqlAvailable) {
        # Check if database exists
        $result = psql -U $dbUser -lqt 2>$null | Out-String
        if ($result -match $dbName) {
            Write-Host "  Database '$dbName' already exists" -ForegroundColor Green
        } else {
            psql -U $dbUser -c "CREATE DATABASE $dbName;" 2>$null
            if ($LASTEXITCODE -eq 0) {
                Write-Host "  Database '$dbName' created" -ForegroundColor Green
            } else {
                Write-Host "  Could not create database. It may already exist or you need to create it manually." -ForegroundColor Yellow
            }
        }
    } else {
        Write-Host "  psql not in PATH. Please create database manually:" -ForegroundColor Yellow
        Write-Host "  1. Open pgAdmin or psql"
        Write-Host "  2. Create database: CREATE DATABASE $dbName;"
        Write-Host "  3. Re-run: .\setup-db.ps1 -Migrate"
        
        $continue = Read-Host "Press Enter after creating the database, or 'q' to quit"
        if ($continue -eq 'q') { exit 0 }
    }
}

# Run migrations
if ($Migrate) {
    Write-Host "[2/3] Running database migrations..." -ForegroundColor Yellow
    
    $apiPath = Join-Path $ProjectRoot "api-server"
    Push-Location $apiPath
    
    # Generate Prisma client
    Write-Host "  Generating Prisma client..." -ForegroundColor DarkGray
    npx prisma generate
    
    # Run migrations
    Write-Host "  Running migrations..." -ForegroundColor DarkGray
    npx prisma migrate deploy
    
    Pop-Location
    Write-Host "  Migrations complete" -ForegroundColor Green
}

# Seed database
if ($Seed) {
    Write-Host "[3/3] Seeding database..." -ForegroundColor Yellow
    
    $apiPath = Join-Path $ProjectRoot "api-server"
    Push-Location $apiPath
    
    npx prisma db seed
    
    Pop-Location
    Write-Host "  Seed complete" -ForegroundColor Green
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  Database setup complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green
