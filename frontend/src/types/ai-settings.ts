export type AiProvider = 'NVIDIA' | 'OpenAI' | 'Anthropic' | 'Google' | 'Custom';

export interface AiSettings {
  id?: string;
  provider: string;
  apiKey: string;
  baseUrl: string;
  chatModel: string;
  embeddingModel?: string | null;
  isActive: boolean;
  lastTestAt?: string | null;
  lastTestStatus?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConnectionTestResult {
  success: boolean;
  status: 'success' | 'failed' | 'timeout';
  responseTimeMs?: number;
  error?: string;
}
