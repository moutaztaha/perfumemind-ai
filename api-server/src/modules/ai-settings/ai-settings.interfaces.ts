export type AiProvider = 'NVIDIA' | 'OpenAI' | 'Anthropic' | 'Google' | 'Custom';

export interface AiProviderConfig {
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  chatModel: string;
  embeddingModel?: string | null;
  isActive: boolean;
}

export interface MaskedAiSettings {
  id: string;
  provider: string;
  apiKey: string; // masked representation
  baseUrl: string;
  chatModel: string;
  embeddingModel?: string | null;
  isActive: boolean;
  lastTestAt?: Date | null;
  lastTestStatus?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConnectionTestResult {
  success: boolean;
  status: 'success' | 'failed' | 'timeout';
  responseTimeMs?: number;
  error?: string;
}
