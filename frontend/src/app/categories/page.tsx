'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LayoutGrid, Palette, Sparkles, Heart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';
import { useTranslation } from '@/lib/i18n';

interface Category {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  type: 'SCENT_FAMILY' | 'STYLE' | 'MOOD';
  _count?: { perfumes: number };
}

interface CategoriesResponse {
  scentFamilies: Category[];
  styles: Category[];
  moods: Category[];
}

const typeConfig = {
  SCENT_FAMILY: {
    labelEn: 'Scent Families',
    labelAr: 'عائلات العطور',
    icon: Palette,
    gradient: 'text-gradient-purple',
  },
  STYLE: {
    labelEn: 'Styles',
    labelAr: 'الأنماط',
    icon: Sparkles,
    gradient: 'text-gradient-gold',
  },
  MOOD: {
    labelEn: 'Moods',
    labelAr: 'المزاج',
    icon: Heart,
    gradient: 'text-gradient-purple',
  },
};

export default function CategoriesPage() {
  const { t, isRTL } = useTranslation();

  const { data, isLoading, error } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiClient.get<CategoriesResponse>('/categories'),
  });

  const renderCategoryGroup = (
    type: 'SCENT_FAMILY' | 'STYLE' | 'MOOD',
    categories: Category[],
  ) => {
    const config = typeConfig[type];
    const Icon = config.icon;

    return (
      <section key={type} className="space-y-4">
        <div className="flex items-center gap-3">
          <Icon size={20} className="text-purple-400" />
          <h2 className={`text-lg font-semibold ${config.gradient}`}>
            {isRTL ? config.labelAr : config.labelEn}
          </h2>
          <span className="text-xs text-foreground-subtle">
            ({categories.length})
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {categories.map((category) => (
            <Link key={category.id} href={`/categories/${category.slug}`}>
              <Card className="glass-card-hover h-full cursor-pointer transition-all duration-200 hover:border-purple-500/20">
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <h3 className="text-sm font-medium text-foreground">
                      {isRTL && category.nameAr ? category.nameAr : category.name}
                    </h3>
                    {category._count && (
                      <p className="mt-0.5 text-xs text-foreground-muted">
                        {category._count.perfumes} {isRTL ? 'عطر' : 'perfumes'}
                      </p>
                    )}
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05]">
                    <LayoutGrid size={14} className="text-foreground-subtle" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          {t('page.categories')}
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          {isRTL
            ? 'تصفح العطور حسب العائلة العطرية والنمط والمزاج'
            : 'Browse perfumes by scent family, style, and mood'}
        </p>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-8">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-4">
              <div className="h-6 w-40 animate-pulse rounded bg-white/[0.05]" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, j) => (
                  <Card key={j} className="animate-pulse">
                    <CardContent className="p-4">
                      <div className="h-4 w-24 rounded bg-white/[0.05]" />
                      <div className="mt-2 h-3 w-16 rounded bg-white/[0.05]" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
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

      {/* Categories Grouped by Type */}
      {data && (
        <div className="space-y-10">
          {data.scentFamilies?.length > 0 &&
            renderCategoryGroup('SCENT_FAMILY', data.scentFamilies)}
          {data.styles?.length > 0 &&
            renderCategoryGroup('STYLE', data.styles)}
          {data.moods?.length > 0 &&
            renderCategoryGroup('MOOD', data.moods)}

          {/* Empty state if all groups are empty */}
          {(!data.scentFamilies?.length && !data.styles?.length && !data.moods?.length) && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <LayoutGrid size={40} className="text-foreground-subtle" />
                <p className="mt-3 text-foreground-muted">{t('msg.noData')}</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
