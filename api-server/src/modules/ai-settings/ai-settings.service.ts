import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { EncryptionService } from '../../common/services/encryption.service';
import { CreateAiSettingsDto, TestConnectionDto } from './ai-settings.dto';
import { MaskedAiSettings, ConnectionTestResult } from './ai-settings.interfaces';

@Injectable()
export class AiSettingsService {
  private readonly logger = new Logger(AiSettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Helper to determine if an API key is masked.
   */
  isMasked(key: string): boolean {
    return typeof key === 'string' && key.includes('...');
  }

  /**
   * Masks the API key, showing only prefix and last 4 characters.
   */
  maskApiKey(key: string): string {
    if (!key) return '';
    if (key.length <= 8) return '****';
    
    const lastFour = key.slice(-4);
    if (key.startsWith('nvapi-')) {
      return `nvapi-...${lastFour}`;
    }
    if (key.startsWith('sk-proj-')) {
      return `sk-proj-...${lastFour}`;
    }
    if (key.startsWith('sk-')) {
      return `sk-...${lastFour}`;
    }
    return `...${lastFour}`;
  }

  /**
   * Retrieves the active AI settings or specific provider settings (masked).
   */
  async getSettings(provider?: string): Promise<MaskedAiSettings | null> {
    const where = provider ? { provider } : { isActive: true };
    const settings = await this.prisma.aiSettings.findFirst({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    if (!settings) {
      return null;
    }

    let apiKey = '';
    try {
      const decrypted = this.encryptionService.decrypt(settings.apiKeyEnc);
      apiKey = this.maskApiKey(decrypted);
    } catch (e: any) {
      this.logger.warn(`Failed to decrypt API key for ${settings.provider}: ${e.message}`);
      apiKey = 'Failed to decrypt';
    }

    return {
      ...settings,
      apiKey,
    };
  }

  /**
   * Retrieves the raw active settings with decrypted API key.
   * For internal service use only.
   */
  async getDecryptedSettings(): Promise<any | null> {
    const settings = await this.prisma.aiSettings.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });

    if (!settings) {
      return null;
    }

    const decryptedKey = this.encryptionService.decrypt(settings.apiKeyEnc);
    return {
      ...settings,
      apiKey: decryptedKey,
    };
  }

  /**
   * Upserts the AI settings for a provider.
   */
  async upsertSettings(dto: CreateAiSettingsDto): Promise<MaskedAiSettings> {
    let apiKeyEnc = '';

    if (this.isMasked(dto.apiKey)) {
      // It's a placeholder, fetch the existing configuration
      const existing = await this.prisma.aiSettings.findFirst({
        where: { provider: dto.provider },
      });
      if (!existing) {
        throw new BadRequestException(`Cannot use masked API key for new configuration of provider ${dto.provider}`);
      }
      apiKeyEnc = existing.apiKeyEnc;
    } else {
      apiKeyEnc = this.encryptionService.encrypt(dto.apiKey);
    }

    const isActive = dto.isActive ?? true;

    // Use transaction to ensure only one active provider exists
    const settings = await this.prisma.$transaction(async (tx) => {
      if (isActive) {
        // Deactivate all others
        await tx.aiSettings.updateMany({
          where: { provider: { not: dto.provider } },
          data: { isActive: false },
        });
      }

      const existing = await tx.aiSettings.findFirst({
        where: { provider: dto.provider },
      });

      if (existing) {
        return tx.aiSettings.update({
          where: { id: existing.id },
          data: {
            apiKeyEnc,
            baseUrl: dto.baseUrl,
            chatModel: dto.chatModel,
            embeddingModel: dto.embeddingModel || null,
            isActive,
          },
        });
      } else {
        return tx.aiSettings.create({
          data: {
            provider: dto.provider,
            apiKeyEnc,
            baseUrl: dto.baseUrl,
            chatModel: dto.chatModel,
            embeddingModel: dto.embeddingModel || null,
            isActive,
          },
        });
      }
    });

    // Emit event locally in the API server process
    this.eventEmitter.emit('ai-settings.changed', {
      provider: settings.provider,
      chatModel: settings.chatModel,
      isActive: settings.isActive,
    });

    // Trigger webhook notification to the AI Analysis Service process
    if (settings.isActive) {
      await this.notifyAiAnalysisService();
    }

    return {
      ...settings,
      apiKey: this.maskApiKey(this.encryptionService.decrypt(settings.apiKeyEnc)),
    };
  }

  /**
   * Notify the separate ai-analysis-service process via Webhook to reload settings.
   */
  private async notifyAiAnalysisService(): Promise<void> {
    const aiServiceBaseUrl = this.configService.get<string>('services.aiAnalysisService') || 'http://localhost:4002';
    
    try {
      this.logger.log(`Notifying AI Analysis Service at ${aiServiceBaseUrl}/api/ai-settings/reload`);
      const response = await fetch(`${aiServiceBaseUrl}/api/ai-settings/reload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timestamp: Date.now() }),
      });
      if (response.ok) {
        this.logger.log('AI Analysis Service successfully notified of settings change.');
      } else {
        this.logger.warn(`AI Analysis Service returned status ${response.status} upon reload request.`);
      }
    } catch (error: any) {
      this.logger.warn(`Failed to connect to AI Analysis Service: ${error.message}. Settings will apply upon AI service restart.`);
    }
  }

  /**
   * Runs a connection test using the provided settings.
   */
  async testConnection(dto: TestConnectionDto): Promise<ConnectionTestResult> {
    // Validate baseUrl before attempting any fetch
    const baseUrl = (dto.baseUrl || '').trim().replace(/\/+$/, ''); // trim + strip trailing slashes

    if (!baseUrl) {
      return {
        success: false,
        status: 'failed',
        responseTimeMs: 0,
        error: 'API Base URL is required. Please enter a valid URL (e.g. https://integrate.api.nvidia.com/v1).',
      };
    }

    try {
      new URL(baseUrl); // throws if invalid
    } catch {
      return {
        success: false,
        status: 'failed',
        responseTimeMs: 0,
        error: `Invalid API Base URL: "${baseUrl}". URL must start with http:// or https:// and contain a valid host.`,
      };
    }

    if (!dto.apiKey || !dto.apiKey.trim()) {
      return {
        success: false,
        status: 'failed',
        responseTimeMs: 0,
        error: 'API Key is required to test the connection.',
      };
    }

    let apiKey = dto.apiKey;

    if (this.isMasked(apiKey)) {
      const existing = await this.prisma.aiSettings.findFirst({
        where: { provider: dto.provider },
      });
      if (!existing) {
        throw new BadRequestException(`No existing credentials found to decrypt for provider ${dto.provider}`);
      }
      apiKey = this.encryptionService.decrypt(existing.apiKeyEnc);
    }

    const start = Date.now();
    let status: 'success' | 'failed' | 'timeout' = 'success';
    let errorMsg = '';

    try {
      const providerUpper = dto.provider.toUpperCase();
      let response: Response;

      if (providerUpper === 'ANTHROPIC') {
        response = await fetch(`${baseUrl}/v1/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: dto.chatModel,
            messages: [{ role: 'user', content: 'Ping' }],
            max_tokens: 1,
          }),
          signal: AbortSignal.timeout(10000),
        });
      } else if (providerUpper === 'GOOGLE') {
        const url = baseUrl.includes('googleapis.com')
          ? `${baseUrl}/v1beta/models/${dto.chatModel}:generateContent?key=${apiKey}`
          : `${baseUrl}?key=${apiKey}`;

        response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Ping' }] }],
          }),
          signal: AbortSignal.timeout(10000),
        });
      } else {
        // OpenAI / NVIDIA / Custom (OpenAI compatible)
        // Use /models endpoint first — it's a fast auth check with no inference cost
        // Fall back to a minimal chat completion if /models returns 404
        const modelsResponse = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        });

        // If /models works (200 or 404 — 404 means auth passed but endpoint not supported)
        if (modelsResponse.ok || modelsResponse.status === 404) {
          response = modelsResponse;
        } else if (modelsResponse.status === 401 || modelsResponse.status === 403) {
          // Auth failure — no need to try chat completions
          response = modelsResponse;
        } else {
          // Try a minimal chat completion as fallback
          response = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: dto.chatModel,
              messages: [{ role: 'user', content: 'Hi' }],
              max_tokens: 1,
            }),
            signal: AbortSignal.timeout(15000),
          });
        }
      }

      const responseTimeMs = Date.now() - start;

      // 200 = success, 404 = auth ok but endpoint not found (still a valid connection)
      if (!response.ok && response.status !== 404) {
        const text = await response.text();
        let message = 'Provider returned error status';
        try {
          const parsed = JSON.parse(text);
          message = parsed?.error?.message || parsed?.message || text || message;
        } catch {
          message = text || message;
        }
        throw new Error(message);
      }

      // If database settings exist for this provider, update lastTest status
      const existingSettings = await this.prisma.aiSettings.findFirst({
        where: { provider: dto.provider },
      });
      if (existingSettings) {
        await this.prisma.aiSettings.update({
          where: { id: existingSettings.id },
          data: {
            lastTestAt: new Date(),
            lastTestStatus: 'success',
          },
        });
      }

      return {
        success: true,
        status: 'success',
        responseTimeMs,
      };

    } catch (e: any) {
      const responseTimeMs = Date.now() - start;
      errorMsg = e.message || String(e);

      if (e.name === 'TimeoutError' || errorMsg.includes('timeout') || errorMsg.includes('Abort')) {
        status = 'timeout';
      } else {
        status = 'failed';
      }

      // Update database settings status if it exists
      const existingSettings = await this.prisma.aiSettings.findFirst({
        where: { provider: dto.provider },
      });
      if (existingSettings) {
        await this.prisma.aiSettings.update({
          where: { id: existingSettings.id },
          data: {
            lastTestAt: new Date(),
            lastTestStatus: status,
          },
        });
      }

      return {
        success: false,
        status,
        responseTimeMs,
        error: errorMsg,
      };
    }
  }
}
