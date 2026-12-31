# ============================================================
# PerfumeMind AI - Simple Startup Script (No Docker required)
# ============================================================
# Starts API server and Frontend using your existing PostgreSQL
# ============================================================

param(
    [switch]$Install,     # Install dependencies
    [switch]$ApiOnly,     # Only start API
    [switch]$FrontendOnly,# Only start Frontend
    [switch]$Stop         # Stop services
)

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Stop-Services {
    Write-Host "`nStopping services..." -ForegroundColor Yellow
    
    # Kill processes on service ports
    $ports = @(4000, 3000)
    foreach ($port in $ports) {
        try {
            $conn = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
            if ($conn) {
                $pids = $conn.OwningProcess | Select-Object -Unique
                foreach ($pid in $pids) {
                    Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
                    Write-Host "  Stopped process on port $port (PID: $pid)" -ForegroundColor Green
                }
            }
        } catch {}
    }
    exit 0
}

if ($Stop) { Stop-Services }

# Check prerequisites
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  PerfumeMind AI - Starting Services" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Check Node.js
try {
    $nodeVersion = node --version
    Write-Host "[OK] Node.js $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Node.js not installed!" -ForegroundColor Red
    Write-Host "Download from: https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# Check .env
$envFile = Join-Path $ProjectRoot ".env"
if (-not (Test-Path $envFile)) {
    Write-Host "[WARN] .env not found, creating from .env.example" -ForegroundColor Yellow
    Copy-Item (Join-Path $ProjectRoot ".env.example") $envFile
    Write-Host "Please edit .env with your database credentials and re-run." -ForegroundColor Yellow
    exit 1
}

# Load environment
Get-Content $envFile | ForEach-Object {
    if ($_ -match "^([^#][^=]+)=(.*)$") {
        $name = $matches[1].Trim()
        $value = $matches[2].Trim()
        if ($value -match '^"(.*)"$') { $value = $matches[1] }
        [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }
}

# Install dependencies
if ($Install) {
    Write-Host "`nInstalling dependencies..." -ForegroundColor Yellow
    
    $services = @("api-server", "frontend")
    
    foreach ($service in $services) {
        $path = Join-Path $ProjectRoot $service
        if (Test-Path $path) {
            Write-Host "  Installing $service..." -ForegroundColor DarkGray
            Push-Location $path
            npm install
            if ($service -eq "api-server") {
                npx prisma generate 2>$null
            }
            Pop-Location
        }
    }
    
    Write-Host "[OK] Dependencies installed" -ForegroundColor Green
    exit 0
}

# Check PostgreSQL
Write-Host "`nChecking PostgreSQL..." -ForegroundColor Yellow
$pg = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq "Running" }
if ($pg) {
    Write-Host "[OK] PostgreSQL is running" -ForegroundColor Green
} else {
    Write-Host "[ERROR] PostgreSQL is not running!" -ForegroundColor Red
    Write-Host "Please start PostgreSQL service and try again." -ForegroundColor Yellow
    exit 1
}

# Check if database exists and has tables
Write-Host "Checking database..." -ForegroundColor Yellow
$apiPath = Join-Path $ProjectRoot "api-server"
Push-Location $apiPath
$migrationStatus = npx prisma migrate status 2>&1
Pop-Location

if ($migrationStatus -match "Database schema is not up to date" -or $migrationStatus -match "Migration") {
    Write-Host "[WARN] Database needs setup. Run: .\setup-db.ps1 -Full" -ForegroundColor Yellow
}

# Start API Server
if ($ApiOnly -or (-not $FrontendOnly)) {
    Write-Host "`nStarting API Server on port 4000..." -ForegroundColor Yellow
    
    $apiPath = Join-Path $ProjectRoot "api-server"
    Push-Location $apiPath
    
    # Start in new window
    Start-Process -FilePath "powershell" -ArgumentList "-NoExit", "-Command", "cd '$apiPath'; npm run start:dev" -WindowStyle Normal
    
    Pop-Location
    Write-Host "[OK] API Server starting..." -ForegroundColor Green
    
    Start-Sleep -Seconds 5
}

# Start Frontend
if ($FrontendOnly -or (-not $ApiOnly)) {
    Write-Host "`nStarting Frontend on port 3000..." -ForegroundColor Yellow
    
    $frontendPath = Join-Path $ProjectRoot "frontend"
    
    # Start in new window
    Start-Process -FilePath "powershell" -ArgumentList "-NoExit", "-Command", "cd '$frontendPath'; npm run dev" -WindowStyle Normal
    
    Write-Host "[OK] Frontend starting..." -ForegroundColor Green
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  Services Starting!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green

Write-Host "  Frontend:     http://localhost:3000" -ForegroundColor Cyan
Write-Host "  API Server:   http://localhost:4000/api" -ForegroundColor Cyan
Write-Host "  Health Check: http://localhost:4000/api/health" -ForegroundColor Cyan
Write-Host ""
Write-Host "  To stop: Close the terminal windows or run: .\start.ps1 -Stop" -ForegroundColor Yellow
Write-Host ""
