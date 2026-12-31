import { apiClient } from '../api-client';
import { AiSettings, ConnectionTestResult } from '../../types/ai-settings';

export const aiSettingsApi = {
  getSettings: async (provider?: string): Promise<AiSettings | null> => {
    return apiClient.get<AiSettings | null>('/ai-settings', provider ? { provider } : undefined);
  },

  upsertSettings: async (settings: AiSettings): Promise<AiSettings> => {
    return apiClient.put<AiSettings>('/ai-settings', settings);
  },

  testConnection: async (params: {
    provider: string;
    apiKey: string;
    baseUrl: string;
    chatModel: string;
  }): Promise<ConnectionTestResult> => {
    return apiClient.post<ConnectionTestResult>('/ai-settings/test', params);
  },
};
