import { Controller, Get } from '@nestjs/common';

/**
 * Health check endpoint for the Crawler Service.
 * Used by Docker health checks and monitoring.
 */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'crawler-service',
      timestamp: new Date().toISOString(),
    };
  }
}
