'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Search, SlidersHorizontal, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import { apiClient } from '@/lib/api-client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

// ─── Types ───────────────────────────────────────────────────

interface PerfumeSearchResult {
  id: string;
  name: string;
  brand: string;
  gender: string;
  concentration: string;
  seasons: string[];
  topNotes: string[];
  thumbnailPath: string | null;
  relevanceScore: number;
}

interface SearchResponse {
  results: PerfumeSearchResult[];
  total: number;
  page: number;
  totalPages: number;
  suggestions?: string[];
}

interface AutocompleteResponse {
  suggestions: { text: string; type: 'perfume' | 'brand' | 'note' }[];
}

interface SearchFilters {
  brand?: string;
  season?: string;
  gender?: string;
  category?: string;
  concentration?: string;
  priceMin?: number;
  priceMax?: number;
}

// ─── Constants ───────────────────────────────────────────────

const RESULTS_PER_PAGE = 20;
const AUTOCOMPLETE_MIN_CHARS = 2;
const DEBOUNCE_MS = 300;

const GENDER_OPTIONS = ['MASCULINE', 'FEMININE', 'UNISEX'] as const;
const SEASON_OPTIONS = ['SPRING', 'SUMMER', 'FALL', 'WINTER'] as const;
const CONCENTRATION_OPTIONS = ['EDT', 'EDP', 'PARFUM', 'COLOGNE', 'OTHER'] as const;

// ─── Hooks ───────────────────────────────────────────────────

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

// ─── Search Page Component ───────────────────────────────────

