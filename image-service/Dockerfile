# ─── Build Stage ────────────────────────────────────────────────
FROM node:20-alpine AS builder

# Install build dependencies for Sharp native compilation
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    vips-dev

WORKDIR /app

# Install dependencies (Sharp will compile native bindings)
COPY package.json package-lock.json* yarn.lock* pnpm-lock.yaml* ./
RUN \
  if [ -f package-lock.json ]; then npm ci; \
  elif [ -f yarn.lock ]; then yarn install --frozen-lockfile; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable && pnpm install --frozen-lockfile; \
  else npm install; \
  fi

# Copy source and build
COPY . .
RUN npm run build

# ─── Production Stage ───────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

# Install Sharp runtime dependencies and curl for health checks
RUN apk add --no-cache \
    curl \
    vips

ENV NODE_ENV=production

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nestjs

# Copy built artifacts and production dependencies
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Create storage directory
RUN mkdir -p /storage/perfumes && chown -R nestjs:nodejs /storage

USER nestjs

EXPOSE 4003

CMD ["node", "dist/main.js"]
