'use client';

import React from 'react';
import { AI_PROVIDERS, ProviderConstant } from '@/lib/constants/ai-providers';
import { Sparkles, Terminal, Cpu, Zap, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ProviderSelectProps {
  selectedProvider: string;
  onSelect: (provider: string) => void;
}

const PROVIDER_ICONS: Record<string, React.ComponentType<{ className?: string; size?: number | string }>> = {
  NVIDIA: Cpu,
  OpenAI: Sparkles,
  Anthropic: Zap,
  Google: Settings,
  Custom: Terminal,
};

const PROVIDER_COLORS: Record<string, { bg: string; border: string; text: string; gradient: string }> = {
  NVIDIA: {
    bg: 'bg-lime-500/10',
    border: 'border-lime-500/20',
    text: 'text-lime-400',
    gradient: 'from-lime-500/20 to-emerald-500/5',
  },
  OpenAI: {
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    text: 'text-emerald-400',
    gradient: 'from-emerald-500/20 to-teal-500/5',
  },
  Anthropic: {
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    text: 'text-amber-400',
    gradient: 'from-amber-500/20 to-orange-500/5',
  },
  Google: {
    bg: 'bg-indigo-500/10',
    border: 'border-indigo-500/20',
    text: 'text-indigo-400',
    gradient: 'from-indigo-500/20 to-purple-500/5',
  },
  Custom: {
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/20',
    text: 'text-slate-400',
    gradient: 'from-slate-500/20 to-zinc-500/5',
  },
};

export function ProviderSelect({ selectedProvider, onSelect }: ProviderSelectProps) {
  return (
    <div className="space-y-3">
      <label className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
        Select AI Provider
      </label>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {AI_PROVIDERS.map((provider) => {
          const isSelected = selectedProvider === provider.id;
          const Icon = PROVIDER_ICONS[provider.id] || Cpu;
          const colors = PROVIDER_COLORS[provider.id] || PROVIDER_COLORS.Custom;

          return (
            <button
              key={provider.id}
              type="button"
              onClick={() => onSelect(provider.id)}
              className={cn(
                'group relative flex flex-col justify-between overflow-hidden rounded-xl border p-4 text-left transition-all duration-300',
                isSelected
                  ? cn('border-purple-500/40 bg-purple-500/5 shadow-[0_0_20px_rgba(168,85,247,0.1)]')
                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.04]',
              )}
            >
              {/* Background Glow */}
              <div
                className={cn(
                  'absolute -right-12 -top-12 h-24 w-24 rounded-full bg-gradient-to-br opacity-0 transition-opacity duration-500 blur-2xl group-hover:opacity-100',
                  colors.gradient,
                )}
              />

              <div className="flex w-full items-start justify-between gap-3 z-10">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-105',
                      isSelected ? 'bg-purple-500/15 border border-purple-500/20 text-purple-400' : cn(colors.bg, 'border', colors.border, colors.text),
                    )}
                  >
                    <Icon size={20} />
                  </div>
                  <div>
                    <h3 className="font-medium text-foreground transition-colors group-hover:text-white">
                      {provider.name}
                    </h3>
                    <span className="text-[10px] text-foreground-muted uppercase tracking-wider font-semibold">
                      {provider.id}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-500 text-[10px] font-bold text-white shadow-md">
                    ✓
                  </span>
                )}
              </div>

              <p className="mt-3 text-xs text-foreground-subtle leading-relaxed z-10">
                {provider.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
