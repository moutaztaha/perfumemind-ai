'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Building2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { useTranslation } from '@/lib/i18n';

interface PerfumeListItem {
  id: string;
  name: string;
  brand: { name: string; slug: string };
  gender: string;
  concentration: string;
  images: { thumbnailPath: string }[];
  notes: { note: { name: string }; layer: string }[];
  priceMin?: number;
  priceMax?: number;
}

interface BrandDetail {
  id: string;
  name: string;
  slug: string;
  country?: string;
  description?: string;
  logoUrl?: string;
  isArabic: boolean;
}

interface PaginatedPerfumes {
  items: PerfumeListItem[];
  total: number;
  page: number;
  totalPages: number;
}

interface BrandBySlugResponse {
  brand: BrandDetail;
  perfumes: PaginatedPerfumes;
}

const PAGE_SIZE = 12;

export default function BrandDetailPage() {
  const { t, isRTL } = useTranslation();
  const params = useParams<{ slug: string }>();
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ['brand', params.slug, page],
    queryFn: () =>
      apiClient.get<BrandBySlugResponse>(`/brands/${params.slug}`, {
        page,
        limit: PAGE_SIZE,
      }),
    enabled: !!params.slug,
  });

  const totalPages = data ? data.perfumes.totalPages : 0;

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <Link href="/brands">
        <Button variant="ghost" size="sm" className="gap-2">
          {isRTL ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
          {t('btn.back')}
        </Button>
      </Link>

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-6">
          <Card className="animate-pulse">
            <CardContent className="p-6">
              <div className="h-6 w-48 rounded bg-white/[0.05]" />
              <div className="mt-2 h-4 w-32 rounded bg-white/[0.05]" />
              <div className="mt-4 h-16 w-full rounded bg-white/[0.05]" />
            </CardContent>
          </Card>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-4">
                  <div className="aspect-square rounded-lg bg-white/[0.05]" />
                  <div className="mt-3 h-4 w-2/3 rounded bg-white/[0.05]" />
                </CardContent>
              </Card>
            ))}
          </div>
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

      {/* Brand Info */}
      {data && (
        <>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-purple-500/10">
                  {data.brand.logoUrl ? (
                    <Image
                      src={data.brand.logoUrl}
                      alt={data.brand.name}
                      fill
                      className="rounded-lg object-contain p-2"
                      sizes="56px"
                    />
                  ) : (
                    <Building2 size={24} className="text-purple-400" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h1 className="text-xl font-bold text-foreground sm:text-2xl">
                      {data.brand.name}
                    </h1>
                    {data.brand.isArabic && (
                      <span className="rounded-full bg-gold-500/10 px-2.5 py-0.5 text-xs font-medium text-gold-400">
                        {isRTL ? 'عربي' : 'Arabic'}
                      </span>
                    )}
                  </div>
                  {data.brand.country && (
                    <p className="mt-0.5 text-sm text-foreground-muted">{data.brand.country}</p>
                  )}
                  {data.brand.description && (
                    <p className="mt-3 text-sm leading-relaxed text-foreground-subtle">
                      {data.brand.description}
                    </p>
                  )}
                  <p className="mt-3 text-sm text-foreground-muted">
                    {data.perfumes.total} {isRTL ? 'عطر في المكتبة' : 'perfumes in library'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Perfume Grid */}
          {data.perfumes.items.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <p className="text-foreground-muted">{t('msg.noResults')}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.perfumes.items.map((perfume) => (
                <Link key={perfume.id} href={`/perfume/${perfume.id}`}>
                  <Card className="glass-card-hover h-full cursor-pointer transition-all duration-200 hover:border-purple-500/20">
                    <CardContent className="p-4">
                      {/* Image */}
                      <div className="relative aspect-square overflow-hidden rounded-lg bg-white/[0.03]">
                        {perfume.images?.[0]?.thumbnailPath ? (
                          <Image
                            src={perfume.images[0].thumbnailPath}
                            alt={perfume.name}
                            fill
                            className="object-contain p-3"
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Building2 size={32} className="text-foreground-subtle" />
                          </div>
                        )}
                      </div>
                      {/* Info */}
                      <div className="mt-3">
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {perfume.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-2 text-xs text-foreground-muted">
                          <span className="capitalize">{perfume.gender.toLowerCase()}</span>
                          <span>·</span>
                          <span>{perfume.concentration}</span>
                        </div>
                        {/* Top Notes */}
                        {perfume.notes?.filter((n) => n.layer === 'TOP').length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {perfume.notes
                              .filter((n) => n.layer === 'TOP')
                              .slice(0, 3)
                              .map((n, i) => (
                                <span
                                  key={i}
                                  className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] text-purple-300"
                                >
                                  {n.note.name}
                                </span>
                              ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {isRTL ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
              </Button>
              <span className="text-sm text-foreground-muted">
                {page} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {isRTL ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
