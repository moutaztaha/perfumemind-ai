# PerfumeMind AI - Local Development Guide

This guide explains how to run PerfumeMind AI locally without using Docker Compose for the application services.

## Prerequisites

1. **Node.js 20+** - [Download](https://nodejs.org/)
2. **Docker Desktop** - For running infrastructure services (PostgreSQL, Redis, Elasticsearch, Neo4j)
   - [Download Docker Desktop](https://www.docker.com/products/docker-desktop/)

## Quick Start

### Step 1: Start Infrastructure Services

Open PowerShell and run:

```powershell
.\start-infra.ps1
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379
- Elasticsearch on port 9200
- Neo4j on port 7474 (browser) and 7687 (bolt)

### Step 2: Configure Environment

Copy the example environment file:

```powershell
copy .env.local .env
```

Edit `.env` and add your NVIDIA API key (required for AI features):
```
NVIDIA_API_KEY=your_api_key_here
```

Get your API key from: https://build.nvidia.com/

### Step 3: Install Dependencies

```powershell
.\start-local.ps1 -Install
```

### Step 4: Initialize Database

```powershell
cd api-server
npx prisma migrate deploy
npx prisma db seed
cd ..
```

### Step 5: Start Application Services

```powershell
.\start-local.ps1
```

## Service URLs

| Service | URL | Description |
|---------|-----|-------------|
| Frontend | http://localhost:3000 | Next.js web application |
| API Server | http://localhost:4000/api | REST API |
| Health Check | http://localhost:4000/api/health | Service health status |
| Neo4j Browser | http://localhost:7474 | Graph database UI |
| Elasticsearch | http://localhost:9200 | Search engine API |

## Available Scripts

### start-infra.ps1

Manages infrastructure services via Docker:

```powershell
.\start-infra.ps1          # Start all infrastructure services
.\start-infra.ps1 -Status  # Check service status
.\start-infra.ps1 -Stop    # Stop all services
.\start-infra.ps1 -Reset   # Delete all data and reset
```

### start-local.ps1

Manages application services:

```powershell
.\start-local.ps1 -Install      # Install dependencies for all services
.\start-local.ps1               # Start all services
.\start-local.ps1 -ApiOnly      # Start only API server
.\start-local.ps1 -FrontendOnly # Start only frontend
.\start-local.ps1 -Stop         # Stop all services
```

## Manual Service Startup

If you prefer to start services manually for debugging:

### API Server
```powershell
cd api-server
npm run start:dev
```

### Frontend
```powershell
cd frontend
npm run dev
```

### Crawler Service
```powershell
cd crawler-service
npm run start:dev
```

### AI Analysis Service
```powershell
cd ai-analysis-service
npm run start:dev
```

### Image Service
```powershell
cd image-service
npm run start:dev
```

### Search Service
```powershell
cd search-service
npm run start:dev
```

## Troubleshooting

### Port Already in Use

Check what's using the port:
```powershell
netstat -ano | findstr :4000
```

Kill the process:
```powershell
taskkill /PID <process_id> /F
```

### Database Connection Failed

1. Ensure PostgreSQL is running: `.\start-infra.ps1 -Status`
2. Check connection string in `.env`
3. Run migrations: `npx prisma migrate deploy`

### Elasticsearch Not Ready

Elasticsearch takes time to start. Wait and check:
```powershell
curl http://localhost:9200/_cluster/health
```

### Neo4j Connection Issues

1. First login requires password change
2. Default credentials: neo4j/neo4j12345
3. Access browser at http://localhost:7474

## Development Workflow

1. Start infrastructure: `.\start-infra.ps1`
2. Start services: `.\start-local.ps1`
3. Open http://localhost:3000
4. Make code changes (services auto-reload in dev mode)
5. Stop when done: `.\start-local.ps1 -Stop`

## Environment Variables

Key variables in `.env`:

| Variable | Description | Default |
|----------|-------------|---------|
| DATABASE_URL | PostgreSQL connection | postgresql://perfumemind:perfumemind123@localhost:5432/perfumemind |
| REDIS_URL | Redis connection | redis://localhost:6379 |
| ELASTICSEARCH_URL | Elasticsearch URL | http://localhost:9200 |
| NEO4J_URI | Neo4j connection | bolt://localhost:7687 |
| NVIDIA_API_KEY | NVIDIA AI API key | (required) |