export default function SearchPage() {
  const { t, isRTL } = useTranslation();

  // State
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [searchType, setSearchType] = useState<'fulltext' | 'semantic'>('fulltext');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<HTMLDivElement>(null);

  const debouncedQuery = useDebounce(query, DEBOUNCE_MS);

  // Close autocomplete on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        autocompleteRef.current &&
        !autocompleteRef.current.contains(event.target as Node) &&
        searchInputRef.current &&
        !searchInputRef.current.contains(event.target as Node)
      ) {
        setShowAutocomplete(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Autocomplete query
  const { data: autocompleteData } = useQuery<AutocompleteResponse>({
    queryKey: ['autocomplete', debouncedQuery],
    queryFn: () =>
      apiClient.get<AutocompleteResponse>('/search/autocomplete', {
        q: debouncedQuery,
      }),
    enabled: debouncedQuery.length >= AUTOCOMPLETE_MIN_CHARS && showAutocomplete,
    staleTime: 30 * 1000,
  });

  // Search query
  const {
    data: searchData,
    isLoading: isSearching,
    isFetching,
  } = useQuery<SearchResponse>({
    queryKey: ['search', debouncedQuery, filters, page, searchType],
    queryFn: () =>
      apiClient.post<SearchResponse>('/search', {
        query: debouncedQuery,
        type: searchType,
        filters,
        page,
        limit: RESULTS_PER_PAGE,
      }),
    enabled: debouncedQuery.length > 0,
    staleTime: 60 * 1000,
  });

  // Handlers
  const handleQueryChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setPage(1);
    if (e.target.value.length >= AUTOCOMPLETE_MIN_CHARS) {
      setShowAutocomplete(true);
    } else {
      setShowAutocomplete(false);
    }
  }, []);

  const handleAutocompleteSelect = useCallback((text: string) => {
    setQuery(text);
    setShowAutocomplete(false);
    setPage(1);
  }, []);

  const handleFilterChange = useCallback(
    (key: keyof SearchFilters, value: string | number | undefined) => {
      setFilters((prev) => ({ ...prev, [key]: value || undefined }));
      setPage(1);
    },
    [],
  );

  const handleClearFilters = useCallback(() => {
    setFilters({});
    setPage(1);
  }, []);

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const hasActiveFilters = Object.values(filters).some((v) => v !== undefined);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
        {t('page.search')}
      </h1>

      {/* Search Input with Autocomplete */}
      <div className="relative">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className={cn(
                'absolute top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted',
                isRTL ? 'right-3' : 'left-3',
              )}
            />
            <Input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={handleQueryChange}
              onFocus={() => {
                if (query.length >= AUTOCOMPLETE_MIN_CHARS) setShowAutocomplete(true);
              }}
              placeholder={t('msg.searchPlaceholder')}
              className={cn('h-12 text-base', isRTL ? 'pr-10 pl-4' : 'pl-10 pr-4')}
              aria-label={t('page.search')}
              aria-autocomplete="list"
              aria-expanded={showAutocomplete && !!autocompleteData?.suggestions?.length}
            />
          </div>

          {/* Search Type Toggle */}
          <div className="hidden sm:flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.03] p-1">
            <button
              onClick={() => { setSearchType('fulltext'); setPage(1); }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                searchType === 'fulltext'
                  ? 'bg-purple-600/80 text-white'
                  : 'text-foreground-muted hover:text-foreground',
              )}
            >
              Text
            </button>
            <button
              onClick={() => { setSearchType('semantic'); setPage(1); }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                searchType === 'semantic'
                  ? 'bg-purple-600/80 text-white'
                  : 'text-foreground-muted hover:text-foreground',
              )}
            >
              Semantic
            </button>
          </div>

          {/* Filter Toggle (Mobile) */}
          <Button
            variant="secondary"
            size="icon"
            onClick={() => setShowFilters(!showFilters)}
            className="lg:hidden"
            aria-label={t('btn.filter')}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </Button>
        </div>

        {/* Autocomplete Dropdown */}
        {showAutocomplete && autocompleteData?.suggestions && autocompleteData.suggestions.length > 0 && (
          <div
            ref={autocompleteRef}
            className="absolute z-50 mt-1 w-full rounded-lg border border-white/[0.1] bg-background/95 backdrop-blur-xl shadow-lg"
            role="listbox"
          >
            {autocompleteData.suggestions.map((suggestion, index) => (
              <button
                key={`${suggestion.text}-${index}`}
                onClick={() => handleAutocompleteSelect(suggestion.text)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-white/[0.05] transition-colors first:rounded-t-lg last:rounded-b-lg"
                role="option"
              >
                <Search className="h-3.5 w-3.5 text-foreground-muted flex-shrink-0" />
                <span className="truncate">{suggestion.text}</span>
                <span className="ml-auto text-xs text-foreground-muted capitalize">
                  {suggestion.type}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content: Filters + Results */}
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Filter Sidebar */}
        <FilterSidebar
          filters={filters}
          showFilters={showFilters}
          hasActiveFilters={hasActiveFilters}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
          onClose={() => setShowFilters(false)}
          isRTL={isRTL}
        />

        {/* Results Area */}
        <div className="flex-1 min-w-0">
          {/* Results Count */}
          {searchData && debouncedQuery.length > 0 && (
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-foreground-muted">
                {searchData.total} {searchData.total === 1 ? 'result' : 'results'} found
              </p>
              {isFetching && (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
              )}
            </div>
          )}

          {/* Loading State */}
          {isSearching && debouncedQuery.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          )}

          {/* Results Grid */}
          {searchData && searchData.results.length > 0 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {searchData.results.map((perfume) => (
                  <PerfumeResultCard key={perfume.id} perfume={perfume} isRTL={isRTL} />
                ))}
              </div>

              {/* Pagination */}
              {searchData.totalPages > 1 && (
                <Pagination
                  currentPage={searchData.page}
                  totalPages={searchData.totalPages}
                  onPageChange={handlePageChange}
                  isRTL={isRTL}
                />
              )}
            </>
          )}

          {/* No Results */}
          {searchData && searchData.results.length === 0 && debouncedQuery.length > 0 && (
            <NoResults
              query={debouncedQuery}
              suggestions={searchData.suggestions}
              onSuggestionClick={(s) => { setQuery(s); setPage(1); }}
            />
          )}

          {/* Empty State (no query) */}
          {debouncedQuery.length === 0 && (
            <EmptySearchState />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Filter Sidebar Component ────────────────────────────────

interface FilterSidebarProps {
  filters: SearchFilters;
  showFilters: boolean;
  hasActiveFilters: boolean;
  onFilterChange: (key: keyof SearchFilters, value: string | number | undefined) => void;
  onClearFilters: () => void;
  onClose: () => void;
  isRTL: boolean;
}

function FilterSidebar({
  filters,
  showFilters,
  hasActiveFilters,
  onFilterChange,
  onClearFilters,
  onClose,
  isRTL,
}: FilterSidebarProps) {
  const { t } = useTranslation();

  return (
    <>
      {/* Mobile Overlay */}
      {showFilters && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 z-50 h-full w-72 overflow-y-auto bg-background/95 backdrop-blur-xl border-white/[0.08] p-5 transition-transform duration-300 lg:static lg:z-auto lg:h-auto lg:w-64 lg:translate-x-0 lg:rounded-xl lg:border lg:bg-white/[0.03] lg:backdrop-blur-md',
          isRTL ? 'right-0 border-l' : 'left-0 border-r',
          showFilters
            ? 'translate-x-0'
            : isRTL
              ? 'translate-x-full'
              : '-translate-x-full',
        )}
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">{t('btn.filter')}</h2>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={onClearFilters}
                className="text-xs text-purple-400 hover:text-purple-300 transition-colors"
              >
                {t('btn.clear')}
              </button>
            )}
            <button
              onClick={onClose}
              className="lg:hidden text-foreground-muted hover:text-foreground"
              aria-label="Close filters"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Brand Filter */}
        <FilterSection label={t('label.brand')}>
          <Input
            type="text"
            value={filters.brand || ''}
            onChange={(e) => onFilterChange('brand', e.target.value)}
            placeholder="e.g. Dior, Lattafa..."
            className="h-8 text-xs"
          />
        </FilterSection>

        {/* Gender Filter */}
        <FilterSection label={t('label.gender')}>
          <div className="flex flex-wrap gap-1.5">
            {GENDER_OPTIONS.map((gender) => (
              <FilterChip
                key={gender}
                label={gender.charAt(0) + gender.slice(1).toLowerCase()}
                isActive={filters.gender === gender}
                onClick={() =>
                  onFilterChange('gender', filters.gender === gender ? undefined : gender)
                }
              />
            ))}
          </div>
        </FilterSection>

        {/* Season Filter */}
        <FilterSection label={t('label.season')}>
          <div className="flex flex-wrap gap-1.5">
            {SEASON_OPTIONS.map((season) => (
              <FilterChip
                key={season}
                label={season.charAt(0) + season.slice(1).toLowerCase()}
                isActive={filters.season === season}
                onClick={() =>
                  onFilterChange('season', filters.season === season ? undefined : season)
                }
              />
            ))}
          </div>
        </FilterSection>

        {/* Concentration Filter */}
        <FilterSection label={t('label.concentration')}>
          <div className="flex flex-wrap gap-1.5">
            {CONCENTRATION_OPTIONS.map((conc) => (
              <FilterChip
                key={conc}
                label={conc}
                isActive={filters.concentration === conc}
                onClick={() =>
                  onFilterChange('concentration', filters.concentration === conc ? undefined : conc)
                }
              />
            ))}
          </div>
        </FilterSection>

        {/* Category Filter */}
        <FilterSection label="Category">
          <Input
            type="text"
            value={filters.category || ''}
            onChange={(e) => onFilterChange('category', e.target.value)}
            placeholder="e.g. woody, fresh..."
            className="h-8 text-xs"
          />
        </FilterSection>

        {/* Price Range Filter */}
        <FilterSection label={t('label.priceRange')}>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              value={filters.priceMin ?? ''}
              onChange={(e) =>
                onFilterChange('priceMin', e.target.value ? Number(e.target.value) : undefined)
              }
              placeholder="Min"
              className="h-8 text-xs"
              min={0}
            />
            <span className="text-foreground-muted text-xs">–</span>
            <Input
              type="number"
              value={filters.priceMax ?? ''}
              onChange={(e) =>
                onFilterChange('priceMax', e.target.value ? Number(e.target.value) : undefined)
              }
              placeholder="Max"
              className="h-8 text-xs"
              min={0}
            />
          </div>
        </FilterSection>
      </aside>
    </>
  );
}

