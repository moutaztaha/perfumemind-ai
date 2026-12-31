import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import * as fs from 'fs';
import * as path from 'path';
import helmet from 'helmet';
import compression from 'compression';
import { json, urlencoded } from 'express';
import * as express from 'express';

// ─── Load .env before NestJS initializes any modules ─────────────────────────
// PrismaService reads process.env.DATABASE_URL in its constructor (synchronous),
// which runs before ConfigModule can populate process.env. We must load .env first.
function loadEnvFile() {
  // Try multiple possible locations for .env
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '..', '.env'),       // dist/../.env = api-server/.env
    path.resolve(__dirname, '..', '..', '.env'), // dist/../../.env = project root/.env
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;

    console.log(`[ENV] Loading: ${envPath}`);
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const rawValue = trimmed.slice(eqIdx + 1).trim();
      // Strip surrounding quotes
      const value = rawValue.replace(/^["']|["']$/g, '');
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
    break; // Use first found
  }

  // Log the resolved DATABASE_URL for debugging
  const dbUrl = process.env.DATABASE_URL || '(not set)';
  const safeUrl = dbUrl.replace(/:([^:@]+)@/, ':***@'); // mask password
  console.log(`[ENV] DATABASE_URL = ${safeUrl}`);
}

loadEnvFile();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global prefix for all routes
  app.setGlobalPrefix('api');

  // Security: Helmet - XSS, CSP, HSTS, and other security headers
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:', 'http://localhost:4000', 'http://127.0.0.1:4000', 'blob:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false, // Allow embedding images from external sources
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // Allow frontend on port 3000 to load static uploads
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
  }));

  // Response compression
  app.use(compression());

  // Request body size limits - prevent DoS from huge payloads
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  // Serve static uploads folder locally
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

  // Enable CORS - NEVER allow origin: '*' with credentials: true
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map(o => o.trim());
  const isDev = process.env.NODE_ENV === 'development';
  app.enableCors({
    origin: isDev ? [...allowedOrigins, 'http://localhost:3000'] : allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // Global validation pipe with class-validator
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  const port = parseInt(process.env.API_PORT || '4000', 10);

  // Global timeout: 30 seconds for all requests
  const server = await app.listen(port);
  server.setTimeout(30_000, () => {
    console.warn('Request timed out after 30 seconds');
  });
  server.headersTimeout = 35_000;
  server.requestTimeout = 30_000;

  // Graceful shutdown: allow 10s for active connections to close
  app.enableShutdownHooks();
  process.on('SIGTERM', () => {
    console.log('SIGTERM received, closing server gracefully...');
    server.close(() => {
      console.log('Server closed');
      process.exit(0);
    });
  });

  console.log(`PerfumeMind API server running on port ${port}`);
}

bootstrap();
