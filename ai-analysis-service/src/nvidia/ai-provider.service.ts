import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import {
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitBreakerState,
} from '../common/circuit-breaker';

export interface NvidiaCompletionOptions {
  model?: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
}

export interface NvidiaEmbeddingOptions {
  model?: string;
  input: string | string[];
}

@Injectable()
export class AiProviderService implements OnModuleInit {
  protected readonly logger = new Logger(AiProviderService.name);
  protected client: OpenAI | null = null;
  protected circuitBreaker: CircuitBreaker;
  
  // Dynamic settings configuration
  protected activeProvider = 'NVIDIA';
  protected chatModel = 'meta/llama-3.1-70b-instruct';
  protected embeddingModel = 'nvidia/nv-embedqa-e5-v5';
  protected lastConfigTimestamp = 0;

  // Rate limiting: 30 requests per minute
  protected readonly maxRequestsPerMinute = 30;
  protected requestTimestamps: number[] = [];

  constructor(protected readonly configService: ConfigService) {
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      resetTimeoutMs: 60_000, // 60 seconds
      halfOpenRequests: 2,
    });
  }

  async onModuleInit() {
    await this.initializeClient();
  }

  /**
   * Initializes the API client by loading settings from DB or falling back to environment.
   */
  async initializeClient(): Promise<void> {
    const apiServerUrl = this.configService.get<string>('API_SERVER_URL') || 'http://localhost:4000';
    
    try {
      this.logger.log(`Attempting to fetch active AI settings from API server: ${apiServerUrl}/api/ai-settings/decrypted`);
      const response = await fetch(`${apiServerUrl}/api/ai-settings/decrypted`, {
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const settings = await response.json();
        if (settings && settings.isActive) {
          this.activeProvider = settings.provider;
          this.chatModel = settings.chatModel;
          this.embeddingModel = settings.embeddingModel || '';
          this.lastConfigTimestamp = Date.now();

          // Initialize standard OpenAI client for the active provider
          this.client = new OpenAI({
            apiKey: settings.apiKey,
            baseURL: settings.baseUrl,
          });

          this.logger.log(
            `Successfully initialized ${this.activeProvider} client from DB settings (Model: ${this.chatModel}, Base URL: ${settings.baseUrl})`,
          );
          return;
        }
      } else {
        this.logger.warn(`API server returned status ${response.status} when fetching AI settings.`);
      }
    } catch (e: any) {
      this.logger.warn(`Could not fetch AI settings from API server: ${e.message}. Falling back to env variables.`);
    }

    // Fallback: Environment Variables
    const apiKey = this.configService.get<string>('NVIDIA_API_KEY', '');
    const baseUrl = this.configService.get<string>(
      'NVIDIA_API_BASE_URL',
      'https://integrate.api.nvidia.com/v1',
    );

    if (apiKey && apiKey !== 'your_nvidia_api_key_here') {
      this.activeProvider = 'NVIDIA';
      this.chatModel = this.configService.get<string>('NVIDIA_CHAT_MODEL', 'meta/llama-3.1-70b-instruct');
      this.embeddingModel = this.configService.get<string>('NVIDIA_EMBEDDING_MODEL', 'nvidia/nv-embedqa-e5-v5');
      this.lastConfigTimestamp = Date.now();

      this.client = new OpenAI({
        apiKey,
        baseURL: baseUrl,
      });

      this.logger.log(
        `Initialized fallback NVIDIA client from environment variables (Base URL: ${baseUrl})`,
      );
    } else {
      this.logger.error(
        'AI client configuration failed: No active settings found in database and no valid NVIDIA_API_KEY provided in environment variables.',
      );
      this.client = null;
    }
  }

  /**
   * Reload configuration settings dynamically.
   */
  async reloadSettings(): Promise<void> {
    this.logger.log('Reloading active AI provider settings...');
    await this.initializeClient();
  }

  /**
   * Send a chat completion request to the active AI provider API.
   */
  async chatCompletion(
    options: NvidiaCompletionOptions,
  ): Promise<any> {
    if (!this.client) {
      throw new Error(
        'AI Provider client is not initialized. Please configure API settings in the Admin Panel.',
      );
    }

    await this.waitForRateLimit();

    return this.circuitBreaker.execute(async () => {
      this.recordRequest();

      const model = options.model || this.chatModel;
      const providerUpper = this.activeProvider.toUpperCase();

      try {
        if (providerUpper === 'ANTHROPIC') {
          // Anthropic native HTTP fallback since it's not OpenAI-compatible out-of-the-box
          const apiKey = this.client?.apiKey || '';
          const baseURL = this.client?.baseURL || 'https://api.anthropic.com';
          
          const response = await fetch(`${baseURL}/v1/messages`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model,
              messages: options.messages,
              temperature: options.temperature ?? 0.3,
              max_tokens: options.maxTokens ?? 2048,
            }),
          });

          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Anthropic API returned error: ${errText}`);
          }

          const data = await response.json();
          // Map Anthropic response format to OpenAI-like format so extraction services don't break
          return {
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: data.content?.[0]?.text || '',
                },
                finish_reason: 'stop',
                index: 0,
              },
            ],
          };
        } else if (providerUpper === 'GOOGLE') {
          // Google Gemini OpenAI-compatible path or direct fetch mapping
          const apiKey = this.client?.apiKey || '';
          const baseURL = this.client?.baseURL || 'https://generativelanguage.googleapis.com';
          
          // Google supports OpenAI compatibility on specific URLs
          let url = `${baseURL}/v1beta/openai/chat/completions`;
          if (!baseURL.includes('openai')) {
            url = baseURL.includes('googleapis.com')
              ? `${baseURL}/v1beta/models/${model}:generateContent?key=${apiKey}`
              : `${baseURL}?key=${apiKey}`;
          }

          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          let body = {};

          if (url.includes('openai')) {
            headers['Authorization'] = `Bearer ${apiKey}`;
            body = {
              model,
              messages: options.messages,
              temperature: options.temperature ?? 0.3,
              max_tokens: options.maxTokens ?? 2048,
            };
          } else {
            // Direct Gemini mapping
            body = {
              contents: options.messages.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              })),
              generationConfig: {
                temperature: options.temperature ?? 0.3,
                maxOutputTokens: options.maxTokens ?? 2048,
              },
            };
          }

          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          });

          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Google API returned error: ${errText}`);
          }

          const data = await response.json();
          if (url.includes('openai')) {
            return data;
          } else {
            return {
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: data.candidates?.[0]?.content?.parts?.[0]?.text || '',
                  },
                  finish_reason: 'stop',
                  index: 0,
                },
              ],
            };
          }
        } else {
          // Standard OpenAI / NVIDIA / Custom API call
          const response = await this.client!.chat.completions.create({
            model,
            messages: options.messages as any,
            temperature: options.temperature ?? 0.3,
            max_tokens: options.maxTokens ?? 2048,
          });
          return response;
        }
      } catch (error: any) {
        this.logger.error(
          `${this.activeProvider} API chat completion failed: ${error.message}`,
        );
        throw error;
      }
    });
  }

  /**
   * Generate embeddings using the active AI provider API.
   */
  async generateEmbedding(
    options: NvidiaEmbeddingOptions,
  ): Promise<any> {
    if (!this.client) {
      throw new Error(
        'AI Provider client is not initialized. Please configure API settings in the Admin Panel.',
      );
    }

    await this.waitForRateLimit();

    return this.circuitBreaker.execute(async () => {
      this.recordRequest();

      const model = options.model || this.embeddingModel;
      const providerUpper = this.activeProvider.toUpperCase();

      if (!model) {
        throw new Error(`No embedding model configured for active provider ${this.activeProvider}`);
      }

      try {
        if (providerUpper === 'GOOGLE' && !this.client?.baseURL.includes('openai')) {
          const apiKey = this.client?.apiKey || '';
          const baseURL = this.client?.baseURL || 'https://generativelanguage.googleapis.com';
          
          const url = `${baseURL}/v1beta/models/${model}:embedContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              content: {
                parts: [{ text: Array.isArray(options.input) ? options.input.join(' ') : options.input }],
              },
            }),
          });

          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Google Embedding API error: ${errText}`);
          }

          const data = await response.json();
          return {
            data: [
              {
                embedding: data.embedding?.values || [],
                index: 0,
              },
            ],
          };
        } else {
          // Standard OpenAI-compatible embedding format
          const response = await this.client!.embeddings.create({
            model,
            input: options.input,
          });
          return response;
        }
      } catch (error: any) {
        this.logger.error(
          `${this.activeProvider} API embedding generation failed: ${error.message}`,
        );
        throw error;
      }
    });
  }

  /**
   * Get the current state of the circuit breaker.
   */
  getCircuitBreakerState(): CircuitBreakerState {
    return this.circuitBreaker.getState();
  }

  /**
   * Get circuit breaker metrics for monitoring.
   */
  getCircuitBreakerMetrics() {
    return this.circuitBreaker.getMetrics();
  }

  /**
   * Check if the service is available (circuit breaker not open).
   */
  isAvailable(): boolean {
    return this.circuitBreaker.canExecute();
  }

  /**
   * Wait until a rate limit slot is available.
   * Implements a sliding window rate limiter: 30 requests per 60 seconds.
   */
  protected async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    const windowStart = now - 60_000;

    // Remove timestamps outside the current window
    this.requestTimestamps = this.requestTimestamps.filter(
      (ts) => ts > windowStart,
    );

    if (this.requestTimestamps.length >= this.maxRequestsPerMinute) {
      // Calculate wait time until the oldest request in the window expires
      const oldestInWindow = this.requestTimestamps[0];
      const waitMs = oldestInWindow + 60_000 - now + 10; // +10ms buffer

      this.logger.warn(
        `Rate limit reached (${this.maxRequestsPerMinute} req/min). Waiting ${waitMs}ms...`,
      );

      await this.sleep(waitMs);

      // Clean up again after waiting
      this.requestTimestamps = this.requestTimestamps.filter(
        (ts) => ts > Date.now() - 60_000,
      );
    }
  }

  protected recordRequest(): void {
    this.requestTimestamps.push(Date.now());
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
