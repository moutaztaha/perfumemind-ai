'use client';

import React, { useState, useRef, useEffect } from 'react';
import { AI_PROVIDERS } from '@/lib/constants/ai-providers';
import { ChevronDown, Search, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModelSelectProps {
  providerId: string;
  value: string;
  onChange: (model: string) => void;
  label: string;
  isEmbedding?: boolean;
}

export function ModelSelect({ providerId, value, onChange, label, isEmbedding = false }: ModelSelectProps) {
  const provider = AI_PROVIDERS.find((p) => p.id === providerId);
  const models = provider
    ? isEmbedding
      ? provider.embeddingModels
      : provider.chatModels
    : [];

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Focus search when dropdown opens
  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 50);
    }
  }, [open]);

  const filtered = search.trim()
    ? models.filter((m) => m.toLowerCase().includes(search.toLowerCase()))
    : models;

  const handleSelect = (model: string) => {
    onChange(model);
    setOpen(false);
    setSearch('');
  };

  // Group models by vendor prefix
  const grouped = filtered.reduce<Record<string, string[]>>((acc, model) => {
    const vendor = model.split('/')[0];
    if (!acc[vendor]) acc[vendor] = [];
    acc[vendor].push(model);
    return acc;
  }, {});

  return (
    <div className="space-y-2" ref={containerRef}>
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-foreground-subtle">{label}</label>
        <span className="text-[10px] text-foreground-muted font-medium uppercase tracking-wider">
          Custom input supported
        </span>
      </div>

      {/* Trigger / custom input row */}
      <div className="flex gap-2">
        {/* Free-text input — always editable */}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isEmbedding ? 'e.g. nvidia/nv-embedqa-e5-v5' : 'e.g. meta/llama-3.1-70b-instruct'}
          className={cn(
            'flex-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-foreground outline-none transition-all duration-200',
            'focus:border-purple-500/50 focus:bg-white/[0.04] focus:ring-1 focus:ring-purple-500/50',
            'placeholder:text-foreground-muted',
          )}
        />

        {/* Dropdown toggle — only shown when there are models */}
        {models.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-xs font-semibold text-foreground-subtle transition-all duration-200',
              'hover:bg-white/[0.05] hover:text-foreground hover:border-purple-500/30',
              open && 'border-purple-500/40 bg-purple-500/5 text-purple-300',
            )}
            title="Browse available models"
          >
            <ChevronDown
              size={14}
              className={cn('transition-transform duration-200', open && 'rotate-180')}
            />
            <span className="hidden sm:inline">Browse</span>
          </button>
        )}
      </div>

      {/* Dropdown panel */}
      {open && models.length > 0 && (
        <div className="relative z-50">
          <div className="absolute top-1 left-0 right-0 rounded-xl border border-white/[0.08] bg-[#0f0f14] shadow-2xl shadow-black/60 overflow-hidden">
            {/* Search bar */}
            <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5">
              <Search size={13} className="shrink-0 text-foreground-muted" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${models.length} models...`}
                className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground-muted"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-[10px] text-foreground-muted hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Model list */}
            <div className="max-h-72 overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-foreground-muted">
                  No models match "{search}"
                </div>
              ) : search.trim() ? (
                // Flat list when searching
                <div className="py-1">
                  {filtered.map((model) => (
                    <ModelOption
                      key={model}
                      model={model}
                      selected={value === model}
                      onSelect={handleSelect}
                    />
                  ))}
                </div>
              ) : (
                // Grouped by vendor when browsing
                Object.entries(grouped).map(([vendor, vendorModels]) => (
                  <div key={vendor}>
                    <div className="sticky top-0 bg-[#0f0f14] px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-foreground-muted border-b border-white/[0.04]">
                      {vendor}
                    </div>
                    {vendorModels.map((model) => (
                      <ModelOption
                        key={model}
                        model={model}
                        selected={value === model}
                        onSelect={handleSelect}
                      />
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-white/[0.06] px-3 py-2 text-[10px] text-foreground-muted">
              {filtered.length} model{filtered.length !== 1 ? 's' : ''} available · Type above to use a custom model ID
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModelOption({
  model,
  selected,
  onSelect,
}: {
  model: string;
  selected: boolean;
  onSelect: (m: string) => void;
}) {
  // Show just the model name part (after vendor/)
  const parts = model.split('/');
  const modelName = parts.length > 1 ? parts.slice(1).join('/') : model;
  const vendor = parts.length > 1 ? parts[0] : '';

  return (
    <button
      type="button"
      onClick={() => onSelect(model)}
      className={cn(
        'flex w-full items-center justify-between px-4 py-2 text-left text-sm transition-colors duration-100',
        selected
          ? 'bg-purple-500/10 text-purple-300'
          : 'text-foreground-subtle hover:bg-white/[0.04] hover:text-foreground',
      )}
    >
      <span className="truncate">
        {vendor && (
          <span className="mr-1.5 text-[10px] text-foreground-muted">{vendor}/</span>
        )}
        <span>{modelName}</span>
      </span>
      {selected && <Check size={13} className="shrink-0 text-purple-400" />}
    </button>
  );
}
