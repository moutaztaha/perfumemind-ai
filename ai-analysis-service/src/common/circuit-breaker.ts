export enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerOptions {
  /** Number of consecutive failures before opening the circuit */
  failureThreshold: number;
  /** Time in milliseconds before transitioning from OPEN to HALF_OPEN */
  resetTimeoutMs: number;
  /** Number of requests allowed in HALF_OPEN state to test recovery */
  halfOpenRequests: number;
}

export class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime: number | null = null;
  private halfOpenAttempts = 0;

  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly halfOpenRequests: number;

  constructor(options: CircuitBreakerOptions) {
    this.failureThreshold = options.failureThreshold;
    this.resetTimeoutMs = options.resetTimeoutMs;
    this.halfOpenRequests = options.halfOpenRequests;
  }

  getState(): CircuitBreakerState {
    if (this.state === CircuitBreakerState.OPEN) {
      const now = Date.now();
      if (
        this.lastFailureTime &&
        now - this.lastFailureTime >= this.resetTimeoutMs
      ) {
        this.transitionTo(CircuitBreakerState.HALF_OPEN);
      }
    }
    return this.state;
  }

  canExecute(): boolean {
    const currentState = this.getState();

    switch (currentState) {
      case CircuitBreakerState.CLOSED:
        return true;
      case CircuitBreakerState.OPEN:
        return false;
      case CircuitBreakerState.HALF_OPEN:
        return this.halfOpenAttempts < this.halfOpenRequests;
      default:
        return false;
    }
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (!this.canExecute()) {
      throw new CircuitBreakerOpenError(
        `Circuit breaker is ${this.state}. Request rejected.`,
      );
    }

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.halfOpenAttempts++;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= this.halfOpenRequests) {
        this.transitionTo(CircuitBreakerState.CLOSED);
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.transitionTo(CircuitBreakerState.OPEN);
    } else if (this.failureCount >= this.failureThreshold) {
      this.transitionTo(CircuitBreakerState.OPEN);
    }
  }

  private transitionTo(newState: CircuitBreakerState): void {
    this.state = newState;

    switch (newState) {
      case CircuitBreakerState.CLOSED:
        this.failureCount = 0;
        this.successCount = 0;
        this.halfOpenAttempts = 0;
        break;
      case CircuitBreakerState.OPEN:
        this.successCount = 0;
        this.halfOpenAttempts = 0;
        break;
      case CircuitBreakerState.HALF_OPEN:
        this.successCount = 0;
        this.halfOpenAttempts = 0;
        break;
    }
  }

  /** Reset the circuit breaker to its initial state (for testing) */
  reset(): void {
    this.transitionTo(CircuitBreakerState.CLOSED);
    this.lastFailureTime = null;
  }

  getMetrics() {
    return {
      state: this.getState(),
      failureCount: this.failureCount,
      successCount: this.successCount,
      halfOpenAttempts: this.halfOpenAttempts,
      lastFailureTime: this.lastFailureTime,
    };
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CircuitBreakerOpenError';
  }
}
