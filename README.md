# PerfumeMind AI

AI-powered autonomous perfume intelligence platform. Automatically crawls, collects, analyzes, and organizes perfume data into a searchable knowledge library with AI-driven scent understanding, similarity analysis, and recommendations.

## Service Architecture

| Service | Technology | Port | Purpose |
|---------|-----------|------|---------|
| frontend-app | Next.js 14, TailwindCSS, shadcn/ui | 3000 | Web UI with dark mode and bilingual support |
| api-server | NestJS, Prisma ORM | 4000 | REST API, business logic, orchestration |
| crawler-service | NestJS, Playwright, Cheerio | 4001 | Web scraping and data extraction |
| ai-analysis-service | NestJS, NVIDIA AI API | 4002 | NLP, embeddings, recommendations |
| image-service | NestJS, Sharp | 4003 | Image download and optimization |
| search-service | NestJS, Elasticsearch client | 4004 | Full-text, semantic, and autocomplete search |
| postgres-db | PostgreSQL 16 | 5432 | Structured perfume data storage |
| neo4j-db | Neo4j 5 | 7474/7687 | Relationship graph storage and traversal |
| redis | Redis 7 | 6379 | BullMQ job queues and caching |
| elasticsearch | Elasticsearch 8 | 9200 | Full-text and vector search engine |

## Prerequisites

