'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import type { PerfumeDetail, SimilarPerfume, ClonePerfume } from '@/types/perfume';

// ─── Types ───────────────────────────────────────────────────

export interface PerfumeListItem {
  id: string;
  name: string;
  brand: { id: string; name: string; slug: string; isArabic?: boolean };
  gender: string;
  concentration: string;
  notes: { note: { id: string; name: string; nameAr?: string | null }; layer: string; prominence?: number | null }[];
  images: { id: string; thumbnailPath: string; isPrimary: boolean }[];
  priceMin?: number;
  priceMax?: number;
}

export interface PaginatedPerfumes {
  items: PerfumeListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PerfumeListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  brand?: string;
  gender?: string;
  concentration?: string;
  season?: string;
  category?: string;
}

// ─── Hooks ───────────────────────────────────────────────────

/**
 * Fetch a paginated list of perfumes with optional filters.
 */
export function usePerfumeList(params: PerfumeListParams = {}, enabled = true) {
  return useQuery<PaginatedPerfumes>({
    queryKey: ['perfumes', params],
    queryFn: () =>
      apiClient.get<PaginatedPerfumes>('/perfumes', {
        page: params.page,
        limit: params.limit,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
        brand: params.brand,
        gender: params.gender,
        concentration: params.concentration,
        season: params.season,
        category: params.category,
      }),
    enabled,
  });
}

/**
 * Fetch a single perfume's full detail by ID.
 */
export function usePerfumeDetail(id: string | undefined) {
  return useQuery<PerfumeDetail>({
    queryKey: ['perfume', id],
    queryFn: () => apiClient.get<PerfumeDetail>(`/perfumes/${id}`),
    enabled: !!id,
  });
}

/**
 * Fetch similar perfumes for a given perfume ID.
 */
export function useSimilarPerfumes(perfumeId: string | undefined) {
  return useQuery<SimilarPerfume[]>({
    queryKey: ['perfume', perfumeId, 'similar'],
    queryFn: () => apiClient.get<SimilarPerfume[]>(`/perfumes/${perfumeId}/similar`),
    enabled: !!perfumeId,
  });
}

/**
 * Fetch clone perfumes for a given perfume ID.
 */
export function useClonePerfumes(perfumeId: string | undefined) {
  return useQuery<ClonePerfume[]>({
    queryKey: ['perfume', perfumeId, 'clones'],
    queryFn: () => apiClient.get<ClonePerfume[]>(`/perfumes/${perfumeId}/clones`),
    enabled: !!perfumeId,
  });
}
