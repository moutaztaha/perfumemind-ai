'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ProviderSelect } from './ProviderSelect';
import { ModelSelect } from './ModelSelect';
import { AI_PROVIDERS } from '@/lib/constants/ai-providers';
import { aiSettingsApi } from '@/lib/api/ai-settings';
import { AiSettings, ConnectionTestResult } from '@/types/ai-settings';
import {
  Eye, EyeOff, Save, ShieldCheck, HelpCircle,
  Activity, CheckCircle2, AlertCircle, RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function AiSettingsForm() {
  const [provider, setProvider] = useState<string>('NVIDIA');
  const [apiKey, setApiKey] = useState<string>('');
  const [baseUrl, setBaseUrl] = useState<string>('');
  const [chatModel, setChatModel] = useState<string>('');
  const [embeddingModel, setEmbeddingModel] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);

  // UI state
  const [showKey, setShowKey] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);

  // Status state
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const activeProviderConstant = AI_PROVIDERS.find((p) => p.id === provider);

  // Load settings for the selected provider
  const loadProviderSettings = useCallback(async (selectedProvider: string) => {
    setIsLoading(true);
    setTestResult(null);
    setFeedback(null);

    try {
      // Try to load saved settings for this provider
      let data: AiSettings | null = null;
      try {
        data = await aiSettingsApi.getSettings(selectedProvider);
      } catch (err: any) {
        // 404 means no settings saved yet — that's fine, use defaults
        if (err?.status !== 404) throw err;
      }

      if (data && data.provider) {
        // Saved settings found — populate form
        setApiKey(data.apiKey ?? '');
        setBaseUrl(data.baseUrl ?? '');
        setChatModel(data.chatModel ?? '');
        setEmbeddingModel(data.embeddingModel ?? '');
        setIsActive(data.isActive ?? true);

        if (data.lastTestStatus) {
          setTestResult({
            success: data.lastTestStatus === 'success',
            status: data.lastTestStatus as ConnectionTestResult['status'],
          });
        }
      } else {
        // No saved settings — load provider defaults
        const defaults = AI_PROVIDERS.find((p) => p.id === selectedProvider);
        setApiKey('');
        setBaseUrl(defaults?.defaultBaseUrl ?? '');
        setChatModel(defaults?.chatModels[0] ?? '');
        setEmbeddingModel(defaults?.embeddingModels[0] ?? '');
        setIsActive(true);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load settings.' });
      // Still populate defaults so the form is usable
      const defaults = AI_PROVIDERS.find((p) => p.id === selectedProvider);
      setBaseUrl(defaults?.defaultBaseUrl ?? '');
      setChatModel(defaults?.chatModels[0] ?? '');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load on mount and when provider tab changes
  useEffect(() => {
    loadProviderSettings(provider);
  }, [provider, loadProviderSettings]);

  const handleProviderChange = (newProvider: string) => {
    setProvider(newProvider);
  };

  const resetBaseUrl = () => {
    if (activeProviderConstant) {
      setBaseUrl(activeProviderConstant.defaultBaseUrl);
    }
  };

  const handleTestConnection = async () => {
    const trimmedBaseUrl = baseUrl.trim();
    const trimmedApiKey = apiKey.trim();
    const trimmedChatModel = chatModel.trim();

    if (!trimmedApiKey) {
      setFeedback({ type: 'error', message: 'API Key is required to test the connection.' });
      return;
    }
    if (!trimmedBaseUrl) {
      setFeedback({ type: 'error', message: 'API Base URL is required to test the connection.' });
      return;
    }
    if (!trimmedChatModel) {
      setFeedback({ type: 'error', message: 'Chat Model is required to test the connection.' });
      return;
    }

    // Basic URL validation before sending to backend
    try {
      new URL(trimmedBaseUrl);
    } catch {
      setFeedback({
        type: 'error',
        message: `Invalid Base URL: "${trimmedBaseUrl}". Must start with http:// or https://.`,
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    setFeedback(null);

    try {
      const res = await aiSettingsApi.testConnection({
        provider,
        apiKey: trimmedApiKey,
        baseUrl: trimmedBaseUrl,
        chatModel: trimmedChatModel,
      });

      setTestResult(res);
      if (res.success) {
        setFeedback({
          type: 'success',
          message: `Connection successful! Response time: ${res.responseTimeMs}ms`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.error || 'Connection failed. Please verify your credentials and Base URL.',
        });
      }
    } catch (err: any) {
      const msg = err?.message || 'Connection test failed. Check that the API server is running.';
      setTestResult({ success: false, status: 'failed', error: msg });
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedApiKey = apiKey.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const trimmedChatModel = chatModel.trim();

    if (!trimmedApiKey) {
      setFeedback({ type: 'error', message: 'API Key is required.' });
      return;
    }
    if (!trimmedBaseUrl) {
      setFeedback({ type: 'error', message: 'API Base URL is required.' });
      return;
    }
    if (!trimmedChatModel) {
      setFeedback({ type: 'error', message: 'Chat Model is required.' });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const payload: AiSettings = {
        provider,
        apiKey: trimmedApiKey,
        baseUrl: trimmedBaseUrl,
        chatModel: trimmedChatModel,
        embeddingModel: embeddingModel.trim() || null,
        isActive,
      };

      const result = await aiSettingsApi.upsertSettings(payload);
      // Update local API key with the masked placeholder returned by the server
      if (result?.apiKey) setApiKey(result.apiKey);
      setFeedback({ type: 'success', message: 'Settings saved successfully!' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save settings.' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.01]">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 animate-spin text-purple-400" />
          <p className="text-sm text-foreground-subtle">Loading provider configuration...</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* 1. Provider Select */}
      <ProviderSelect selectedProvider={provider} onSelect={handleProviderChange} />

      {/* 2. Form Settings Card */}
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.01] p-6 shadow-xl backdrop-blur-md">
        <div className="mb-6 flex items-center justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-purple-400" size={20} />
            <h2 className="text-base font-semibold text-foreground">
              Credentials & Endpoint Setup
            </h2>
          </div>
          {isActive ? (
            <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/20">
              Active Provider
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-white/[0.04] px-2.5 py-0.5 text-xs font-semibold text-foreground-subtle border border-white/[0.06]">
              Inactive Provider
            </span>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* API Key */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-foreground-subtle">
              API Authorization Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={activeProviderConstant?.placeholderKey || 'API Secret Key'}
                className={cn(
                  'w-full rounded-lg border border-white/[0.08] bg-white/[0.02] pl-4 pr-12 py-2.5 text-sm text-foreground outline-none transition-all duration-200',
                  'focus:border-purple-500/50 focus:bg-white/[0.04] focus:ring-1 focus:ring-purple-500/50',
                )}
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-foreground-subtle hover:text-foreground transition-colors"
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-[10px] text-foreground-muted flex items-start gap-1">
              <HelpCircle size={12} className="mt-0.5 shrink-0" />
              <span>Keys are saved encrypted using AES-256-GCM and never displayed raw.</span>
            </p>
          </div>

          {/* Base URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-foreground-subtle">
                API Base URL Endpoint
              </label>
              <button
                type="button"
                onClick={resetBaseUrl}
                className="text-[10px] font-semibold text-purple-400 hover:text-purple-300 transition-colors uppercase tracking-wider"
              >
                Reset to Default
              </button>
            </div>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://..."
              className={cn(
                'w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-foreground outline-none transition-all duration-200',
                'focus:border-purple-500/50 focus:bg-white/[0.04] focus:ring-1 focus:ring-purple-500/50',
              )}
            />
          </div>

          {/* Chat Model */}
          <ModelSelect
            providerId={provider}
            value={chatModel}
            onChange={setChatModel}
            label="Chat Completion Model"
          />

          {/* Embedding Model */}
          {activeProviderConstant && activeProviderConstant.embeddingModels.length > 0 ? (
            <ModelSelect
              providerId={provider}
              value={embeddingModel}
              onChange={setEmbeddingModel}
              label="Embedding Model (Optional)"
              isEmbedding={true}
            />
          ) : (
            <div className="flex flex-col justify-end p-4 rounded-lg bg-white/[0.01] border border-white/[0.04] opacity-60">
              <p className="text-xs text-foreground-muted">
                Embeddings are handled by local models or the core search service. Chat completion model is sufficient.
              </p>
            </div>
          )}
        </div>

        {/* Active Provider Toggle */}
        <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4">
          <div className="space-y-0.5">
            <span className="text-sm font-semibold text-foreground">Set as active provider</span>
            <p className="text-xs text-foreground-subtle">
              Enabling this will set this provider as the active engine for AI recommendations.
            </p>
          </div>
          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="sr-only peer"
            />
            <div className="peer h-6 w-11 rounded-full bg-white/[0.08] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-foreground-subtle after:transition-all peer-checked:bg-purple-500 peer-checked:after:translate-x-full peer-checked:after:bg-white border border-white/[0.06] peer-focus:outline-none" />
          </label>
        </div>
      </div>

      {/* 3. Connection Test Result */}
      {testResult && (
        <div
          className={cn(
            'flex items-start gap-3 rounded-xl border p-4 backdrop-blur-md transition-all duration-300',
            testResult.success
              ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-300'
              : testResult.status === 'timeout'
              ? 'border-amber-500/20 bg-amber-500/5 text-amber-300'
              : 'border-rose-500/20 bg-rose-500/5 text-rose-300',
          )}
        >
          {testResult.success ? (
            <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-400" size={18} />
          ) : (
            <AlertCircle className="mt-0.5 shrink-0 text-rose-400" size={18} />
          )}
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">
              {testResult.success
                ? 'Connection Verification Passed'
                : testResult.status === 'timeout'
                ? 'Connection Request Timed Out'
                : 'Connection Verification Failed'}
            </h4>
            <p className="text-xs leading-relaxed opacity-90">{feedback?.message}</p>
            {testResult.success && testResult.responseTimeMs != null && (
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-white/10 px-2 py-0.5 rounded">
                Latency: {testResult.responseTimeMs}ms
              </span>
            )}
          </div>
        </div>
      )}

      {/* 4. Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-white/[0.06] pt-6">
        {/* Inline error/success when no test result panel */}
        {feedback && !testResult && (
          <div
            className={cn(
              'mr-auto flex items-center gap-2 text-xs',
              feedback.type === 'success' ? 'text-emerald-400' : 'text-rose-400',
            )}
          >
            {feedback.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleTestConnection}
          disabled={isTesting || isSaving}
          className={cn(
            'flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-white/10 px-5 py-2.5 text-sm font-semibold transition-all duration-200',
            'hover:bg-white/[0.05] hover:text-white',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {isTesting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Activity size={16} />}
          <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
        </button>

        <button
          type="submit"
          disabled={isSaving || isTesting}
          className={cn(
            'flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg transition-all duration-200',
            'hover:from-purple-500 hover:to-indigo-500 hover:shadow-purple-500/20',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save size={16} />}
          <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
        </button>
      </div>
    </form>
  );
}
