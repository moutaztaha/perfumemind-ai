'use client';

import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslation, type TranslationKey } from '@/lib/i18n';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';

// ─── Types ───────────────────────────────────────────────────

interface PerfumeItem {
  id: string;
  name: string;
  brand: { id: string; name: string; slug: string };
  gender: string;
  concentration: string;
  images: { id: string; thumbnailPath: string; isPrimary: boolean }[];
  notes: { note: { name: string }; layer: string }[];
  priceMin?: number;
  priceMax?: number;
}

interface PaginatedPerfumes {
  items: PerfumeItem[];
  total: number;
  page: number;
  totalPages: number;
}

// ─── Hero Search ─────────────────────────────────────────────

export default function HomePage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <HeroSection />

      {/* Featured Sections */}
      <div className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12 pb-16">
        <SectionCarousel
          title="Trending Right Now"
          queryKey="trending"
          params={{ limit: 15, sortBy: 'createdAt', sortOrder: 'desc' }}
        />

        <ExploreCategories />

        <SectionCarousel
          title="New Arrivals"
          queryKey="latest"
          params={{ limit: 12, sortBy: 'createdAt', sortOrder: 'desc', page: 1 }}
        />

        <LuxurySpotlight />

        <SectionCarousel
          title="Best Arabic Alternatives"
          queryKey="arabic"
          params={{ limit: 12, sortBy: 'createdAt', sortOrder: 'desc' }}
        />

        <CloneFinderCTA />

        <AIRecommendationsCTA />
      </div>
    </div>
  );
}

// ─── Hero Section ──────────────────────────────────────────

function HeroSection() {
  const { t } = useTranslation();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const suggestions = [
    'Citrus fresh for summer',
    'Warm woody evening scent',
    'Luxury clone of Aventus',
    'Arabian oud for winter',
  ];

  return (
    <section className="relative overflow-hidden">
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-purple-900/30 via-background to-background" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-purple-glow opacity-40 blur-3xl" />
      <div className="absolute top-20 right-20 w-[400px] h-[400px] bg-gold-glow opacity-20 blur-3xl" />

      <div className="relative z-10 px-4 sm:px-6 lg:px-8 pt-20 pb-16 sm:pt-28 sm:pb-24 text-center">
        {/* Logo/Badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] backdrop-blur-md px-4 py-1.5 mb-8">
          <span className="h-2 w-2 rounded-full bg-purple-400 animate-pulse" />
          <span className="text-xs font-medium text-foreground-muted tracking-wide">
            AI-Powered Fragrance Discovery
          </span>
        </div>

        {/* Headline */}
        <h1 className="text-4xl sm:text-5xl lg:text-7xl font-bold tracking-tight leading-[1.1]">
          <span className="text-gradient-purple">Discover</span>
          <br />
          <span className="text-foreground">Your Signature Scent</span>
        </h1>

        <p className="mt-6 max-w-2xl mx-auto text-base sm:text-lg text-foreground-muted leading-relaxed">
          Explore the world of luxury fragrance with AI-powered recommendations,
          clone detection, and personalized scent matching.
        </p>

        {/* AI Search Bar */}
        <form
          onSubmit={handleSearch}
          className={cn(
            'mt-10 max-w-2xl mx-auto relative transition-all duration-300',
            isFocused && 'scale-[1.02]'
          )}
        >
          <div
            className={cn(
              'flex items-center gap-3 rounded-2xl border bg-white/[0.03] backdrop-blur-xl p-2 transition-all duration-300',
              isFocused
                ? 'border-purple-500/40 shadow-purple-glow'
                : 'border-white/[0.08] shadow-glass'
            )}
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="Describe the scent you're looking for..."
              className="flex-1 bg-transparent px-3 py-3 text-foreground placeholder:text-foreground-muted/50 outline-none text-sm sm:text-base"
            />
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 px-6 py-3 text-sm font-medium text-white shadow-purple-glow transition-all duration-200 hover:from-purple-500 hover:to-purple-400 flex-shrink-0"
            >
              Search
            </button>
          </div>

          {/* AI Suggestions */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-foreground-subtle">Try:</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setQuery(s);
                  router.push(`/search?q=${encodeURIComponent(s)}`);
                }}
                className="text-xs text-purple-400 hover:text-purple-300 transition-colors border border-purple-500/20 rounded-full px-2.5 py-1 hover:bg-purple-500/10"
              >
                {s}
              </button>
            ))}
          </div>
        </form>
      </div>
    </section>
  );
}

// ─── Section Carousel ────────────────────────────────────────

