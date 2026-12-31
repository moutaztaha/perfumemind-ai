import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { NvidiaService } from '../nvidia/nvidia.service';
import { CircuitBreakerState } from '../common/circuit-breaker';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: NvidiaService,
          useValue: {
            isAvailable: () => true,
            getCircuitBreakerMetrics: () => ({
              state: CircuitBreakerState.CLOSED,
              failureCount: 0,
              successCount: 0,
              halfOpenAttempts: 0,
              lastFailureTime: null,
            }),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return health status', () => {
    const result = controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('ai-analysis-service');
    expect(result.timestamp).toBeDefined();
    expect(result.nvidia.available).toBe(true);
    expect(result.nvidia.circuitBreaker).toBe(CircuitBreakerState.CLOSED);
    expect(result.nvidia.failureCount).toBe(0);
  });
});
