'use client';

import { useState, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { useTranslation } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';

// ─── Types ───────────────────────────────────────────────────

type RecommendationMode =
  | 'similar_dna'
  | 'same_style_different_twist'
  | 'better_performance'
  | 'budget_alternatives'
  | 'arabic_alternatives';

interface PerfumeDNA {
  freshness: number;
  aquatic: number;
  citrus: number;
  woody: number;
  sweetness: number;
  masculinity: number;
  summer: number;
  office: number;
  luxuryFeel: number;
}

interface RecommendedPerfume {
  id: string;
  name: string;
  brand: string;
  concentration: string;
  gender: string;
  similarityScore: number;
  explanation: string;
  thumbnailPath: string | null;
  priceMin: number | null;
  priceMax: number | null;
  longevity: number | null;
  projection: number | null;
  sillage: number | null;
  dna: PerfumeDNA | null;
  topNotes: string[];
}

interface RecommendationGroup {
  mode: RecommendationMode;
  perfumes: RecommendedPerfume[];
  explanation: string;
}

interface SimpleRecommendation {
  id?: string | null;
  name: string;
  brand: string;
  description: string;
  notes: string;
  occasion: string;
  priceRange: string;
  similarityScore?: number;
  imageUrl?: string | null;
  perfumeId?: string | null;
  saved?: boolean;
}

interface RecommendationResponse {
  query: string;
  recommendations: SimpleRecommendation[];
  total: number;
  model: string;
  // Legacy fields (kept for compatibility)
  results?: RecommendationGroup[];
  message?: string;
}

// ─── Constants ───────────────────────────────────────────────

const MAX_QUERY_LENGTH = 500;

const MODE_LABELS: Record<RecommendationMode, { en: string; ar: string }> = {
  similar_dna: { en: 'Similar DNA', ar: 'حمض نووي مشابه' },
  same_style_different_twist: { en: 'Same Style, Different Twist', ar: 'نفس الأسلوب، لمسة مختلفة' },
  better_performance: { en: 'Better Performance', ar: 'أداء أفضل' },
  budget_alternatives: { en: 'Budget Alternatives', ar: 'بدائل اقتصادية' },
  arabic_alternatives: { en: 'Arabic Alternatives', ar: 'بدائل عربية' },
};

const MODE_ICONS: Record<RecommendationMode, string> = {
  similar_dna: '🧬',
  same_style_different_twist: '🔄',
  better_performance: '⚡',
  budget_alternatives: '💰',
  arabic_alternatives: '🕌',
};

const DNA_DIMENSIONS: { key: keyof PerfumeDNA; en: string; ar: string }[] = [
  { key: 'freshness', en: 'Freshness', ar: 'الانتعاش' },
  { key: 'aquatic', en: 'Aquatic', ar: 'مائي' },
  { key: 'citrus', en: 'Citrus', ar: 'حمضيات' },
  { key: 'woody', en: 'Woody', ar: 'خشبي' },
  { key: 'sweetness', en: 'Sweetness', ar: 'حلاوة' },
  { key: 'masculinity', en: 'Masculinity', ar: 'ذكورية' },
  { key: 'summer', en: 'Summer', ar: 'صيفي' },
  { key: 'office', en: 'Office', ar: 'مكتبي' },
  { key: 'luxuryFeel', en: 'Luxury', ar: 'فخامة' },
];

// ─── Radar Chart Component ───────────────────────────────────

function ScentRadarChart({ dna, size = 180 }: { dna: PerfumeDNA; size?: number }) {
  const center = size / 2;
  const radius = (size / 2) - 24;
  const dimensions = DNA_DIMENSIONS;
  const angleStep = (2 * Math.PI) / dimensions.length;

  const getPoint = (index: number, value: number) => {
    const angle = angleStep * index - Math.PI / 2;
    const r = radius * value;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  const gridLevels = [0.25, 0.5, 0.75, 1.0];

  const dataPoints = dimensions.map((dim, i) => getPoint(i, dna[dim.key]));
  const pathData = dataPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto">
      {/* Grid circles */}
      {gridLevels.map((level) => (
        <polygon
          key={level}
          points={dimensions
            .map((_, i) => {
              const p = getPoint(i, level);
              return `${p.x},${p.y}`;
            })
            .join(' ')}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
      ))}

      {/* Axis lines */}
      {dimensions.map((_, i) => {
        const p = getPoint(i, 1);
        return (
          <line
            key={i}
            x1={center}
            y1={center}
            x2={p.x}
            y2={p.y}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        );
      })}

      {/* Data polygon */}
      <path
        d={pathData}
        fill="rgba(139, 61, 255, 0.2)"
        stroke="rgba(139, 61, 255, 0.7)"
        strokeWidth="2"
      />

      {/* Data points */}
      {dataPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="3"
          fill="#8b3dff"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="1"
        />
      ))}

      {/* Labels */}
      {dimensions.map((dim, i) => {
        const labelPoint = getPoint(i, 1.2);
        return (
          <text
            key={dim.key}
            x={labelPoint.x}
            y={labelPoint.y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-foreground-muted text-[9px]"
          >
            {dim.en}
          </text>
        );
      })}
    </svg>
  );
}

