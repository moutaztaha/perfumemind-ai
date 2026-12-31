'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { Building2, Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { useTranslation } from '@/lib/i18n';

interface Brand {
  id: string;
  name: string;
  slug: string;
  country?: string;
  description?: string;
  logoUrl?: string;
  isArabic: boolean;
  _count?: { perfumes: number };
}

type FilterMode = 'all' | 'arabic';

export default function BrandsPage() {
  const { t, isRTL } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');

  const { data: brands, isLoading, error } = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiClient.get<Brand[]>('/brands'),
  });

  const filteredBrands = brands?.filter((brand) => {
    const matchesSearch = brand.name.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'all' || (filter === 'arabic' && brand.isArabic);
    return matchesSearch && matchesFilter;
  }) ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
            {t('page.brands')}
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            {isRTL
              ? 'استكشف جميع العلامات التجارية للعطور'
              : 'Explore all perfume brands in the library'}
          </p>
        </div>
        {brands && (
          <span className="text-sm text-foreground-subtle">
            {filteredBrands.length} {isRTL ? 'علامة تجارية' : 'brands'}
          </span>
        )}
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            size={16}
            className={`absolute top-1/2 -translate-y-1/2 text-foreground-subtle ${isRTL ? 'right-3' : 'left-3'}`}
          />
          <Input
            placeholder={isRTL ? 'ابحث عن علامة تجارية...' : 'Search brands...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={isRTL ? 'pr-9' : 'pl-9'}
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant={filter === 'all' ? 'default' : 'secondary'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            {isRTL ? 'الكل' : 'All'}
          </Button>
          <Button
            variant={filter === 'arabic' ? 'default' : 'secondary'}
            size="sm"
            onClick={() => setFilter('arabic')}
          >
            {isRTL ? 'عربية' : 'Arabic'}
          </Button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5">
                <div className="h-10 w-10 rounded-lg bg-white/[0.05]" />
                <div className="mt-3 h-4 w-2/3 rounded bg-white/[0.05]" />
                <div className="mt-2 h-3 w-1/3 rounded bg-white/[0.05]" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-foreground-muted">{t('msg.error')}</p>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredBrands.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Building2 size={40} className="text-foreground-subtle" />
            <p className="mt-3 text-foreground-muted">{t('msg.noResults')}</p>
          </CardContent>
        </Card>
      )}

      {/* Brands Grid */}
      {!isLoading && !error && filteredBrands.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredBrands.map((brand) => (
            <Link key={brand.id} href={`/brands/${brand.slug}`}>
              <Card className="glass-card-hover h-full cursor-pointer transition-all duration-200 hover:border-purple-500/20">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/10">
                      {brand.logoUrl ? (
                        <Image
                          src={brand.logoUrl}
                          alt={brand.name}
                          fill
                          className="rounded object-contain p-1"
                          sizes="40px"
                        />
                      ) : (
                        <Building2 size={18} className="text-purple-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {brand.name}
                      </h3>
                      {brand.country && (
                        <p className="text-xs text-foreground-subtle">{brand.country}</p>
                      )}
                    </div>
                    {brand.isArabic && (
                      <span className="shrink-0 rounded-full bg-gold-500/10 px-2 py-0.5 text-[10px] font-medium text-gold-400">
                        {isRTL ? 'عربي' : 'Arabic'}
                      </span>
                    )}
                  </div>
                  {brand._count && (
                    <p className="mt-3 text-xs text-foreground-muted">
                      {brand._count.perfumes} {isRTL ? 'عطر' : 'perfumes'}
                    </p>
                  )}
                  {brand.description && (
                    <p className="mt-2 line-clamp-2 text-xs text-foreground-subtle">
                      {brand.description}
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
