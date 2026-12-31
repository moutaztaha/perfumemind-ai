'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

// ─── Types ───────────────────────────────────────────────────

export interface BrandListItem {
  id: string;
  name: string;
  slug: string;
  country?: string;
  description?: string;
  logoUrl?: string;
  isArabic: boolean;
  _count?: { perfumes: number };
}

export interface BrandPerfumeItem {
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

export interface BrandDetail {
  id: string;
  name: string;
  slug: string;
  country?: string;
  description?: string;
  logoUrl?: string;
  isArabic: boolean;
  perfumes: BrandPerfumeItem[];
  totalPerfumes: number;
}

// ─── Hooks ───────────────────────────────────────────────────

/**
 * Fetch the full list of brands.
 */
export function useBrandList() {
  return useQuery<BrandListItem[]>({
    queryKey: ['brands'],
    queryFn: () => apiClient.get<BrandListItem[]>('/brands'),
  });
}

/**
 * Fetch a single brand's detail with its perfumes (paginated).
 */
export function useBrandDetail(slug: string | undefined, page = 1, limit = 12) {
  return useQuery<BrandDetail>({
    queryKey: ['brand', slug, page],
    queryFn: () =>
      apiClient.get<BrandDetail>(`/brands/${slug}`, { page, limit }),
    enabled: !!slug,
  });
}
