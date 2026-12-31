import { Logger } from '@nestjs/common';
import { CrawlerAdapter } from '../interfaces/crawler-adapter.interface';
import { CrawlLogger, CrawlSourceLog } from './crawl-logger';

/**
 * Custom error for rate limit (HTTP 429) responses.
 */
export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Custom error for circuit breaker open state.
 */
export class CircuitBreakerOpenError extends Error {
  constructor(source: string) {
    super(`Circuit breaker is OPEN for source: ${source}. Request rejected.`);
    this.name = 'CircuitBreakerOpenError';
  }
}

/**
 * Circuit breaker states.
 */
export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

/**
 * Per-source circuit breaker tracking.
 */
interface CircuitBreakerEntry {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureTime: number | null;
}

/**
 * Result of executing a single adapter with isolation.
 */
export interface AdapterExecutionResult<T> {
  source: string;
  success: boolean;
  data?: T;
  error?: Error;
  itemsDiscovered: number;
}

/**
 * Result of executing multiple adapters with isolation.
 */
export interface IsolatedExecutionResult<T> {
  results: AdapterExecutionResult<T>[];
  totalItemsDiscovered: number;
  successfulSources: number;
  failedSources: number;
}

/**
 * CrawlErrorHandler provides error isolation, retry logic, circuit breaker,
 * and rate limit handling for crawler adapter execution.
 *
 * Validates: Requirements 1.5, 1.6, 1.7
 */
export class CrawlErrorHandler {
  private readonly logger = new Logger(CrawlErrorHandler.name);
  private readonly crawlLogger = new CrawlLogger();

  /** Per-source circuit breaker state */
  private readonly circuitBreakers: Map<string, CircuitBreakerEntry> = new Map();

  /** Circuit breaker configuration */
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly halfOpenSuccessThreshold: number;

  /** Retry configuration */
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;

  constructor(options?: {
    failureThreshold?: number;
    resetTimeoutMs?: number;
    halfOpenSuccessThreshold?: number;
    maxRetries?: number;
    baseDelayMs?: number;
  }) {
    this.failureThreshold = options?.failureThreshold ?? 5;
    this.resetTimeoutMs = options?.resetTimeoutMs ?? 60_000;
    this.halfOpenSuccessThreshold = options?.halfOpenSuccessThreshold ?? 2;
    this.maxRetries = options?.maxRetries ?? 3;
    this.baseDelayMs = options?.baseDelayMs ?? 30_000;
  }

