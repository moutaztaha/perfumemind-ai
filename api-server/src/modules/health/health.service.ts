import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Neo4jService } from '../graph/neo4j.service';

export interface ServiceStatus {
  status: 'up' | 'down';
  message?: string;
  responseTimeMs?: number;
}

export interface HealthCheckResult {
  status: 'ok' | 'degraded';
  services: {
    database: ServiceStatus;
    redis: ServiceStatus;
    neo4j: ServiceStatus;
    elasticsearch: ServiceStatus;
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly neo4jService?: Neo4jService,
  ) {}

  async check(): Promise<HealthCheckResult> {
    const [database, redis, neo4j, elasticsearch] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkNeo4j(),
      this.checkElasticsearch(),
    ]);

    // Database is required for the app to function. The other three are
    // recommended but the app degrades gracefully when they're down.
    const requiredUp = database.status === 'up';
    const allUp = [database, redis, neo4j, elasticsearch].every(
      (s) => s.status === 'up',
    );

    return {
      status: requiredUp && allUp ? 'ok' : 'degraded',
      services: { database, redis, neo4j, elasticsearch },
      timestamp: new Date().toISOString(),
    };
  }

  async checkDatabase(): Promise<ServiceStatus> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'up', responseTimeMs: Date.now() - start };
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Real Redis ping using a raw TCP connection. Avoids pulling in a full
   * Redis client dependency just for health checks.
   */
  async checkRedis(): Promise<ServiceStatus> {
    const start = Date.now();
    const host = this.configService.get<string>('redis.host', 'localhost');
    const port = this.configService.get<number>('redis.port', 6379);

    try {
      const net = await import('net');
      const ok = await new Promise<boolean>((resolve) => {
        const socket = net.createConnection({ host, port, timeout: 2000 });
        let buffer = '';
        socket.on('connect', () => socket.write('PING\r\n'));
        socket.on('data', (data) => {
          buffer += data.toString();
          if (buffer.includes('PONG')) {
            socket.end();
            resolve(true);
          }
        });
        socket.on('timeout', () => {
          socket.destroy();
          resolve(false);
        });
        socket.on('error', () => resolve(false));
        socket.on('close', () => resolve(buffer.includes('PONG')));
      });

      if (ok) return { status: 'up', responseTimeMs: Date.now() - start };
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: `No PONG from ${host}:${port}`,
      };
    } catch (error) {
      this.logger.warn(
        `Redis health check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async checkNeo4j(): Promise<ServiceStatus> {
    const start = Date.now();
    if (!this.neo4jService) {
      return { status: 'down', message: 'Neo4jService not registered' };
    }
    try {
      await this.neo4jService.runQuery('RETURN 1 AS ok');
      return { status: 'up', responseTimeMs: Date.now() - start };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      // "Neo4j connection is not established" indicates the bolt driver couldn't
      // connect at startup; return down without spamming the error log.
      this.logger.debug(`Neo4j health check failed: ${msg}`);
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: msg,
      };
    }
  }

  /**
   * Hits the Elasticsearch /_cluster/health endpoint with a short timeout.
   */
  async checkElasticsearch(): Promise<ServiceStatus> {
    const start = Date.now();
    const url =
      this.configService.get<string>('elasticsearch.node') ||
      this.configService.get<string>('ELASTICSEARCH_URL') ||
      'http://localhost:9200';

    try {
      const response = await fetch(`${url}/_cluster/health`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        return { status: 'up', responseTimeMs: Date.now() - start };
      }
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: `HTTP ${response.status}`,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.debug(`Elasticsearch health check failed: ${msg}`);
      return {
        status: 'down',
        responseTimeMs: Date.now() - start,
        message: msg,
      };
    }
  }
}