function SectionCarousel({
  title,
  queryKey,
  params,
}: {
  title: string;
  queryKey: string;
  params: Record<string, string | number>;
}) {
  const { data, isLoading } = useQuery<PaginatedPerfumes>({
    queryKey: ['perfumes', queryKey, params],
    queryFn: () => apiClient.get<PaginatedPerfumes>('/perfumes', params as any),
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 0);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScroll, { passive: true });
    checkScroll();
    return () => el.removeEventListener('scroll', checkScroll);
  }, []);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const scrollAmount = 320;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-semibold text-foreground sm:text-2xl">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => scroll('left')}
            className={cn(
              'h-8 w-8 rounded-full border border-white/[0.08] bg-white/[0.03] flex items-center justify-center transition-all duration-200',
              canScrollLeft
                ? 'hover:bg-white/[0.08] text-foreground'
                : 'opacity-30 cursor-default'
            )}
            disabled={!canScrollLeft}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            onClick={() => scroll('right')}
            className={cn(
              'h-8 w-8 rounded-full border border-white/[0.08] bg-white/[0.03] flex items-center justify-center transition-all duration-200',
              canScrollRight
                ? 'hover:bg-white/[0.08] text-foreground'
                : 'opacity-30 cursor-default'
            )}
            disabled={!canScrollRight}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <PerfumeSkeleton key={i} />
          ))}
        </div>
      )}

      {!isLoading && data?.items.length === 0 && (
        <EmptyState />
      )}

      {data && data.items.length > 0 && (
        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin -mx-4 px-4"
        >
          {data.items.map((perfume) => (
            <PerfumeCard key={perfume.id} perfume={perfume} />
          ))}
        </div>
      )}
    </section>
  );
}

// ── Perfume Card ──────────────────────────────────────────

