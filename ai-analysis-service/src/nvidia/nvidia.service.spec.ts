import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NvidiaService } from './nvidia.service';
import { CircuitBreakerState } from '../common/circuit-breaker';

describe('NvidiaService / AiProviderService', () => {
  let service: NvidiaService;
  let mockConfig: Record<string, string>;

  const mockFetch = jest.fn();
  const originalFetch = global.fetch;

  beforeAll(() => {
    global.fetch = mockFetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  beforeEach(async () => {
    mockFetch.mockReset();
    mockConfig = {
      NVIDIA_API_KEY: 'test-key',
      NVIDIA_API_BASE_URL: 'https://integrate.api.nvidia.com/v1',
      NVIDIA_CHAT_MODEL: 'meta/llama-3.1-70b-instruct',
      NVIDIA_EMBEDDING_MODEL: 'nvidia/nv-embedqa-e5-v5',
      API_SERVER_URL: 'http://localhost:4000',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NvidiaService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultVal?: any) => mockConfig[key] ?? defaultVal),
          },
        },
      ],
    }).compile();

    service = module.get<NvidiaService>(NvidiaService);
  });

  describe('initialization and fallbacks', () => {
    it('should be defined', () => {
      expect(service).toBeDefined();
    });

    it('should fetch settings from API server first', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          id: '1',
          provider: 'OpenAI',
          apiKey: 'sk-123456',
          baseUrl: 'https://api.openai.com/v1',
          chatModel: 'gpt-4o',
          embeddingModel: 'text-embedding-3-small',
          isActive: true,
        }),
      });

      await service.initializeClient();

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:4000/api/ai-settings/decrypted',
        expect.any(Object),
      );
      expect((service as any).activeProvider).toBe('OpenAI');
      expect((service as any).chatModel).toBe('gpt-4o');
    });

    it('should fallback to env variables if API server fetch fails', async () => {
      mockFetch.mockRejectedValue(new Error('Connection refused'));

      await service.initializeClient();

      expect((service as any).activeProvider).toBe('NVIDIA');
      expect((service as any).chatModel).toBe('meta/llama-3.1-70b-instruct');
      expect(service.isAvailable()).toBe(true);
    });
  });

  describe('circuit breaker and rates', () => {
    it('should start in CLOSED state', () => {
      expect(service.getCircuitBreakerState()).toBe(CircuitBreakerState.CLOSED);
    });

    it('should expose metrics', () => {
      const metrics = service.getCircuitBreakerMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
      expect(metrics.failureCount).toBe(0);
    });
  });

  describe('chatCompletion mapping for Anthropic and Google', () => {
    it('should transform Anthropic response format into OpenAI-compatible format', async () => {
      // Mock db settings to Anthropic
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          provider: 'Anthropic',
          apiKey: 'sk-ant-123',
          baseUrl: 'https://api.anthropic.com',
          chatModel: 'claude-3-5-sonnet',
          isActive: true,
        }),
      });

      await service.initializeClient();

      // Mock fetch inside chatCompletion
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({
          content: [{ text: 'Anthropic Hello!' }],
        }),
      });

      const response = await service.chatCompletion({
        messages: [{ role: 'user', content: 'Hi' }],
      });

      expect(response.choices[0].message.content).toBe('Anthropic Hello!');
    });

    it('should transform Google Gemini response format into OpenAI-compatible format', async () => {
      // Mock db settings to Google
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          provider: 'Google',
          apiKey: 'AIzaSy-123',
          baseUrl: 'https://generativelanguage.googleapis.com',
          chatModel: 'gemini-1.5-flash',
          isActive: true,
        }),
      });

      await service.initializeClient();

      // Mock fetch inside chatCompletion
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({
          candidates: [
            {
              content: {
                parts: [{ text: 'Gemini Hello!' }],
              },
            },
          ],
        }),
      });

      const response = await service.chatCompletion({
        messages: [{ role: 'user', content: 'Hi' }],
      });

      expect(response.choices[0].message.content).toBe('Gemini Hello!');
    });
  });
});
