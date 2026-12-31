'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import Image from 'next/image';
import { Copy, Search, ArrowRight, DollarSign, TrendingDown, Building2, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { useTranslation } from '@/lib/i18n';

interface PerfumeSummary {
  id: string;
  name: string;
  brand: { name: string };
  images: { thumbnailPath: string }[];
  priceMin?: number;
  priceMax?: number;
}

interface CloneRelation {
  id: string;
  confidence: number;
  clone: PerfumeSummary;
}

interface PerfumeWithClones {
  id: string;
  name: string;
  brand: { name: string };
  images: { thumbnailPath: string }[];
  priceMin?: number;
  priceMax?: number;
  clones: CloneRelation[];
}

interface AutocompleteResult {
  id: string;
  name: string;
  brand: string;
}

const renderStars = (rating: number) => {
  const fullStars = Math.floor(rating);
  const hasHalf = rating % 1 !== 0;
  return (
    <div className="flex items-center text-amber-400">
      {Array.from({ length: fullStars }).map((_, i) => (
        <span key={i} className="text-xs">★</span>
      ))}
      {hasHalf && <span className="text-xs">★</span>}
      {Array.from({ length: 5 - fullStars - (hasHalf ? 1 : 0) }).map((_, i) => (
        <span key={i} className="text-xs text-white/[0.12]">★</span>
      ))}
    </div>
  );
};

export default function CloneFinderPage() {
  const { t, isRTL } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerfumeId, setSelectedPerfumeId] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Autocomplete query
  const { data: suggestions } = useQuery({
    queryKey: ['autocomplete', searchQuery],
    queryFn: async () => {
      const res = await apiClient.get<{
        suggestions: { id?: string; type: string; text: string; name?: string; brand?: string }[];
      }>('/search/autocomplete', { q: searchQuery });
      // Filter to perfume entries and map to AutocompleteResult shape
      return (res.suggestions || [])
        .filter((s) => s.type === 'perfume' && s.id)
        .map((s) => ({
          id: s.id!,
          name: s.name || s.text,
          brand: s.brand || '',
        })) as AutocompleteResult[];
    },
    enabled: searchQuery.length >= 2,
  });

  // Clone results query — backend returns array of clone relations; we also load
  // the source perfume to display its name, image, and price for comparison.
  const { data: perfumeSource } = useQuery({
    queryKey: ['perfume-source', selectedPerfumeId],
    queryFn: () =>
      apiClient.get<{
        id: string;
        name: string;
        brand: { name: string };
        images: { thumbnailPath: string }[];
        priceMin?: number;
        priceMax?: number;
      }>(`/perfumes/${selectedPerfumeId}`),
    enabled: !!selectedPerfumeId,
  });

  const { data: cloneList, isLoading: clonesLoading, error: clonesError } = useQuery({
    queryKey: ['perfume-clones', selectedPerfumeId],
    queryFn: () =>
      apiClient.get<CloneRelation[]>(`/perfumes/${selectedPerfumeId}/clones`),
    enabled: !!selectedPerfumeId,
  });

  // AI Overview query
  const { data: aiOverview, isLoading: overviewLoading } = useQuery({
    queryKey: ['perfume-ai-overview', selectedPerfumeId],
    queryFn: () =>
      apiClient.get<{
        introText: string;
        sections: {
          title: string;
          items: {
            perfumeId?: string;
            name: string;
            brand: string;
            imageUrl?: string;
            rating: number;
            ratingCount: number;
            priceMin?: number;
            priceMax?: number;
            seller: string;
            description: string;
            links: { text: string; url: string }[];
            citations: number[];
          }[];
        }[];
        citations: { index: number; source: string; url: string }[];
        followUpQuestions: string[];
      }>(`/perfumes/${selectedPerfumeId}/ai-overview`),
    enabled: !!selectedPerfumeId,
  });

  const perfumeData: PerfumeWithClones | undefined =
    perfumeSource && cloneList
      ? {
          id: perfumeSource.id,
          name: perfumeSource.name,
          brand: perfumeSource.brand,
          images: perfumeSource.images,
          priceMin: perfumeSource.priceMin,
          priceMax: perfumeSource.priceMax,
          clones: cloneList,
        }
      : undefined;

  const handleSelectPerfume = (perfume: AutocompleteResult) => {
    setSearchQuery(perfume.name);
    setSelectedPerfumeId(perfume.id);
    setShowSuggestions(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestions && suggestions.length > 0) {
      handleSelectPerfume(suggestions[0]);
    }
  };

  const formatPrice = (min?: number, max?: number) => {
    if (!min && !max) return null;
    if (min && max) return `$${min} - $${max}`;
    if (min) return `$${min}+`;
    return `$${max}`;
  };

  const calculateSavings = (
    originalMin?: number,
    originalMax?: number,
    cloneMin?: number,
    cloneMax?: number,
  ) => {
    const originalAvg = originalMin && originalMax ? (originalMin + originalMax) / 2 : originalMin || originalMax;
    const cloneAvg = cloneMin && cloneMax ? (cloneMin + cloneMax) / 2 : cloneMin || cloneMax;
    if (!originalAvg || !cloneAvg || cloneAvg >= originalAvg) return null;
    return Math.round(((originalAvg - cloneAvg) / originalAvg) * 100);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-500/10">
          <Copy size={24} className="text-gold-400" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-foreground sm:text-3xl">
          {t('page.cloneFinder')}
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-foreground-muted">
          {isRTL
            ? 'ابحث عن أي عطر واكتشف بدائله بأسعار أقل مع مقارنة الأسعار'
            : 'Search for any perfume and discover its affordable clones with price comparison'}
        </p>
      </div>

      {/* Search Box */}
      <Card className="relative z-20 mx-auto max-w-2xl">
        <CardContent className="p-6">
          <form onSubmit={handleSearchSubmit} className="relative">
            <div className="relative">
              <Search
                size={18}
                className={`absolute top-1/2 -translate-y-1/2 text-foreground-subtle ${isRTL ? 'right-4' : 'left-4'}`}
              />
              <Input
                placeholder={
                  isRTL
                    ? 'ابحث عن عطر لاكتشاف بدائله...'
                    : 'Search for a perfume to find its clones...'
                }
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                  if (!e.target.value) {
                    setSelectedPerfumeId(null);
                  }
                }}
                onFocus={() => setShowSuggestions(true)}
                className={`h-12 text-base ${isRTL ? 'pr-11' : 'pl-11'}`}
              />
            </div>

            {/* Autocomplete Suggestions */}
            {showSuggestions && suggestions && suggestions.length > 0 && (
              <div className="absolute z-50 mt-2 w-full rounded-lg border border-white/[0.08] bg-background-secondary/95 backdrop-blur-lg shadow-glass-lg">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    onClick={() => handleSelectPerfume(suggestion)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.05] first:rounded-t-lg last:rounded-b-lg"
                  >
                    <Search size={14} className="shrink-0 text-foreground-subtle" />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {suggestion.name}
                      </p>
                      <p className="text-xs text-foreground-muted">
                        {suggestion.brand}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Loading State */}
      {clonesLoading && (
        <div className="mx-auto max-w-4xl space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5">
                <div className="flex gap-4">
                  <div className="h-20 w-20 rounded-lg bg-white/[0.05]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-48 rounded bg-white/[0.05]" />
                    <div className="h-3 w-32 rounded bg-white/[0.05]" />
                    <div className="h-3 w-24 rounded bg-white/[0.05]" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error State */}
      {clonesError && (
        <Card className="mx-auto max-w-2xl">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-foreground-muted">{t('msg.error')}</p>
          </CardContent>
        </Card>
      )}

      {/* Clone Results */}
      {perfumeData && (
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Google AI Overview Box */}
          {(overviewLoading || aiOverview) && (
            <Card className="border-purple-500/30 bg-purple-950/5 shadow-purple-950/20 overflow-hidden relative backdrop-blur-md">
              {/* Premium gradient header border */}
              <div className="h-[2px] w-full bg-gradient-to-r from-purple-500 via-pink-500 to-blue-500" />
              
              <CardContent className="p-6 space-y-6">
                <div className="flex items-center gap-2">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-tr from-purple-500 via-pink-500 to-blue-500">
                    <Sparkles size={11} className="text-white animate-pulse" />
                  </div>
                  <span className="text-xs font-bold bg-gradient-to-r from-purple-400 via-pink-400 to-blue-400 bg-clip-text text-transparent uppercase tracking-wider">
                    AI Overview
                  </span>
                </div>

                {overviewLoading ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-4 w-5/6 rounded bg-white/[0.05]" />
                    <div className="h-4 w-4/5 rounded bg-white/[0.05]" />
                    <div className="h-20 w-full rounded bg-white/[0.03] mt-4" />
                  </div>
                ) : aiOverview ? (
                  <div className="space-y-6 text-sm text-foreground/90 leading-relaxed">
                    {/* Intro paragraph */}
                    <p className="text-foreground leading-relaxed font-medium">
                      {aiOverview.introText}
                    </p>

                    {/* Sections */}
                    {aiOverview.sections && aiOverview.sections.map((section, sIdx) => (
                      <div key={sIdx} className="space-y-4 pt-2">
                        <h3 className="text-base font-bold text-foreground border-b border-white/[0.06] pb-1.5">
                          {section.title}
                        </h3>
                        <div className="space-y-4">
                          {section.items && section.items.map((item, iIdx) => (
                            <div key={iIdx} className="space-y-3 p-4 rounded-xl border border-white/[0.06] bg-white/[0.01] hover:bg-white/[0.02] transition-colors duration-200">
                              <div className="flex gap-4">
                                {/* Product Image */}
                                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white/5 border border-white/[0.06] flex items-center justify-center">
                                  {item.imageUrl ? (
                                    <img
                                      src={item.imageUrl}
                                      alt={item.name}
                                      className="object-contain max-h-full max-w-full p-1"
                                    />
                                  ) : (
                                    <Building2 size={24} className="text-foreground-subtle animate-pulse" />
                                  )}
                                </div>

                                {/* Product Info */}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      {item.perfumeId ? (
                                        <Link
                                          href={`/perfume/${item.perfumeId}`}
                                          className="text-sm font-semibold text-foreground hover:text-purple-300 transition-colors"
                                        >
                                          {item.name}
                                        </Link>
                                      ) : (
                                        <span className="text-sm font-semibold text-foreground">{item.name}</span>
                                      )}
                                      <p className="text-xs text-foreground-muted">{item.brand}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      {item.priceMin ? (
                                        <span className="text-sm font-bold text-foreground">
                                          SAR {item.priceMin}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-foreground-subtle">Price N/A</span>
                                      )}
                                      <span className="text-[10px] text-foreground-subtle block">
                                        {item.seller}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Rating & stars */}
                                  <div className="flex items-center gap-1.5 text-xs text-foreground-muted mt-1.5">
                                    <span className="font-medium text-foreground">{item.rating}</span>
                                    {renderStars(item.rating)}
                                    <span>({item.ratingCount})</span>
                                  </div>
                                </div>
                              </div>

                              {/* Description Comparison */}
                              <div className="space-y-1.5 pl-1">
                                <p className="text-sm text-foreground-muted leading-relaxed">
                                  {item.description}
                                  {item.links && item.links.map((link, lIdx) => (
                                    <a
                                      key={lIdx}
                                      href={link.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-purple-400 hover:underline mx-1.5 inline-flex items-center text-xs"
                                    >
                                      {link.text}
                                    </a>
                                  ))}
                                  {item.citations && item.citations.map((cIdx) => (
                                    <span key={cIdx} className="text-[10px] text-purple-300 bg-purple-500/10 rounded px-1.5 py-0.5 ml-1 select-none font-bold align-super">
                                      {cIdx}
                                    </span>
                                  ))}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    {/* Citations / Sources */}
                    {aiOverview.citations && aiOverview.citations.length > 0 && (
                      <div className="space-y-2 pt-4 border-t border-white/[0.05]">
                        <p className="text-xs text-foreground-muted font-medium">Sources:</p>
                        <div className="flex flex-wrap gap-2">
                          {aiOverview.citations.map((c) => (
                            <a
                              key={c.index}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5 rounded-lg bg-white/[0.02] border border-white/[0.06] hover:border-purple-500/20 hover:bg-white/[0.04] px-2.5 py-1 text-xs text-foreground-muted hover:text-foreground transition-all duration-200"
                            >
                              <span className="font-semibold text-purple-400">[{c.index}]</span>
                              <span>{c.source}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Follow-up Questions */}
                    {aiOverview.followUpQuestions && aiOverview.followUpQuestions.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-white/[0.05]">
                        <div className="flex flex-wrap gap-2">
                          {aiOverview.followUpQuestions.map((q, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setSearchQuery(q.replace(/[?."]/g, '').trim());
                              }}
                              className="text-left text-xs bg-white/[0.03] border border-white/[0.08] hover:border-purple-500/30 hover:bg-purple-950/10 text-purple-300 px-3.5 py-2 rounded-lg transition-all duration-200 font-medium"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* Original Perfume */}
          <Card className="border-purple-500/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-foreground-muted">
                {isRTL ? 'العطر الأصلي' : 'Original Perfume'}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-5">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white/[0.03]">
                  {perfumeData.images?.[0]?.thumbnailPath ? (
                    <Image
                      src={perfumeData.images[0].thumbnailPath}
                      alt={perfumeData.name}
                      fill
                      className="object-cover"
                      sizes="64px"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Building2 size={20} className="text-foreground-subtle" />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <Link
                    href={`/perfume/${perfumeData.id}`}
                    className="text-base font-semibold text-foreground hover:text-purple-300 transition-colors"
                  >
                    {perfumeData.name}
                  </Link>
                  <p className="text-sm text-foreground-muted">
                    {perfumeData.brand.name}
                  </p>
                </div>
                {formatPrice(perfumeData.priceMin, perfumeData.priceMax) && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/[0.05] px-3 py-1.5">
                    <DollarSign size={14} className="text-foreground-subtle" />
                    <span className="text-sm font-medium text-foreground">
                      {formatPrice(perfumeData.priceMin, perfumeData.priceMax)}
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Clones List */}
          {perfumeData.clones.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Copy size={32} className="text-foreground-subtle" />
                <p className="mt-3 text-foreground-muted">
                  {isRTL
                    ? 'لم يتم العثور على بدائل لهذا العطر'
                    : 'No clones found for this perfume'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-foreground">
                {isRTL ? 'البدائل المتاحة' : 'Available Clones'}
                <span className="ml-2 text-sm font-normal text-foreground-muted">
                  ({perfumeData.clones.length})
                </span>
              </h2>
              {perfumeData.clones.map((relation) => {
                const savings = calculateSavings(
                  perfumeData.priceMin,
                  perfumeData.priceMax,
                  relation.clone.priceMin,
                  relation.clone.priceMax,
                );

                return (
                  <Card
                    key={relation.id}
                    className="glass-card-hover transition-all duration-200 hover:border-gold-500/20"
                  >
                    <CardContent className="p-5">
                      <div className="flex items-center gap-4">
                        {/* Clone Image */}
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white/[0.03]">
                          {relation.clone.images?.[0]?.thumbnailPath ? (
                            <Image
                              src={relation.clone.images[0].thumbnailPath}
                              alt={relation.clone.name}
                              fill
                              className="object-cover"
                              sizes="64px"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Building2 size={20} className="text-foreground-subtle" />
                            </div>
                          )}
                        </div>

                        {/* Clone Info */}
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/perfume/${relation.clone.id}`}
                            className="text-sm font-semibold text-foreground hover:text-purple-300 transition-colors"
                          >
                            {relation.clone.name}
                          </Link>
                          <p className="text-xs text-foreground-muted">
                            {relation.clone.brand.name}
                          </p>
                          {/* Confidence */}
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-gold-500"
                                style={{ width: `${relation.confidence * 100}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-foreground-subtle">
                              {Math.round(relation.confidence * 100)}%{' '}
                              {isRTL ? 'تطابق' : 'match'}
                            </span>
                          </div>
                        </div>

                        {/* Price Comparison */}
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {formatPrice(relation.clone.priceMin, relation.clone.priceMax) && (
                            <span className="text-sm font-medium text-foreground">
                              {formatPrice(relation.clone.priceMin, relation.clone.priceMax)}
                            </span>
                          )}
                          {savings && (
                            <span className="flex items-center gap-1 rounded-full bg-green-500/10 px-2 py-0.5 text-[10px] font-medium text-green-400">
                              <TrendingDown size={10} />
                              {isRTL ? `وفر ${savings}%` : `Save ${savings}%`}
                            </span>
                          )}
                        </div>

                        {/* Arrow */}
                        <ArrowRight size={16} className="shrink-0 text-foreground-subtle" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Initial State - No search yet */}
      {!selectedPerfumeId && !clonesLoading && (
        <div className="mx-auto max-w-2xl">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Copy size={40} className="text-foreground-subtle" />
              <p className="mt-4 text-center text-sm text-foreground-muted">
                {isRTL
                  ? 'ابحث عن عطر أعلاه لاكتشاف بدائله المتاحة بأسعار أقل'
                  : 'Search for a perfume above to discover its available clones at lower prices'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