// ─── Filter Section ──────────────────────────────────────────

function FilterSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

// ─── Filter Chip ─────────────────────────────────────────────

function FilterChip({
  label,
  isActive,
  onClick,
}: {
  label: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
        isActive
          ? 'bg-purple-600/80 text-white'
          : 'border border-white/[0.1] bg-white/[0.03] text-foreground-muted hover:bg-white/[0.08] hover:text-foreground',
      )}
    >
      {label}
    </button>
  );
}

// ─── Perfume Result Card ─────────────────────────────────────

function PerfumeResultCard({
  perfume,
  isRTL,
}: {
  perfume: PerfumeSearchResult;
  isRTL: boolean;
}) {
  return (
    <a href={`/perfume/${perfume.id}`}>
      <Card className="group overflow-hidden transition-all duration-200 hover:border-purple-500/30 hover:shadow-purple-glow/10">
        {/* Image */}
        <div className="relative aspect-square w-full overflow-hidden bg-white/[0.02]">
          {perfume.thumbnailPath ? (
            <Image
              src={perfume.thumbnailPath}
              alt={perfume.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <div className="text-4xl text-foreground-muted/30">🧴</div>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="p-3 space-y-1.5">
          <h3 className="text-sm font-semibold text-foreground truncate group-hover:text-purple-300 transition-colors">
            {perfume.name}
          </h3>
          <p className="text-xs text-foreground-muted truncate">{perfume.brand}</p>

          {/* Meta Tags */}
          <div className="flex flex-wrap items-center gap-1.5">
            {perfume.seasons?.[0] && (
              <MetaTag label={perfume.seasons[0]} />
            )}
            <MetaTag label={perfume.gender?.charAt(0) + perfume.gender?.slice(1).toLowerCase()} />
            <MetaTag label={perfume.concentration} />
          </div>

          {/* Top Notes */}
          {perfume.topNotes && perfume.topNotes.length > 0 && (
            <div className="pt-1">
              <p className="text-[10px] text-foreground-muted/70 uppercase tracking-wider mb-0.5">
                Top Notes
              </p>
              <p className="text-xs text-foreground-muted truncate">
                {perfume.topNotes.slice(0, 3).join(', ')}
              </p>
            </div>
          )}
        </div>
      </Card>
    </a>
  );
}

// ─── Meta Tag ────────────────────────────────────────────────

function MetaTag({ label }: { label: string }) {
  if (!label) return null;
  return (
    <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-foreground-muted">
      {label}
    </span>
  );
}

// ─── Pagination ──────────────────────────────────────────────

function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  isRTL,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  isRTL: boolean;
}) {
  const pages = generatePageNumbers(currentPage, totalPages);

  return (
    <nav
      className="mt-8 flex items-center justify-center gap-1"
      aria-label="Pagination"
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        aria-label="Previous page"
      >
        {isRTL ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
      </Button>

      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-foreground-muted">
            …
          </span>
        ) : (
          <Button
            key={p}
            variant={p === currentPage ? 'default' : 'ghost'}
            size="sm"
            onClick={() => onPageChange(p as number)}
            className="min-w-[2rem]"
          >
            {p}
          </Button>
        ),
      )}

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        aria-label="Next page"
      >
        {isRTL ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </Button>
    </nav>
  );
}

function generatePageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | '...')[] = [1];

  if (current > 3) pages.push('...');

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) pages.push('...');

  pages.push(total);

  return pages;
}

// ─── No Results Component ────────────────────────────────────

function NoResults({
  query,
  suggestions,
  onSuggestionClick,
}: {
  query: string;
  suggestions?: string[];
  onSuggestionClick: (suggestion: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 text-5xl">🔍</div>
      <h3 className="text-lg font-semibold text-foreground">{t('msg.noResults')}</h3>
      <p className="mt-2 max-w-md text-sm text-foreground-muted">
        No perfumes found for &ldquo;{query}&rdquo;. Try adjusting your search or filters.
      </p>

      {suggestions && suggestions.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs text-foreground-muted">Did you mean:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => onSuggestionClick(suggestion)}
                className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-sm text-purple-300 hover:bg-purple-500/20 transition-colors"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Empty Search State ──────────────────────────────────────

function EmptySearchState() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 text-5xl opacity-50">✨</div>
      <h3 className="text-lg font-semibold text-foreground">{t('page.search')}</h3>
      <p className="mt-2 max-w-md text-sm text-foreground-muted">
        Search by perfume name, brand, notes, accords, or describe what you&apos;re looking for
        using semantic search.
      </p>
    </div>
  );
}

// ─── Skeleton Card ───────────────────────────────────────────

function SkeletonCard() {
  return (
    <Card className="overflow-hidden animate-pulse">
      <div className="aspect-square w-full bg-white/[0.05]" />
      <div className="p-3 space-y-2">
        <div className="h-4 w-3/4 rounded bg-white/[0.05]" />
        <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
        <div className="flex gap-1.5">
          <div className="h-4 w-12 rounded-full bg-white/[0.05]" />
          <div className="h-4 w-14 rounded-full bg-white/[0.05]" />
        </div>
      </div>
    </Card>
  );
}
