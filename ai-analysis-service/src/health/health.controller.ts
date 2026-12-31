import { Controller, Get } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';

@Controller('health')
export class HealthController {
  constructor(private readonly nvidiaService: NvidiaService) {}

  @Get()
  getHealth() {
    const circuitBreakerMetrics = this.nvidiaService.getCircuitBreakerMetrics();

    return {
      status: 'ok',
      service: 'ai-analysis-service',
      timestamp: new Date().toISOString(),
      nvidia: {
        available: this.nvidiaService.isAvailable(),
        circuitBreaker: circuitBreakerMetrics.state,
        failureCount: circuitBreakerMetrics.failureCount,
      },
    };
  }
}
