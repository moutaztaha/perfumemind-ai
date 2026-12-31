'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { apiClient, ApiError } from '@/lib/api-client';
import { useTranslation } from '@/lib/i18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DNARadarChart } from '@/components/perfume/dna-radar-chart';
import { cn } from '@/lib/utils';
import type { PerfumeDetail } from '@/types/perfume';

export default function PerfumeDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const { t, isRTL } = useTranslation();

  const { data: perfume, isLoading, error } = useQuery<PerfumeDetail>({
    queryKey: ['perfume', id],
    queryFn: () => apiClient.get<PerfumeDetail>(`/perfumes/${id}`),
    enabled: !!id,
  });

  if (isLoading) {
    return <PerfumeDetailSkeleton />;
  }

  if (error) {
    if (error instanceof ApiError && error.status === 404) {
      return <PerfumeNotFound message={t('msg.perfumeNotFound')} />;
    }
    return <PerfumeNotFound message={t('msg.error')} />;
  }

  if (!perfume) {
    return <PerfumeNotFound message={t('msg.perfumeNotFound')} />;
  }

  const topNotes = perfume.notes.filter((n) => n.layer === 'TOP');
  const middleNotes = perfume.notes.filter((n) => n.layer === 'MIDDLE');
  const baseNotes = perfume.notes.filter((n) => n.layer === 'BASE');
  const hasNotes = perfume.notes.length > 0;
  const hasAccords = perfume.accords.length > 0;
  const hasSeasons = perfume.seasons.length > 0;
  const hasOccasions = perfume.occasions.length > 0;
  const hasPerformance = perfume.longevity != null || perfume.projection != null || perfume.sillage != null;
  const hasReviews = perfume.reviews.length > 0;
  const hasDNA = perfume.dna != null;
  const hasScentTags = perfume.scentTags.length > 0;
  const hasSimilar = perfume.similarFrom.length > 0;
  const hasClones = perfume.cloneOf.length > 0;
  const hasSourceRefs = perfume.sourceRefs.length > 0;
  const hasPriceRange = perfume.priceMin != null || perfume.priceMax != null;
  const hasImages = perfume.images.length > 0;

  return (
    <div className="space-y-10 pb-16">
      {/* Hero Section */}
      <PerfumeHero perfume={perfume} hasImages={hasImages} />

      {/* Fragrance Story */}
      <FragranceStory perfume={perfume} hasNotes={hasNotes} hasAccords={hasAccords} />

      {/* Notes Pyramid */}
      {hasNotes && (
        <section>
          <SectionTitle title={t('label.notes')} />
          <div className="grid gap-4 sm:grid-cols-3">
            {topNotes.length > 0 && (
              <NoteLayerCard
                title={t('label.topNotes')}
                notes={topNotes}
                color="text-gold-400"
                bgColor="bg-gold-500/5 border-gold-500/10"
                description="The first impression — bright, volatile, and inviting."
              />
            )}
            {middleNotes.length > 0 && (
              <NoteLayerCard
                title={t('label.middleNotes')}
                notes={middleNotes}
                color="text-purple-400"
                bgColor="bg-purple-500/5 border-purple-500/10"
                description="The heart of the fragrance — rich, complex, and lingering."
              />
            )}
            {baseNotes.length > 0 && (
              <NoteLayerCard
                title={t('label.baseNotes')}
                notes={baseNotes}
                color="text-foreground-muted"
                bgColor="bg-white/[0.03] border-white/[0.08]"
                description="The foundation — deep, warm, and long-lasting."
              />
            )}
          </div>
        </section>
      )}

      {/* Accords */}
      {hasAccords && (
        <section>
          <SectionTitle title={t('label.accords')} />
          <div className="flex flex-wrap gap-2">
            {perfume.accords.map((pa) => (
              <span
                key={pa.id}
                className="rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-sm text-foreground-muted transition-all duration-200 hover:border-purple-500/30 hover:bg-purple-500/10 hover:text-purple-300 cursor-default"
                style={pa.accord.color ? { borderColor: `${pa.accord.color}40`, color: pa.accord.color } : undefined}
              >
                {pa.accord.name}
                {pa.strength != null && (
                  <span className="ml-1 text-xs opacity-60">
                    {Math.round(pa.strength * 100)}%
                  </span>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Seasons & Occasions */}
      {(hasSeasons || hasOccasions) && (
        <section className="grid gap-6 sm:grid-cols-2">
          {hasSeasons && (
            <SeasonOccasionCard
              title={t('label.season')}
              items={perfume.seasons.map((s) => ({
                label: formatSeason(s.season),
                score: s.score,
                icon: seasonIcon(s.season),
              }))}
            />
          )}
          {hasOccasions && (
            <SeasonOccasionCard
              title="Occasions"
              items={perfume.occasions.map((o) => ({
                label: o.occasion,
                score: null,
                icon: '✦',
              }))}
            />
          )}
        </section>
      )}

      {/* Performance Ratings */}
      {hasPerformance && (
        <section>
          <SectionTitle title="Performance" />
          <div className="grid gap-4 sm:grid-cols-3">
            {perfume.longevity != null && (
              <RatingBar label={t('label.longevity')} value={perfume.longevity} max={10} />
            )}
            {perfume.projection != null && (
              <RatingBar label={t('label.projection')} value={perfume.projection} max={10} />
            )}
            {perfume.sillage != null && (
              <RatingBar label={t('label.sillage')} value={perfume.sillage} max={10} />
            )}
          </div>
        </section>
      )}

      {/* Perfume DNA & Personality */}
      {(hasDNA || perfume.personality || hasScentTags) && (
        <section>
          <SectionTitle title={t('label.perfumeDna')} />
          <div className="grid gap-6 lg:grid-cols-2">
            {hasDNA && (
              <Card>
                <CardContent className="flex items-center justify-center p-6">
                  <DNARadarChart dna={perfume.dna!} />
                </CardContent>
              </Card>
            )}
            <div className="space-y-4">
              {perfume.personality && (
                <Card className="border-purple-500/10 bg-purple-500/[0.03]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm uppercase tracking-wider text-purple-400">
                      {t('label.personality')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-foreground-muted italic">
                      &ldquo;{perfume.personality}&rdquo;
                    </p>
                  </CardContent>
                </Card>
              )}
              {hasScentTags && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm uppercase tracking-wider text-purple-400">
                      {t('label.scentTags')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-2">
                      {perfume.scentTags.slice(0, 15).map((st) => (
                        <span
                          key={st.id}
                          className="rounded-md border border-purple-500/20 bg-purple-500/10 px-2.5 py-1 text-xs font-medium text-purple-300 transition-all duration-200 hover:bg-purple-500/20 cursor-default"
                        >
                          {st.tag}
                        </span>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Similar Perfumes */}
      {hasSimilar && (
        <section>
          <SectionTitle title={t('label.similarPerfumes')} />
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin -mx-4 px-4">
            {perfume.similarFrom.slice(0, 10).map((sim) => (
              <SimilarPerfumeCard key={sim.id} similar={sim} />
            ))}
          </div>
        </section>
      )}

      {/* Clone Perfumes */}
      {hasClones && (
        <section>
          <SectionTitle title={t('label.clones')} />
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin -mx-4 px-4">
            {perfume.cloneOf.slice(0, 10).map((clone) => (
              <ClonePerfumeCard
                key={clone.id}
                clone={clone}
                originalPriceMin={perfume.priceMin}
                originalPriceMax={perfume.priceMax}
              />
            ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      {hasReviews && (
        <section>
          <SectionTitle title={t('label.reviews')} count={perfume.reviews.length} />
          <div className="space-y-4">
            {perfume.reviews.slice(0, 20).map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        </section>
      )}

      {/* Source References */}
      {hasSourceRefs && (
        <section>
          <SectionTitle title="Sources" />
          <div className="flex flex-wrap gap-2">
            {perfume.sourceRefs.map((url, i) => (
              <a
                key={i}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-foreground-subtle hover:text-purple-400 hover:border-purple-500/30 transition-colors truncate max-w-[250px]"
              >
                {new URL(url).hostname}
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ─── Perfume Hero ───────────────────────────────────────────

function PerfumeHero({ perfume, hasImages }: { perfume: PerfumeDetail; hasImages: boolean }) {
  const hasPriceRange = perfume.priceMin != null || perfume.priceMax != null;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-purple-900/20 via-background to-background p-6 sm:p-8 lg:p-10">
      <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-purple-glow opacity-20 blur-3xl -z-10" />
      <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-gold-glow opacity-10 blur-3xl -z-10" />

      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        {/* Image Gallery */}
        {hasImages && (
          <ImageGallery images={perfume.images.slice(0, 10)} name={perfume.name} />
        )}

        {/* Basic Info */}
        <div className="flex-1 space-y-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] backdrop-blur-md px-3 py-1 mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400 animate-pulse" />
              <span className="text-xs font-medium text-foreground-muted tracking-wide">
                {formatConcentration(perfume.concentration)}
              </span>
            </div>

            <h1 className="text-3xl font-bold text-foreground sm:text-4xl lg:text-5xl tracking-tight leading-tight">
              {perfume.name}
            </h1>
            <p className="mt-2 text-lg text-foreground-muted">
              <Link href={`/brand/${perfume.brand.slug}`} className="hover:text-purple-400 transition-colors">
                {perfume.brand.name}
              </Link>
              {perfume.perfumeLine && (
                <span className="text-foreground-subtle"> — {perfume.perfumeLine.name}</span>
              )}
            </p>
          </div>

          {/* Meta info */}
          <div className="flex flex-wrap gap-2">
            {perfume.releaseYear && (
              <MetaBadge label={String(perfume.releaseYear)} icon="📅" />
            )}
            <MetaBadge label={formatGender(perfume.gender)} icon="✦" />
            {perfume.perfumer && (
              <MetaBadge label={perfume.perfumer} icon="🎨" />
            )}
          </div>

          {/* Price Range */}
          {hasPriceRange && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-gold-500/20 bg-gold-500/10 px-4 py-2">
              <span className="text-sm font-semibold text-gold-400">
                {perfume.priceMin != null && `$${perfume.priceMin}`}
                {perfume.priceMin != null && perfume.priceMax != null && ' – '}
                {perfume.priceMax != null && `$${perfume.priceMax}`}
              </span>
            </div>
          )}

          {/* Description */}
          {perfume.description && (
            <p className="text-sm leading-relaxed text-foreground-muted max-w-xl">
              {perfume.description}
            </p>
          )}

          {/* AI Summary */}
          {perfume.aiSummary && (
            <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-purple-400 mb-2">
                ✨ AI Insight
              </p>
              <p className="text-sm leading-relaxed text-foreground-muted">
                {perfume.aiSummary}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── Fragrance Story ───────────────────────────────────────

function FragranceStory({ perfume, hasNotes, hasAccords }: { perfume: PerfumeDetail; hasNotes: boolean; hasAccords: boolean }) {
  if (!perfume.aiSummary && !perfume.personality && !hasNotes) return null;

  const topNotes = perfume.notes.filter((n) => n.layer === 'TOP').map((n) => n.note.name);
  const middleNotes = perfume.notes.filter((n) => n.layer === 'MIDDLE').map((n) => n.note.name);
  const baseNotes = perfume.notes.filter((n) => n.layer === 'BASE').map((n) => n.note.name);

  const allNotes = [...topNotes, ...middleNotes, ...baseNotes];
  const accordNames = perfume.accords.slice(0, 4).map((a) => a.accord.name);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-purple-900/10 to-transparent p-6 sm:p-8">
      <div className="flex items-center gap-2 mb-5">
        <span className="text-lg">📖</span>
        <h2 className="text-xl font-semibold text-foreground">Fragrance Story</h2>
      </div>

      <div className="space-y-4">
        {perfume.personality && (
          <p className="text-base leading-relaxed text-foreground-muted italic">
            &ldquo;{perfume.personality}&rdquo;
          </p>
        )}

        {/* Scent Journey Narrative */}
        <div className="space-y-3">
          {topNotes.length > 0 && (
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className="w-3 h-3 rounded-full bg-gold-400" />
                <div className="w-px flex-1 bg-gradient-to-b from-gold-400/50 to-transparent min-h-[20px]" />
              </div>
              <div>
                <p className="text-xs font-medium text-gold-400 uppercase tracking-wider mb-1">Opening</p>
                <p className="text-sm text-foreground-muted">
                  The fragrance greets you with the bright, sparkling notes of {topNotes.slice(0, 3).join(', ')} —
                  a captivating first impression that draws you in.
                </p>
              </div>
            </div>
          )}

          {middleNotes.length > 0 && (
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className="w-3 h-3 rounded-full bg-purple-400" />
                <div className="w-px flex-1 bg-gradient-to-b from-purple-400/50 to-transparent min-h-[20px]" />
              </div>
              <div>
                <p className="text-xs font-medium text-purple-400 uppercase tracking-wider mb-1">Heart</p>
                <p className="text-sm text-foreground-muted">
                  As it settles, the heart reveals {middleNotes.slice(0, 3).join(', ')},
                  weaving a rich, complex character that defines its soul.
                </p>
              </div>
            </div>
          )}

          {baseNotes.length > 0 && (
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className="w-3 h-3 rounded-full bg-foreground/50" />
              </div>
              <div>
                <p className="text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Dry Down</p>
                <p className="text-sm text-foreground-muted">
                  Finally, it settles into warm, lasting depths of {baseNotes.slice(0, 3).join(', ')},
                  leaving an unforgettable trail.
                </p>
              </div>
            </div>
          )}
        </div>

        {accordNames.length > 0 && (
          <div className="pt-2">
            <p className="text-xs font-medium text-foreground-subtle uppercase tracking-wider mb-2">Signature Accords</p>
            <div className="flex flex-wrap gap-2">
              {accordNames.map((name) => (
                <span
                  key={name}
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-foreground-muted"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Sub-components ──────────────────────────────────────────

function PerfumeNotFound({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="text-6xl mb-4">🔍</div>
      <h2 className="text-xl font-semibold text-foreground mb-2">{message}</h2>
      <p className="text-sm text-foreground-muted mb-6">
        The perfume you are looking for does not exist or has been removed.
      </p>
      <Link href="/">
        <Button variant="secondary">Back to Home</Button>
      </Link>
    </div>
  );
}

function PerfumeDetailSkeleton() {
  return (
    <div className="space-y-8 pb-16 animate-pulse">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <div className="w-full lg:w-[400px] h-[400px] rounded-xl bg-white/[0.05]" />
        <div className="flex-1 space-y-4">
          <div className="h-8 w-3/4 rounded bg-white/[0.05]" />
          <div className="h-5 w-1/2 rounded bg-white/[0.05]" />
          <div className="flex gap-3">
            <div className="h-7 w-16 rounded-full bg-white/[0.05]" />
            <div className="h-7 w-20 rounded-full bg-white/[0.05]" />
            <div className="h-7 w-24 rounded-full bg-white/[0.05]" />
          </div>
          <div className="h-20 w-full rounded bg-white/[0.05]" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-xl bg-white/[0.05]" />
        ))}
      </div>
    </div>
  );
}

function ImageGallery({ images, name }: { images: { mediumPath: string; thumbnailPath: string; isPrimary: boolean }[]; name: string }) {
  const [selected, setSelected] = useState(0);
  const primaryImage = images.find((img) => img.isPrimary) || images[0];
  const otherImages = images.filter((img) => img !== primaryImage).slice(0, 9);
  const allImages = [primaryImage, ...otherImages];

  return (
    <div className="w-full lg:w-[400px] space-y-3">
      {/* Primary image */}
      <div className="relative aspect-square overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03]">
        <Image
          src={allImages[selected].mediumPath}
          alt={name}
          fill
          sizes="(max-width: 1024px) 100vw, 400px"
          className="object-contain p-4"
          priority
        />
      </div>
      {/* Thumbnail strip */}
      {allImages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-thin pb-1">
          {allImages.map((img, i) => (
            <button
              key={i}
              onClick={() => setSelected(i)}
              className={cn(
                'relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border transition-all duration-200',
                selected === i
                  ? 'border-purple-500/40 ring-1 ring-purple-500/30'
                  : 'border-white/[0.08] hover:border-purple-500/20'
              )}
            >
              <Image
                src={img.thumbnailPath}
                alt={`${name} view ${i + 1}`}
                fill
                sizes="64px"
                className="object-contain p-1"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="mb-4 text-lg font-semibold text-foreground flex items-center gap-2">
      {title}
      {count != null && (
        <span className="text-sm font-normal text-foreground-subtle">({count})</span>
      )}
    </h2>
  );
}

function MetaBadge({ label, icon }: { label: string; icon?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1 text-xs font-medium text-foreground-muted">
      {icon && <span>{icon}</span>}
      {label}
    </span>
  );
}

function NoteLayerCard({
  title,
  notes,
  color,
  bgColor,
  description,
}: {
  title: string;
  notes: { note: { name: string } }[];
  color: string;
  bgColor: string;
  description: string;
}) {
  return (
    <Card className={cn('border', bgColor)}>
      <CardHeader className="pb-1">
        <CardTitle className={cn('text-sm uppercase tracking-wider', color)}>
          {title}
        </CardTitle>
        <p className="text-xs text-foreground-subtle mt-1">{description}</p>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {notes.map((pn, i) => (
            <span
              key={i}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-xs text-foreground-muted transition-all duration-200 hover:border-purple-500/30 hover:text-purple-300 cursor-default"
            >
              {pn.note.name}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SeasonOccasionCard({
  title,
  items,
}: {
  title: string;
  items: { label: string; score: number | null; icon: string }[];
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm uppercase tracking-wider text-purple-400">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {items.map((item, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-sm text-foreground-muted"
            >
              <span>{item.icon}</span>
              {item.label}
              {item.score != null && (
                <span className="text-xs opacity-60">
                  {Math.round(item.score * 100)}%
                </span>
              )}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function RatingBar({ label, value, max }: { label: string; value: number | string | null; max: number }) {
  const numValue = Number(value) || 0;
  const percentage = (numValue / max) * 100;
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-foreground-muted">{label}</span>
          <span className="text-sm font-medium text-foreground">{numValue.toFixed(1)}/{max}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-600 to-purple-400 transition-all duration-500"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function SimilarPerfumeCard({ similar }: { similar: { id: string; perfume: { id: string; name: string; brand: { name: string }; images: { thumbnailPath: string }[]; priceMin?: number; priceMax?: number }; score: number; explanation?: string } }) {
  const thumbnail = similar.perfume.images[0]?.thumbnailPath;

  // Generate a consistent gradient based on perfume name
  const gradients = [
    'from-amber-900/60 to-orange-900/60',
    'from-rose-900/60 to-pink-900/60',
    'from-emerald-900/60 to-teal-900/60',
    'from-violet-900/60 to-purple-900/60',
    'from-sky-900/60 to-blue-900/60',
    'from-fuchsia-900/60 to-rose-900/60',
  ];
  const gradientIndex = similar.perfume.name.charCodeAt(0) % gradients.length;
  const gradient = gradients[gradientIndex];
  const initial = similar.perfume.name.charAt(0).toUpperCase();

  return (
    <Link href={`/perfume/${similar.perfume.id}`} className="flex-shrink-0 w-[180px] sm:w-[220px]">
      <div className="group cursor-pointer">
        <div
          className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03] transition-all duration-300 group-hover:border-purple-500/30 group-hover:shadow-purple-glow/10"
        >
          {thumbnail ? (
            <Image
              src={thumbnail}
              alt={similar.perfume.name}
              fill
              sizes="(max-width: 640px) 180px, 220px"
              className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div
              className={cn(
                'flex h-full w-full items-center justify-center bg-gradient-to-br',
                gradient,
              )}
            >
              <span className="text-4xl font-bold text-white/20 select-none">{initial}</span>
            </div>
          )}

          {/* Match score badge */}
          <div className="absolute top-2 right-2 rounded-md bg-purple-500/80 backdrop-blur-sm px-2 py-0.5">
            <span className="text-[10px] font-medium text-white">{similar.score}% match</span>
          </div>
        </div>

        <div className="mt-3 space-y-1">
          <h3 className="text-sm font-semibold text-foreground truncate" title={similar.perfume.name}>
            {similar.perfume.name}
          </h3>
          <p className="text-xs text-foreground-muted truncate">{similar.perfume.brand.name}</p>

          {similar.explanation && (
            <p className="text-xs text-foreground-subtle line-clamp-2 mt-1">
              {similar.explanation}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}

function ClonePerfumeCard({
  clone,
  originalPriceMin,
  originalPriceMax,
}: {
  clone: { id: string; clone: { id: string; name: string; brand: { name: string }; images: { thumbnailPath: string }[]; priceMin?: number; priceMax?: number }; confidence: number };
  originalPriceMin?: number;
  originalPriceMax?: number;
}) {
  const thumbnail = clone.clone.images[0]?.thumbnailPath;
  const clonePrice = clone.clone.priceMin ?? clone.clone.priceMax;
  const originalPrice = originalPriceMin ?? originalPriceMax;

  // Generate a consistent gradient based on perfume name
  const gradients = [
    'from-amber-900/60 to-orange-900/60',
    'from-rose-900/60 to-pink-900/60',
    'from-emerald-900/60 to-teal-900/60',
    'from-violet-900/60 to-purple-900/60',
    'from-sky-900/60 to-blue-900/60',
    'from-fuchsia-900/60 to-rose-900/60',
  ];
  const gradientIndex = clone.clone.name.charCodeAt(0) % gradients.length;
  const gradient = gradients[gradientIndex];
  const initial = clone.clone.name.charAt(0).toUpperCase();

  return (
    <Link href={`/perfume/${clone.clone.id}`} className="flex-shrink-0 w-[180px] sm:w-[220px]">
      <div className="group cursor-pointer">
        <div
          className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03] transition-all duration-300 group-hover:border-green-500/30 group-hover:shadow-green-glow/10"
        >
          {thumbnail ? (
            <Image
              src={thumbnail}
              alt={clone.clone.name}
              fill
              sizes="(max-width: 640px) 180px, 220px"
              className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div
              className={cn(
                'flex h-full w-full items-center justify-center bg-gradient-to-br',
                gradient,
              )}
            >
              <span className="text-4xl font-bold text-white/20 select-none">{initial}</span>
            </div>
          )}

          {/* Confidence badge */}
          <div className="absolute top-2 right-2 rounded-md bg-green-500/80 backdrop-blur-sm px-2 py-0.5">
            <span className="text-[10px] font-medium text-white">{Math.round(clone.confidence * 100)}% match</span>
          </div>

          {/* Price savings badge */}
          {originalPrice != null && clonePrice != null && originalPrice > clonePrice && (
            <div className="absolute bottom-2 left-2 rounded-md bg-black/60 backdrop-blur-sm px-2 py-0.5">
              <span className="text-[10px] font-medium text-green-400">
                Save ${originalPrice - clonePrice}
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 space-y-1">
          <h3 className="text-sm font-semibold text-foreground truncate" title={clone.clone.name}>
            {clone.clone.name}
          </h3>
          <p className="text-xs text-foreground-muted truncate">{clone.clone.brand.name}</p>
          <div className="flex items-center gap-2">
            {clonePrice != null && (
              <span className="text-xs font-medium text-green-400">
                ${clonePrice}
              </span>
            )}
            {originalPrice != null && clonePrice != null && (
              <span className="text-xs text-foreground-subtle line-through">
                ${originalPrice}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function ComparisonCTA(_props: { perfume: PerfumeDetail }) {
  // Comparison page is not implemented yet — function kept for future use.
  return null;
}

function ReviewCard({ review }: { review: { id: string; content: string; rating?: number; author?: string; source: { name: string }; publishedAt?: string } }) {
  return (
    <Card className="transition-all duration-200 hover:border-purple-500/10">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {review.author && (
              <span className="text-sm font-medium text-foreground">{review.author}</span>
            )}
            <span className="text-xs text-foreground-subtle">via {review.source.name}</span>
          </div>
          {review.rating != null && (
            <span className="text-sm font-medium text-gold-400">
              ★ {review.rating.toFixed(1)}
            </span>
          )}
        </div>
        <p className="text-sm text-foreground-muted leading-relaxed line-clamp-4">
          {review.content}
        </p>
        {review.publishedAt && (
          <p className="mt-2 text-xs text-foreground-subtle">
            {new Date(review.publishedAt).toLocaleDateString()}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Helpers ─────────────────────────────────────────────────

function formatGender(gender: string): string {
  const map: Record<string, string> = {
    MASCULINE: 'Masculine',
    FEMININE: 'Feminine',
    UNISEX: 'Unisex',
  };
  return map[gender] ?? gender;
}

function formatConcentration(concentration: string): string {
  const map: Record<string, string> = {
    EDT: 'Eau de Toilette',
    EDP: 'Eau de Parfum',
    PARFUM: 'Parfum',
    COLOGNE: 'Cologne',
    OTHER: 'Other',
  };
  return map[concentration] ?? concentration;
}

function formatSeason(season: string): string {
  const map: Record<string, string> = {
    SPRING: 'Spring',
    SUMMER: 'Summer',
    FALL: 'Fall',
    WINTER: 'Winter',
  };
  return map[season] ?? season;
}

function seasonIcon(season: string): string {
  const map: Record<string, string> = {
    SPRING: '🌸',
    SUMMER: '☀️',
    FALL: '🍂',
    WINTER: '❄️',
  };
  return map[season] ?? '✦';
}