// ─── Similarity Bar Component ────────────────────────────────

function SimilarityBar({ score }: { score: number }) {
  const getColor = (s: number) => {
    if (s >= 85) return 'from-green-500 to-emerald-400';
    if (s >= 70) return 'from-purple-500 to-purple-400';
    if (s >= 50) return 'from-gold-500 to-gold-400';
    return 'from-orange-500 to-orange-400';
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 rounded-full bg-white/[0.05] overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${getColor(score)} transition-all duration-500`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-medium text-foreground-muted w-10 text-end">
        {score}%
      </span>
    </div>
  );
}

// ─── Perfume Comparison Card ─────────────────────────────────

function PerfumeComparisonCard({ perfume, language }: { perfume: RecommendedPerfume; language: 'en' | 'ar' }) {
  const placeholderImage = '/images/placeholder-perfume.svg';

  return (
    <Card className="glass-card-hover overflow-hidden">
      <div className="flex flex-col sm:flex-row">
        {/* Image */}
        <div className="relative w-full sm:w-32 h-40 flex-shrink-0 bg-white/[0.02]">
          <div className="absolute inset-0 flex items-center justify-center p-3">
            {perfume.thumbnailPath ? (
              <Image
                src={perfume.thumbnailPath}
                alt={perfume.name}
                fill
                className="object-contain rounded p-3"
                sizes="(max-width: 640px) 100vw, 128px"
              />
            ) : (
              <div className="w-16 h-20 rounded bg-white/[0.05] flex items-center justify-center">
                <span className="text-2xl opacity-30">🧴</span>
              </div>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="font-semibold text-foreground text-sm leading-tight">
                {perfume.name}
              </h4>
              <p className="text-xs text-foreground-muted mt-0.5">
                {perfume.brand} · {perfume.concentration}
              </p>
            </div>
            <span className="text-xs px-2 py-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-foreground-muted capitalize">
              {perfume.gender.toLowerCase()}
            </span>
          </div>

          {/* Similarity Score */}
          <div className="mt-3">
            <SimilarityBar score={perfume.similarityScore} />
          </div>

          {/* AI Explanation */}
          <p className="mt-2 text-xs text-foreground-muted leading-relaxed line-clamp-2">
            {perfume.explanation}
          </p>

          {/* Performance & Price */}
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-foreground-subtle">
            {perfume.longevity !== null && (
              <span>⏱ {perfume.longevity.toFixed(1)}/10</span>
            )}
            {perfume.projection !== null && (
              <span>📡 {perfume.projection.toFixed(1)}/10</span>
            )}
            {perfume.priceMin !== null && perfume.priceMax !== null && (
              <span>💲 ${perfume.priceMin}–${perfume.priceMax}</span>
            )}
          </div>

          {/* Top Notes */}
          {perfume.topNotes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {perfume.topNotes.slice(0, 3).map((note) => (
                <span
                  key={note}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20"
                >
                  {note}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Radar Chart (shown on larger screens) */}
        {perfume.dna && (
          <div className="hidden lg:flex items-center justify-center p-3 border-s border-white/[0.06]">
            <ScentRadarChart dna={perfume.dna} size={140} />
          </div>
        )}
      </div>
    </Card>
  );
}

// ─── Recommendation Mode Section ─────────────────────────────

function RecommendationModeSection({
  group,
  language,
}: {
  group: RecommendationGroup;
  language: 'en' | 'ar';
}) {
  const modeLabel = MODE_LABELS[group.mode]?.[language] ?? group.mode;
  const modeIcon = MODE_ICONS[group.mode] ?? '✨';

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="text-xl">{modeIcon}</span>
        <div>
          <h3 className="text-lg font-semibold text-foreground">{modeLabel}</h3>
          <p className="text-xs text-foreground-muted">{group.explanation}</p>
        </div>
        <span className="ms-auto text-xs text-foreground-subtle">
          {group.perfumes.length} {language === 'ar' ? 'نتيجة' : 'results'}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-1 lg:grid-cols-2">
        {group.perfumes.map((perfume) => (
          <PerfumeComparisonCard
            key={perfume.id}
            perfume={perfume}
            language={language}
          />
        ))}
      </div>
    </section>
  );
}

// ─── Main Page Component ─────────────────────────────────────

export default function AIRecommendationsPage() {
  const { t, language, isRTL } = useTranslation();
  const [query, setQuery] = useState('');

  const recommendationMutation = useMutation<RecommendationResponse, ApiError, string>({
    mutationFn: async (searchQuery: string) => {
      return apiClient.post<RecommendationResponse>('/recommendations', {
        query: searchQuery,
        limit: 10,
      });
    },
  });

  const handleSubmit = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    recommendationMutation.mutate(trimmed);
  }, [query, recommendationMutation]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const hasResults =
    recommendationMutation.isSuccess &&
    (
      (recommendationMutation.data.recommendations?.length ?? 0) > 0 ||
      (recommendationMutation.data.results?.length ?? 0) > 0
    );

  const hasNoResults =
    recommendationMutation.isSuccess &&
    (recommendationMutation.data.recommendations?.length ?? 0) === 0 &&
    (recommendationMutation.data.results?.length ?? 0) === 0;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">
          <span className="text-gradient-purple">{t('page.aiRecommendations')}</span>
        </h1>
        <p className="text-foreground-muted text-sm max-w-lg mx-auto">
          {language === 'ar'
            ? 'اكتب ما تبحث عنه بلغتك الطبيعية واحصل على توصيات ذكية مدعومة بالذكاء الاصطناعي'
            : 'Describe what you\'re looking for in natural language and get AI-powered perfume recommendations'}
        </p>
      </div>

      {/* Search Box */}
      <Card className="glass-panel max-w-2xl mx-auto">
        <CardContent className="p-5">
          <div className="space-y-3">
            <div className="relative">
              <textarea
                value={query}
                onChange={(e) => setQuery(e.target.value.slice(0, MAX_QUERY_LENGTH))}
                onKeyDown={handleKeyDown}
                placeholder={t('msg.aiSearchPlaceholder')}
                maxLength={MAX_QUERY_LENGTH}
                rows={3}
                dir={isRTL ? 'rtl' : 'ltr'}
                className="glass-input w-full resize-none text-sm leading-relaxed"
                aria-label={language === 'ar' ? 'مربع البحث بالذكاء الاصطناعي' : 'AI search box'}
              />
              <span className="absolute bottom-2 end-3 text-[10px] text-foreground-subtle">
                {query.length}/{MAX_QUERY_LENGTH}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-[11px] text-foreground-subtle">
                {language === 'ar'
                  ? 'مثال: "أريد شيئاً مشابهاً لبلو دي شانيل ولكن أرخص"'
                  : 'e.g. "I want something similar to Bleu de Chanel but cheaper"'}
              </p>
              <Button
                onClick={handleSubmit}
                disabled={!query.trim() || recommendationMutation.isPending}
                size="default"
              >
                {recommendationMutation.isPending ? (
                  <span className="flex items-center gap-2">
                    <LoadingSpinner />
                    {language === 'ar' ? 'جاري التحليل...' : 'Analyzing...'}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span>✨</span>
                    {t('btn.search')}
                  </span>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading State */}
      {recommendationMutation.isPending && (
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <div className="relative">
            <div className="w-16 h-16 rounded-full border-2 border-purple-500/20 border-t-purple-500 animate-spin" />
          </div>
          <p className="text-sm text-foreground-muted animate-pulse">
            {language === 'ar'
              ? 'الذكاء الاصطناعي يحلل طلبك...'
              : 'AI is analyzing your request...'}
          </p>
        </div>
      )}

      {/* Error State */}
      {recommendationMutation.isError && (
        <Card className="max-w-lg mx-auto border-red-500/20">
          <CardContent className="p-6 text-center space-y-4">
            <div className="text-3xl">⚠️</div>
            <div>
              <p className="text-foreground font-medium">
                {t('msg.serviceUnavailable')}
              </p>
              <p className="text-xs text-foreground-muted mt-1">
                {recommendationMutation.error?.message || t('msg.error')}
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => recommendationMutation.mutate(query.trim())}
            >
              {t('btn.retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* No Results / Placeholder State */}
      {hasNoResults && (
        <Card className="max-w-lg mx-auto">
          <CardContent className="p-6 text-center space-y-3">
            <div className="text-3xl">🔍</div>
            <p className="text-foreground-muted text-sm">
              {recommendationMutation.data.message || t('msg.noResults')}
            </p>
            <p className="text-xs text-foreground-subtle">
              {language === 'ar'
                ? 'حاول وصف ما تبحث عنه بطريقة مختلفة'
                : 'Try describing what you\'re looking for differently'}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {hasResults && (
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-foreground-muted">
              {language === 'ar'
                ? `${recommendationMutation.data.recommendations?.length ?? recommendationMutation.data.results?.length ?? 0} توصية لـ "${recommendationMutation.data.query}"`
                : `${recommendationMutation.data.recommendations?.length ?? recommendationMutation.data.results?.length ?? 0} recommendations for "${recommendationMutation.data.query}"`}
            </p>
            {recommendationMutation.data.model && (
              <span className="text-[10px] text-foreground-subtle border border-white/[0.06] rounded px-2 py-0.5">
                {recommendationMutation.data.model}
              </span>
            )}
          </div>

          {/* New flat recommendations format */}
          {(recommendationMutation.data.recommendations?.length ?? 0) > 0 && (
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
              {recommendationMutation.data.recommendations!.map((rec, idx) => {
                const CardWrapper = rec.perfumeId
                  ? ({ children }: { children: React.ReactNode }) => (
                      <a href={`/perfume/${rec.perfumeId}`} className="block">{children}</a>
                    )
                  : ({ children }: { children: React.ReactNode }) => <>{children}</>;

                return (
                  <CardWrapper key={idx}>
                    <Card className="glass-card-hover overflow-hidden cursor-pointer">
                      <CardContent className="p-0">
                        <div className="flex">
                          {/* Image */}
                          <div className="relative w-20 sm:w-24 h-24 flex-shrink-0 bg-white/[0.02] flex items-center justify-center border-r border-white/[0.06]">
                            {rec.imageUrl ? (
                              <Image src={rec.imageUrl} alt={rec.name} fill className="object-contain p-2" sizes="96px" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-900/40 to-indigo-900/40 min-h-[100px]">
                                <span className="text-2xl font-bold text-white/20">{rec.name?.charAt(0)}</span>
                              </div>
                            )}
                          </div>

                          {/* Content */}
                          <div className="flex-1 p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="font-semibold text-foreground text-sm leading-tight">{rec.name}</h4>
                                <p className="text-xs text-foreground-muted mt-0.5">{rec.brand}</p>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                                  {rec.priceRange}
                                </span>
                                {rec.similarityScore && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    {rec.similarityScore}% match
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-foreground-muted leading-relaxed line-clamp-2">{rec.description}</p>
                            <div className="space-y-1.5">
                              {rec.notes && (
                                <div className="flex flex-wrap gap-1">
                                  {rec.notes.split(',').map((note: string) => note.trim()).filter(Boolean).slice(0, 5).map((note: string) => (
                                    <span key={note} className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.04] text-foreground-subtle border border-white/[0.06]">
                                      {note}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {rec.occasion && (
                                <p className="text-[10px] text-foreground-subtle">
                                  <span className="opacity-60">Best for: </span>{rec.occasion}
                                </p>
                              )}
                            </div>
                            {rec.saved && (
                              <p className="text-[9px] text-emerald-500/60 flex items-center gap-1">
                                <span>✓</span> Saved to database
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </CardWrapper>
                );
              })}
            </div>
          )}

          {/* Legacy grouped format */}
          {(recommendationMutation.data.results?.length ?? 0) > 0 && (
            <div className="space-y-10">
              {recommendationMutation.data.results!.map((group) => (
                <RecommendationModeSection key={group.mode} group={group} language={language} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Initial Empty State (before any search) */}
      {!recommendationMutation.isPending &&
        !recommendationMutation.isError &&
        !recommendationMutation.isSuccess && (
          <div className="text-center py-12 space-y-6">
            <div className="text-5xl opacity-50">🧪</div>
            <div className="space-y-2">
              <p className="text-foreground-muted text-sm">
                {language === 'ar'
                  ? 'ابدأ بكتابة ما تبحث عنه في مربع البحث أعلاه'
                  : 'Start by typing what you\'re looking for in the search box above'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 max-w-md mx-auto">
                {[
                  language === 'ar' ? 'عطر صيفي منعش' : 'Fresh summer scent',
                  language === 'ar' ? 'بديل لأفينتوس' : 'Alternative to Aventus',
                  language === 'ar' ? 'عطر مكتبي أنيق' : 'Elegant office fragrance',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setQuery(suggestion)}
                    className="text-xs px-3 py-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-foreground-muted hover:bg-white/[0.06] hover:border-white/[0.15] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
    </div>
  );
}

// ─── Loading Spinner ─────────────────────────────────────────

function LoadingSpinner() {
  return (
    <svg
      className="animate-spin h-4 w-4"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
