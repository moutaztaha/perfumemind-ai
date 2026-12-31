import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException } from '@nestjs/common';
import { AiSettingsService } from './ai-settings.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EncryptionService } from '../../common/services/encryption.service';

describe('AiSettingsService', () => {
  let service: AiSettingsService;

  const mockPrisma: any = {
    aiSettings: {
      findFirst: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((cb) => cb(mockPrisma)),
  };

  const mockEncryption = {
    encrypt: jest.fn((val) => `enc:${val}`),
    decrypt: jest.fn((val) => val.replace('enc:', '')),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const mockConfig = {
    get: jest.fn((key) => {
      if (key === 'services.aiAnalysisService') return 'http://mock-ai-service:4002';
      return '';
    }),
  };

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
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiSettingsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EncryptionService, useValue: mockEncryption },
        { provide: ConfigService, useValue: mockConfig },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<AiSettingsService>(AiSettingsService);
  });

  describe('isMasked', () => {
    it('should return true if string contains ...', () => {
      expect(service.isMasked('nvapi-...abcd')).toBe(true);
      expect(service.isMasked('sk-...1234')).toBe(true);
      expect(service.isMasked('plain-key')).toBe(false);
    });
  });

  describe('maskApiKey', () => {
    it('should mask NVIDIA keys', () => {
      expect(service.maskApiKey('nvapi-1234567890abcdef')).toBe('nvapi-...cdef');
    });

    it('should mask standard keys', () => {
      expect(service.maskApiKey('my-secret-key-12345')).toBe('...2345');
    });

    it('should return empty for empty input', () => {
      expect(service.maskApiKey('')).toBe('');
    });
  });

  describe('getSettings', () => {
    it('should return masked active settings', async () => {
      const mockDbRecord = {
        id: '1',
        provider: 'OpenAI',
        apiKeyEnc: 'enc:sk-1234567890abcdef',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
        embeddingModel: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.aiSettings.findFirst.mockResolvedValue(mockDbRecord);

      const result = await service.getSettings();
      expect(result).toBeDefined();
      expect(result!.apiKey).toBe('sk-...cdef');
      expect(mockPrisma.aiSettings.findFirst).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' },
      });
    });

    it('should return null if no settings found', async () => {
      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);
      const result = await service.getSettings();
      expect(result).toBeNull();
    });
  });

  describe('getDecryptedSettings', () => {
    it('should return raw decrypted settings', async () => {
      const mockDbRecord = {
        id: '1',
        provider: 'OpenAI',
        apiKeyEnc: 'enc:sk-1234567890abcdef',
        isActive: true,
      };

      mockPrisma.aiSettings.findFirst.mockResolvedValue(mockDbRecord);

      const result = await service.getDecryptedSettings();
      expect(result.apiKey).toBe('sk-1234567890abcdef');
    });
  });

  describe('upsertSettings', () => {
    it('should create new settings if none exist', async () => {
      const dto = {
        provider: 'OpenAI',
        apiKey: 'sk-1234567890abcdef',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
        isActive: true,
      };

      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);
      mockPrisma.aiSettings.create.mockResolvedValue({
        id: 'new-id',
        provider: 'OpenAI',
        apiKeyEnc: 'enc:sk-1234567890abcdef',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
        isActive: true,
      });

      // Mock webhook notify fetch
      mockFetch.mockResolvedValue({ ok: true });

      const result = await service.upsertSettings(dto);
      expect(result.id).toBe('new-id');
      expect(mockEncryption.encrypt).toHaveBeenCalledWith('sk-1234567890abcdef');
      expect(mockPrisma.aiSettings.create).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('ai-settings.changed', expect.any(Object));
      expect(mockFetch).toHaveBeenCalled();
    });

    it('should update existing settings using existing key if placeholder is passed', async () => {
      const dto = {
        provider: 'OpenAI',
        apiKey: 'sk-...cdef',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o-mini',
        isActive: true,
      };

      const existingRecord = {
        id: '1',
        provider: 'OpenAI',
        apiKeyEnc: 'enc:sk-1234567890abcdef',
      };

      mockPrisma.aiSettings.findFirst.mockResolvedValue(existingRecord);
      mockPrisma.aiSettings.update.mockResolvedValue({
        ...existingRecord,
        chatModel: 'gpt-4o-mini',
        isActive: true,
      });

      mockFetch.mockResolvedValue({ ok: true });

      const result = await service.upsertSettings(dto);
      expect(result.chatModel).toBe('gpt-4o-mini');
      expect(mockEncryption.encrypt).not.toHaveBeenCalled(); // API key didn't change
    });

    it('should throw BadRequestException if using masked key on new provider settings', async () => {
      const dto = {
        provider: 'Anthropic',
        apiKey: 'sk-...cdef',
        baseUrl: 'https://api.anthropic.com',
        chatModel: 'claude-3',
        isActive: true,
      };

      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);

      await expect(service.upsertSettings(dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('testConnection', () => {
    it('should return success and response time on successful API request', async () => {
      const dto = {
        provider: 'OpenAI',
        apiKey: 'sk-123456',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        text: jest.fn().mockResolvedValue('{"choices":[]}'),
      });

      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);

      const result = await service.testConnection(dto);
      expect(result.success).toBe(true);
      expect(result.status).toBe('success');
      expect(result.responseTimeMs).toBeDefined();
    });

    it('should fail with error if provider returns error code', async () => {
      const dto = {
        provider: 'OpenAI',
        apiKey: 'sk-123456',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
      };

      mockFetch.mockResolvedValue({
        ok: false,
        text: jest.fn().mockResolvedValue('{"error":{"message":"Invalid key"}}'),
      });

      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);

      const result = await service.testConnection(dto);
      expect(result.success).toBe(false);
      expect(result.status).toBe('failed');
      expect(result.error).toBe('Invalid key');
    });

    it('should timeout and report timeout status if fetch aborts', async () => {
      const dto = {
        provider: 'OpenAI',
        apiKey: 'sk-123456',
        baseUrl: 'https://api.openai.com/v1',
        chatModel: 'gpt-4o',
      };

      const timeoutError = new Error('The operation was aborted due to timeout');
      timeoutError.name = 'TimeoutError';
      mockFetch.mockRejectedValue(timeoutError);

      mockPrisma.aiSettings.findFirst.mockResolvedValue(null);

      const result = await service.testConnection(dto);
      expect(result.success).toBe(false);
      expect(result.status).toBe('timeout');
    });
  });
});