function PerfumeCard({ perfume }: { perfume: PerfumeItem }) {
  const thumbnail = perfume.images?.[0]?.thumbnailPath;
  const [imgError, setImgError] = useState(false);
  const topNotes = perfume.notes
    .filter((n) => n.layer === 'TOP')
    .slice(0, 3)
    .map((n) => n.note.name);

  // Generate a consistent gradient based on perfume name
  const gradients = [
    'from-amber-900/60 to-orange-900/60',
    'from-rose-900/60 to-pink-900/60',
    'from-emerald-900/60 to-teal-900/60',
    'from-violet-900/60 to-purple-900/60',
    'from-sky-900/60 to-blue-900/60',
    'from-fuchsia-900/60 to-rose-900/60',
  ];
  const gradientIndex = perfume.name.charCodeAt(0) % gradients.length;
  const gradient = gradients[gradientIndex];
  const initial = perfume.name.charAt(0).toUpperCase();

  // Validate the thumbnail URL is a proper http(s) URL
  const isValidSrc = thumbnail && /^https?:\/\//i.test(thumbnail);

  return (
    <Link href={`/perfume/${perfume.id}`} className="flex-shrink-0 w-[160px] sm:w-[200px]">
      <div className="group cursor-pointer">
        {/* Card Image */}
        <div
          className={cn(
            'relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03] transition-all duration-300 group-hover:border-purple-500/30 group-hover:shadow-purple-glow/10',
          )}
        >
          {isValidSrc && !imgError ? (
            <Image
              src={thumbnail}
              alt={perfume.name}
              fill
              sizes="(max-width: 640px) 160px, 200px"
              className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              onError={() => setImgError(true)}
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

          {/* Price badge */}
          {perfume.priceMin != null && (
            <div className="absolute top-2 right-2 rounded-md bg-black/40 backdrop-blur-sm px-2 py-0.5">
              <span className="text-[10px] font-medium text-gold-300">${perfume.priceMin}</span>
            </div>
          )}
        </div>

        {/* Card Info */}
        <div className="mt-3 space-y-1">
          <h3 className="text-sm font-semibold text-foreground truncate" title={perfume.name}>
            {perfume.name}
          </h3>
          <p className="text-xs text-foreground-muted truncate">{perfume.brand.name}</p>

          {topNotes.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {topNotes.map((note) => (
                <span
                  key={note}
                  className="inline-block rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 text-[10px] text-foreground-muted"
                >
                  {note}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

// ─── Perfume Skeleton ───────────────────────────────────────

function PerfumeSkeleton() {
  return (
    <div className="flex-shrink-0 w-[160px] sm:w-[200px]">
      <div className="aspect-[3/4] w-full rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="mt-3 h-4 w-3/4 rounded bg-white/[0.03] animate-pulse" />
      <div className="mt-1 h-3 w-1/2 rounded bg-white/[0.03] animate-pulse" />
    </div>
  );
}

// ─── Empty State ───────────────────────────────────────────

function EmptyState() {
  return (
    <div className="glass-card py-12 text-center">
      <p className="text-sm text-foreground-muted">No perfumes found here yet.</p>
    </div>
  );
}

// ─── Explore Categories ───────────────────────────────────

interface CategoryChip {
  label: string;
  slug: string;
  color: string;
  icon: string;
}

function ExploreCategories() {
  const categories: CategoryChip[] = [
    { label: 'Woody', slug: 'woody', color: 'from-amber-700 to-amber-900', icon: '🌲' },
    { label: 'Fresh', slug: 'fresh', color: 'from-emerald-700 to-emerald-900', icon: '💚' },
    { label: 'Oriental', slug: 'oriental', color: 'from-orange-700 to-orange-900', icon: '🧡' },
    { label: 'Floral', slug: 'floral', color: 'from-rose-700 to-rose-900', icon: '🌸' },
    { label: 'Citrus', slug: 'citrus', color: 'from-yellow-700 to-yellow-900', icon: '🍋' },
    { label: 'Leather', slug: 'leather', color: 'from-stone-700 to-stone-900', icon: '🖤' },
    { label: 'Aquatic', slug: 'aquatic', color: 'from-sky-700 to-sky-900', icon: '💙' },
    { label: 'Gourmand', slug: 'gourmand', color: 'from-pink-700 to-pink-900', icon: '🍬' },
  ];

  return (
    <section>
      <h2 className="text-xl font-semibold text-foreground sm:text-2xl mb-5">
        Explore by Scent Family
      </h2>
      <div className="flex flex-wrap gap-3">
        {categories.map((cat) => (
          <Link
            key={cat.slug}
            href={`/categories/${cat.slug}`}
            className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02] px-5 py-3 transition-all duration-200 hover:border-purple-500/30 hover:bg-white/[0.05] hover:scale-[1.03]"
          >
            <span className="flex items-center gap-2">
              <span className="text-lg">{cat.icon}</span>
              <span className="text-sm font-medium text-foreground">{cat.label}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── Luxury Spotlight ───────────────────────────────────────

function LuxurySpotlight() {
  const [imgError, setImgError] = useState(false);
  const { data } = useQuery<PaginatedPerfumes>({
    queryKey: ['perfumes', 'luxury'],
    queryFn: () =>
      apiClient.get<PaginatedPerfumes>('/perfumes', {
        limit: 1,
        sortBy: 'priceMax',
        sortOrder: 'desc',
      }),
    staleTime: 60 * 1000,
  });

  const perfume = data?.items[0];
  if (!perfume) return null;

  const thumbnail = perfume.images?.[0]?.thumbnailPath;
  const isValidSrc = thumbnail && /^https?:\/\//i.test(thumbnail);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-purple-900/20 to-transparent p-6 sm:p-8">
      <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-gold-glow opacity-20 blur-3xl" />
      <div className="relative z-10 flex flex-col sm:flex-row items-center gap-6">
        {isValidSrc && !imgError && (
          <div className="relative h-48 w-48 flex-shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03]">
            <Image
              src={thumbnail}
              alt={perfume.name}
              fill
              sizes="200px"
              className="object-contain p-2"
              onError={() => setImgError(true)}
            />
          </div>
        )}
        <div className="flex-1 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/30 bg-gold-500/10 px-3 py-1 mb-3">
            <span className="text-xs font-medium text-gold-400">Luxury Spotlight</span>
          </div>
          <h3 className="text-2xl font-bold text-foreground mb-1">{perfume.name}</h3>
          <p className="text-foreground-muted mb-4">{perfume.brand.name}</p>
          <Link
            href={`/perfume/${perfume.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-600 to-gold-500 px-5 py-2.5 text-sm font-medium text-white shadow-gold-glow transition-all duration-200 hover:from-gold-500 hover:to-gold-400"
          >
            Explore This Scent
          </Link>
        </div>
      </div>
    </section>
  );
}

// ─── Clone Finder CTA ─────────────────────────────────────

function CloneFinderCTA() {
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-gradient-to-r from-purple-900/20 to-indigo-900/20 p-6 sm:p-10 text-center">
      <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
        Find the <span className="text-gradient-purple">Perfect Clone</span>
      </h2>
      <p className="text-foreground-muted max-w-lg mx-auto mb-6 text-sm sm:text-base">
        Discover affordable alternatives to your favorite luxury fragrances.
        Our AI detects clones with high accuracy.
      </p>
      <Link
        href="/clone-finder"
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 px-6 py-3 text-sm font-medium text-white shadow-purple-glow transition-all duration-200 hover:from-purple-500 hover:to-purple-400"
      >
        Try Clone Finder
      </Link>
    </section>
  );
}

// ─── AI Recommendations CTA ───────────────────────────────

function AIRecommendationsCTA() {
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-10 text-center">
      <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
        Not Sure What to Wear?
      </h2>
      <p className="text-foreground-muted max-w-lg mx-auto mb-6 text-sm sm:text-base">
        Describe the mood, occasion, or vibe you're going for — and let our AI
        curate personalized fragrance recommendations just for you.
      </p>
      <Link
        href="/ai-recommendations"
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 px-6 py-3 text-sm font-medium text-white shadow-purple-glow transition-all duration-200 hover:from-purple-500 hover:to-purple-400"
      >
        Get AI Recommendations
      </Link>
    </section>
  );
}