  /**
   * Execute multiple crawler adapters with per-source error isolation.
   * One source failure does not affect others.
   *
   * @param adapters - Array of crawler adapters to execute
   * @param callback - Function to execute for each adapter, returns items discovered count
   * @returns Isolated execution results for all adapters
   */
  async executeWithIsolation<T>(
    adapters: CrawlerAdapter[],
    callback: (adapter: CrawlerAdapter) => Promise<{ data: T; itemsDiscovered: number }>,
  ): Promise<IsolatedExecutionResult<T>> {
    const results: AdapterExecutionResult<T>[] = [];

    for (const adapter of adapters) {
      const sourceLog: CrawlSourceLog = {
        sourceUrl: adapter.baseUrl,
        source: adapter.source,
        status: 'running',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: [],
      };

      try {
        // Check circuit breaker before executing
        const circuitState = this.getCircuitState(adapter.source);
        if (circuitState === CircuitState.OPEN) {
          const error = new CircuitBreakerOpenError(adapter.source);
          sourceLog.status = 'skipped';
          sourceLog.errors.push(error.message);
          this.crawlLogger.logSourceResult(sourceLog);

          results.push({
            source: adapter.source,
            success: false,
            error,
            itemsDiscovered: 0,
          });
          continue;
        }

        // Execute with retry logic
        const result = await this.executeWithRetry(
          () => callback(adapter),
          this.maxRetries,
          this.baseDelayMs,
        );

        // Record success for circuit breaker
        this.recordSuccess(adapter.source);

        sourceLog.status = 'completed';
        sourceLog.itemsDiscovered = result.itemsDiscovered;
        this.crawlLogger.logSourceResult(sourceLog);

        results.push({
          source: adapter.source,
          success: true,
          data: result.data,
          itemsDiscovered: result.itemsDiscovered,
        });
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));

        // Record failure for circuit breaker
        this.recordFailure(adapter.source);

        sourceLog.status = 'failed';
        sourceLog.errors.push(err.message);
        this.crawlLogger.logSourceResult(sourceLog);

        this.logger.error(
          `Source "${adapter.source}" (${adapter.baseUrl}) failed: ${err.message}`,
          err.stack,
        );

        results.push({
          source: adapter.source,
          success: false,
          error: err,
          itemsDiscovered: 0,
        });

        // Continue with next adapter - isolation ensures one failure doesn't stop others
      }
    }

    const totalItemsDiscovered = results.reduce((sum, r) => sum + r.itemsDiscovered, 0);
    const successfulSources = results.filter((r) => r.success).length;
    const failedSources = results.filter((r) => !r.success).length;

    return {
      results,
      totalItemsDiscovered,
      successfulSources,
      failedSources,
    };
  }

  /**
   * Execute a function with retry logic using exponential backoff.
   * Delay formula: baseDelay × 2^attempt (30s, 60s, 120s for default config).
   *
   * Handles 429 rate limit responses with Retry-After header support.
   *
   * @param fn - The async function to execute
   * @param maxRetries - Maximum number of retry attempts (default: 3)
   * @param baseDelay - Base delay in milliseconds (default: 30000)
   * @returns The result of the function execution
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = this.maxRetries,
    baseDelay: number = this.baseDelayMs,
  ): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Handle rate limit (429) responses
        if (error instanceof RateLimitError) {
          const waitTime = error.retryAfterMs;
          this.logger.warn(
            `Rate limited. Waiting ${waitTime}ms before retry (attempt ${attempt + 1}/${maxRetries})`,
          );
          await this.sleep(waitTime);
          continue;
        }

        // Don't retry circuit breaker open errors
        if (error instanceof CircuitBreakerOpenError) {
          throw error;
        }

        // Calculate exponential backoff delay
        const delay = baseDelay * Math.pow(2, attempt);

        if (attempt < maxRetries - 1) {
          this.logger.warn(
            `Attempt ${attempt + 1}/${maxRetries} failed: ${lastError.message}. Retrying in ${delay}ms...`,
          );
          await this.sleep(delay);
        } else {
          this.logger.error(
            `All ${maxRetries} attempts exhausted. Last error: ${lastError.message}`,
          );
        }
      }
    }

    throw lastError!;
  }

  // ─── Circuit Breaker Methods ─────────────────────────────────

  /**
   * Get the current circuit breaker state for a source.
   * Automatically transitions from OPEN to HALF_OPEN after reset timeout.
   */
  getCircuitState(source: string): CircuitState {
    const entry = this.circuitBreakers.get(source);
    if (!entry) return CircuitState.CLOSED;

    if (entry.state === CircuitState.OPEN) {
      const now = Date.now();
      if (entry.lastFailureTime && now - entry.lastFailureTime >= this.resetTimeoutMs) {
        entry.state = CircuitState.HALF_OPEN;
        entry.successCount = 0;
      }
    }

    return entry.state;
  }

  /**
   * Record a successful execution for a source's circuit breaker.
   */
  private recordSuccess(source: string): void {
    const entry = this.circuitBreakers.get(source);
    if (!entry) return;

    if (entry.state === CircuitState.HALF_OPEN) {
      entry.successCount++;
      if (entry.successCount >= this.halfOpenSuccessThreshold) {
        // Enough successes in half-open → close the circuit
        entry.state = CircuitState.CLOSED;
        entry.failureCount = 0;
        entry.successCount = 0;
        this.logger.log(`Circuit breaker CLOSED for source: ${source}`);
      }
    } else if (entry.state === CircuitState.CLOSED) {
      // Reset failure count on success
      entry.failureCount = 0;
    }
  }

  /**
   * Record a failed execution for a source's circuit breaker.
   */
  private recordFailure(source: string): void {
    let entry = this.circuitBreakers.get(source);
    if (!entry) {
      entry = {
        state: CircuitState.CLOSED,
        failureCount: 0,
        successCount: 0,
        lastFailureTime: null,
      };
      this.circuitBreakers.set(source, entry);
    }

    entry.failureCount++;
    entry.lastFailureTime = Date.now();

    if (entry.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open → reopen
      entry.state = CircuitState.OPEN;
      entry.successCount = 0;
      this.logger.warn(`Circuit breaker re-OPENED for source: ${source} (failed in half-open)`);
    } else if (entry.failureCount >= this.failureThreshold) {
      entry.state = CircuitState.OPEN;
      entry.successCount = 0;
      this.logger.warn(
        `Circuit breaker OPENED for source: ${source} (${entry.failureCount} consecutive failures)`,
      );
    }
  }

  /**
   * Get circuit breaker metrics for a source (useful for monitoring/testing).
   */
  getCircuitMetrics(source: string) {
    const entry = this.circuitBreakers.get(source);
    if (!entry) {
      return {
        state: CircuitState.CLOSED,
        failureCount: 0,
        successCount: 0,
        lastFailureTime: null,
      };
    }
    return { ...entry, state: this.getCircuitState(source) };
  }

  /**
   * Reset circuit breaker state for a source (useful for testing).
   */
  resetCircuitBreaker(source?: string): void {
    if (source) {
      this.circuitBreakers.delete(source);
    } else {
      this.circuitBreakers.clear();
    }
  }

  // ─── Rate Limit (429) Handling ───────────────────────────────

  /**
   * Parse a rate limit response and create a RateLimitError.
   * Supports Retry-After header (seconds or HTTP date) or falls back to default backoff.
   *
   * @param statusCode - HTTP status code
   * @param retryAfterHeader - Value of the Retry-After header (optional)
   * @param defaultBackoffMs - Default backoff if no Retry-After header (default: 60000ms)
   * @returns RateLimitError if status is 429, null otherwise
   */
  static parseRateLimitResponse(
    statusCode: number,
    retryAfterHeader?: string | null,
    defaultBackoffMs: number = 60_000,
  ): RateLimitError | null {
    if (statusCode !== 429) return null;

    let retryAfterMs = defaultBackoffMs;

    if (retryAfterHeader) {
      const seconds = parseInt(retryAfterHeader, 10);
      if (!isNaN(seconds)) {
        retryAfterMs = seconds * 1000;
      } else {
        // Try parsing as HTTP date
        const date = new Date(retryAfterHeader);
        if (!isNaN(date.getTime())) {
          retryAfterMs = Math.max(0, date.getTime() - Date.now());
        }
      }
    }

    return new RateLimitError(
      `Rate limited (429). Retry after ${retryAfterMs}ms`,
      retryAfterMs,
    );
  }

  // ─── Private Helpers ─────────────────────────────────────────

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
