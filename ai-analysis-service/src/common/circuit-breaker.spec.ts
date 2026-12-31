import {
  CircuitBreaker,
  CircuitBreakerState,
  CircuitBreakerOpenError,
} from './circuit-breaker';

describe('CircuitBreaker', () => {
  let breaker: CircuitBreaker;

  beforeEach(() => {
    breaker = new CircuitBreaker({
      failureThreshold: 5,
      resetTimeoutMs: 60_000,
      halfOpenRequests: 2,
    });
  });

  describe('initial state', () => {
    it('should start in CLOSED state', () => {
      expect(breaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });

    it('should allow execution in CLOSED state', () => {
      expect(breaker.canExecute()).toBe(true);
    });
  });

  describe('CLOSED → OPEN transition', () => {
    it('should transition to OPEN after 5 consecutive failures', async () => {
      for (let i = 0; i < 5; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      expect(breaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(breaker.canExecute()).toBe(false);
    });

    it('should NOT transition to OPEN with fewer than 5 failures', async () => {
      for (let i = 0; i < 4; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      expect(breaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(breaker.canExecute()).toBe(true);
    });

    it('should reset failure count on success', async () => {
      // 4 failures
      for (let i = 0; i < 4; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      // 1 success resets the count
      await breaker.execute(async () => 'success');

      // 4 more failures should not open the circuit
      for (let i = 0; i < 4; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      expect(breaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });
  });

  describe('OPEN state', () => {
    beforeEach(async () => {
      // Open the circuit
      for (let i = 0; i < 5; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }
    });

    it('should reject requests when OPEN', async () => {
      await expect(
        breaker.execute(async () => 'should not run'),
      ).rejects.toThrow(CircuitBreakerOpenError);
    });

    it('should report canExecute as false when OPEN', () => {
      expect(breaker.canExecute()).toBe(false);
    });
  });

  describe('OPEN → HALF_OPEN transition', () => {
    it('should transition to HALF_OPEN after reset timeout', async () => {
      // Use a short timeout for testing
      const shortBreaker = new CircuitBreaker({
        failureThreshold: 5,
        resetTimeoutMs: 50, // 50ms for testing
        halfOpenRequests: 2,
      });

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        try {
          await shortBreaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      expect(shortBreaker.getState()).toBe(CircuitBreakerState.OPEN);

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 60));

      expect(shortBreaker.getState()).toBe(CircuitBreakerState.HALF_OPEN);
      expect(shortBreaker.canExecute()).toBe(true);
    });
  });

  describe('HALF_OPEN state', () => {
    let shortBreaker: CircuitBreaker;

    beforeEach(async () => {
      shortBreaker = new CircuitBreaker({
        failureThreshold: 5,
        resetTimeoutMs: 50,
        halfOpenRequests: 2,
      });

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        try {
          await shortBreaker.execute(async () => {
            throw new Error('API failure');
          });
        } catch {
          // expected
        }
      }

      // Wait for reset timeout to transition to HALF_OPEN
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    it('should allow limited requests in HALF_OPEN state', () => {
      expect(shortBreaker.getState()).toBe(CircuitBreakerState.HALF_OPEN);
      expect(shortBreaker.canExecute()).toBe(true);
    });

    it('should transition to CLOSED after successful half-open requests', async () => {
      // 2 successful requests in HALF_OPEN
      await shortBreaker.execute(async () => 'success1');
      await shortBreaker.execute(async () => 'success2');

      expect(shortBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });

    it('should transition back to OPEN on failure in HALF_OPEN', async () => {
      try {
        await shortBreaker.execute(async () => {
          throw new Error('still failing');
        });
      } catch {
        // expected
      }

      expect(shortBreaker.getState()).toBe(CircuitBreakerState.OPEN);
    });

    it('should limit half-open attempts to configured count', async () => {
      // First attempt succeeds
      await shortBreaker.execute(async () => 'success1');

      // Second attempt fails - should go back to OPEN
      try {
        await shortBreaker.execute(async () => {
          throw new Error('failure');
        });
      } catch {
        // expected
      }

      expect(shortBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(shortBreaker.canExecute()).toBe(false);
    });
  });

  describe('metrics', () => {
    it('should report correct metrics', async () => {
      const metrics = breaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
      expect(metrics.failureCount).toBe(0);
      expect(metrics.successCount).toBe(0);
      expect(metrics.halfOpenAttempts).toBe(0);
      expect(metrics.lastFailureTime).toBeNull();
    });

    it('should track failure count', async () => {
      try {
        await breaker.execute(async () => {
          throw new Error('fail');
        });
      } catch {
        // expected
      }

      const metrics = breaker.getMetrics();
      expect(metrics.failureCount).toBe(1);
      expect(metrics.lastFailureTime).not.toBeNull();
    });
  });

  describe('reset', () => {
    it('should reset to initial state', async () => {
      // Open the circuit
      for (let i = 0; i < 5; i++) {
        try {
          await breaker.execute(async () => {
            throw new Error('fail');
          });
        } catch {
          // expected
        }
      }

      expect(breaker.getState()).toBe(CircuitBreakerState.OPEN);

      breaker.reset();

      expect(breaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(breaker.canExecute()).toBe(true);
      expect(breaker.getMetrics().failureCount).toBe(0);
    });
  });
});