- **Docker** >= 24.0 and **Docker Compose** >= 2.20
- **Node.js** >= 20.0 (for local development outside containers)
- **npm** >= 10.0
- **NVIDIA AI API Key** — obtain from [NVIDIA Build](https://build.nvidia.com/)
- **8 GB RAM minimum** recommended for running all services simultaneously
- **20 GB disk space** for Docker images, volumes, and image storage

## Quick Start

### 1. Clone and configure

```bash
git clone https://github.com/moutaztaha/perfumemind-ai.git
cd perfumemind-ai

# Copy environment template
cp .env.example .env
```

### 2. Set your credentials

Edit `.env` and update the following required values:

```bash
# Required: Set secure passwords
PG_PASSWORD=your_secure_postgres_password
NEO4J_PASSWORD=your_secure_neo4j_password

# Required: Set your NVIDIA API key
NVIDIA_API_KEY=your_actual_nvidia_api_key
```

> **Note:** `NEO4J_PASSWORD` must be at least 8 characters.

### 3. Start all services

```bash
docker-compose up -d
```

All services start with health checks. Data stores (PostgreSQL, Neo4j, Redis, Elasticsearch) start first, and application services wait for them to become healthy before starting. The full stack should reach a healthy state within 120 seconds.

### 4. Run database migrations

```bash
docker-compose exec api-server npx prisma migrate deploy
docker-compose exec api-server npx prisma db seed
```

### 5. Verify the stack

```bash
# Check all services are running
docker-compose ps

# Check API health
curl http://localhost:4000/api/health

# Open the frontend
open http://localhost:3000
```

## Configuration Guide

### Environment Variables

All configuration is managed through the `.env` file. See `.env.example` for the full list with inline descriptions.

#### Required Variables (must be set before first run)

| Variable | Purpose |
|----------|---------|
| `PG_PASSWORD` | PostgreSQL database password |
| `NEO4J_PASSWORD` | Neo4j graph database password (min 8 chars) |
| `NVIDIA_API_KEY` | NVIDIA AI API key for NLP and embeddings |

#### Database Configuration

| Variable | Purpose | Default |
|----------|---------|---------|
| `PG_USER` | PostgreSQL username | `perfumemind` |
| `PG_PASSWORD` | PostgreSQL password | — (must set) |
| `PG_DB` | PostgreSQL database name | `perfumemind` |
| `PG_PORT` | PostgreSQL host port | `5432` |
| `DATABASE_URL` | Full Prisma connection URL | constructed from above |
| `NEO4J_USER` | Neo4j username | `neo4j` |
| `NEO4J_PASSWORD` | Neo4j password | — (must set) |
| `NEO4J_HTTP_PORT` | Neo4j Browser port | `7474` |
| `NEO4J_BOLT_PORT` | Neo4j Bolt protocol port | `7687` |
| `REDIS_PORT` | Redis host port | `6379` |
| `ES_PORT` | Elasticsearch HTTP port | `9200` |

#### API Keys

| Variable | Purpose | Default |
|----------|---------|---------|
| `NVIDIA_API_KEY` | NVIDIA AI API key | — (must set) |
| `NVIDIA_API_URL` | NVIDIA API base URL | `https://integrate.api.nvidia.com/v1` |

#### Service Port Bindings

| Variable | Purpose | Default |
|----------|---------|---------|
| `FRONTEND_PORT` | Frontend host port | `3000` |
| `API_PORT` | API server host port | `4000` |
| `CRAWLER_PORT` | Crawler service host port | `4001` |
| `AI_SERVICE_PORT` | AI analysis service host port | `4002` |
| `IMAGE_SERVICE_PORT` | Image service host port | `4003` |
| `SEARCH_PORT` | Search service host port | `4004` |

#### Resource Limits

| Variable | Purpose | Default |
|----------|---------|---------|
| `PG_MEMORY_LIMIT` | PostgreSQL memory cap | `512m` |
| `NEO4J_MEMORY_LIMIT` | Neo4j memory cap | `1g` |
| `REDIS_MEMORY_LIMIT` | Redis maxmemory | `256m` |
| `ES_MEMORY_LIMIT` | Elasticsearch memory cap | `1g` |
| `ES_JAVA_OPTS` | Elasticsearch JVM heap | `-Xms512m -Xmx512m` |

#### Runtime Settings

| Variable | Purpose | Default |
|----------|---------|---------|
| `NODE_ENV` | Application environment | `development` |
| `LOG_LEVEL` | Logging verbosity (debug, info, warn, error) | `info` |
| `CRAWLER_RATE_LIMIT_DISCOVERY` | Crawler discovery rate (req/min/domain) | `10` |
| `CRAWLER_RATE_LIMIT_DETAIL` | Crawler detail rate (req/min) | `20` |
| `IMAGE_STORAGE_PATH` | Image storage path in container | `/storage/perfumes` |
| `IMAGE_MAX_SIZE_MB` | Max source image size | `10` |
| `IMAGE_QUALITY` | Output image quality (0-100) | `80` |

## Development Setup

### Local development (without Docker)

For developing individual services locally:

```bash
# Install all workspace dependencies
npm install

# Start data stores only
docker-compose up -d postgres-db neo4j-db redis elasticsearch

# Run a specific service in dev mode
npm run dev -w api-server
npm run dev -w frontend
npm run dev -w search-service
```

### Project structure

```
perfumemind-ai/
├── frontend/              # Next.js 14 web application
├── api-server/            # NestJS REST API with Prisma
├── crawler-service/       # Web scraping workers
├── ai-analysis-service/   # NVIDIA AI integration
├── image-service/         # Image processing with Sharp
├── search-service/        # Elasticsearch integration
├── docker-compose.yml     # Full stack orchestration
├── .env.example           # Environment variable template
├── package.json           # Workspace root configuration
└── tsconfig.base.json     # Shared TypeScript settings
```

### Running tests

```bash
# Run all workspace tests
npm test

# Run tests for a specific service
npm test -w api-server
npm test -w search-service
```

### Database management

```bash
# Generate Prisma client after schema changes
npm run prisma:generate -w api-server

# Create a new migration
npm run prisma:migrate -w api-server

# Open Prisma Studio (database browser)
npx prisma studio --schema api-server/prisma/schema.prisma
```

## How to Use

Once the stack is running, open `http://localhost:3000` in your browser:

1. **Explore the Knowledge Library (`/`, `/brands`, `/categories`)** — Browse perfumes by brand (including Arabic fragrance houses), category, and scent notes. Click any fragrance (`/perfume/[id]`) to view its note pyramid, accords, reviews, and related perfumes.
2. **Search & Semantic Discovery (`/search`)** — Use full-text search with autocomplete powered by Elasticsearch to find fragrances by name, brand, or scent notes.
3. **Find Alternatives (`/clone-finder`)** — Search for a fragrance to discover similar perfumes and clone relationships mapped across the Neo4j graph and vector embeddings.
4. **AI Recommendations & Scent Journey (`/ai-recommendations`, `/scent-journey`)** — Get personalized fragrance suggestions based on preferred notes, accords, and occasion.
5. **Manage Crawlers & AI Settings (`/admin`)** — Open the Admin Dashboard to:
   - Configure data sources (`/admin/sources`) and trigger or monitor crawl jobs (`/admin/crawlers`, `/admin/failed-jobs`).
   - Curate brands, notes, perfumes, images, and similarity links (`/admin/brands`, `/admin/notes`, `/admin/perfume-management`, `/admin/images`, `/admin/similarity`).
   - Configure AI provider settings and inspect inference logs (`/admin/settings`, `/admin/ai-logs`).
   - Track platform metrics (`/admin/stats`).

## First-Run Procedures

After completing the Quick Start steps above, the system will begin operating:

1. **Database initialization** — Prisma migrations create all tables, indexes, and constraints. Seed data populates initial brands (including Arabic houses: Lattafa, Afnan, Armaf, Maison Alhambra, Fragrance World, Paris Corner), notes, accords, categories, and review sources.

2. **Scheduled crawling begins** — The crawler service starts its BullMQ scheduled jobs:
   - Daily at 2:00 AM UTC: review updates
   - Daily at 3:00 AM UTC: price updates
   - Weekly Sunday 1:00 AM UTC: new perfume discovery
   - Weekly Sunday 4:00 AM UTC: clone relation crawling
   - Monthly 1st at 0:00 AM UTC: embedding recalculation

3. **Manual crawl trigger** — To populate data immediately without waiting for schedules, use the admin dashboard or call:
   ```bash
   curl -X POST http://localhost:4000/api/admin/jobs/trigger \
     -H "Content-Type: application/json" \
     -d '{"type": "crawl-discovery"}'
   ```

4. **Monitor progress** — Open the admin dashboard at `http://localhost:3000/admin` to view crawler activity, job queues, and processing status.

## Useful Commands

```bash
# View logs for a specific service
docker-compose logs -f api-server

# Restart a single service
docker-compose restart crawler-service

# Stop all services
docker-compose down

# Stop and remove all data (volumes)
docker-compose down -v

# Rebuild a specific service after code changes
docker-compose build api-server
docker-compose up -d api-server
```

## Troubleshooting

### Services fail to start

- Ensure Docker has at least 8 GB of memory allocated
- Check that required ports (3000, 4000-4004, 5432, 6379, 7474, 7687, 9200) are not in use
- Review logs: `docker-compose logs <service-name>`

### Elasticsearch fails with memory errors

Increase the JVM heap in `.env`:

```bash
ES_JAVA_OPTS=-Xms1g -Xmx1g
```

### Neo4j authentication errors

Ensure `NEO4J_PASSWORD` is at least 8 characters and matches between `.env` and any existing Neo4j data volume. To reset, remove the volume:

```bash
docker-compose down
docker volume rm perfumemind-ai_neo4j-data
docker-compose up -d
```

### Redis connection refused

Check that the Redis container is healthy:

```bash
docker-compose logs redis
docker-compose exec redis redis-cli ping
```

### Database migration fails

If migrations fail on first run, ensure PostgreSQL is fully ready:

```bash
docker-compose exec postgres-db pg_isready -U perfumemind
# Then retry migrations
docker-compose exec api-server npx prisma migrate deploy
```

## License

MIT License — see [LICENSE](LICENSE) for details.
