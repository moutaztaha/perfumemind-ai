'use client';

import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

// ─── Types ───────────────────────────────────────────────────

export interface PerfumeSearchResult {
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

export interface SearchResponse {
  results: PerfumeSearchResult[];
  total: number;
  page: number;
  totalPages: number;
  suggestions?: string[];
}

export interface AutocompleteResponse {
  suggestions: { text: string; type: 'perfume' | 'brand' | 'note' }[];
}

export interface SearchFilters {
  brand?: string;
  season?: string;
  gender?: string;
  category?: string;
  concentration?: string;
  priceMin?: number;
  priceMax?: number;
}

export interface SearchParams {
  query: string;
  type?: 'fulltext' | 'semantic';
  filters?: SearchFilters;
  page?: number;
  limit?: number;
}

// ─── Hooks ───────────────────────────────────────────────────

/**
 * Fetch autocomplete suggestions as the user types.
 * Only enabled when query has at least 2 characters.
 */
export function useAutocomplete(query: string, enabled = true) {
  return useQuery<AutocompleteResponse>({
    queryKey: ['autocomplete', query],
    queryFn: () =>
      apiClient.get<AutocompleteResponse>('/search/autocomplete', { q: query }),
    enabled: enabled && query.length >= 2,
    staleTime: 30 * 1000,
  });
}

/**
 * Perform a full-text or semantic search with filters and pagination.
 * Only enabled when query is non-empty.
 */
export function useSearch(params: SearchParams, enabled = true) {
  return useQuery<SearchResponse>({
    queryKey: ['search', params.query, params.type, params.filters, params.page],
    queryFn: () =>
      apiClient.post<SearchResponse>('/search', {
        query: params.query,
        type: params.type ?? 'fulltext',
        filters: params.filters,
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      }),
    enabled: enabled && params.query.length > 0,
    staleTime: 60 * 1000,
  });
}

/**
 * Mutation-based semantic search for one-off queries (e.g., from a button click).
 */
export function useSemanticSearchMutation() {
  return useMutation<SearchResponse, Error, SearchParams>({
    mutationFn: (params) =>
      apiClient.post<SearchResponse>('/search', {
        query: params.query,
        type: 'semantic',
        filters: params.filters,
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      }),
  });
}
