'use client';

import { useMutation } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api-client';

// ─── Types ───────────────────────────────────────────────────

export interface RecommendedPerfume {
  id: string | null;
  name: string;
  brand: string;
  description?: string;
  notes?: string;
  occasion?: string;
  priceRange?: string;
  similarityScore?: number;
  imageUrl: string | null;
  perfumeId: string | null;
  saved: boolean;
}

export interface RecommendationApiResponse {
  recommendations: RecommendedPerfume[];
  query: string;
  model: string;
  total: number;
}

export interface RecommendationRequest {
  query: string;
  limit?: number;
  sourcePerfume?: string;
  modes?: string[];
}

// ─── Hooks ───────────────────────────────────────────────────

/**
 * Mutation hook for AI-powered perfume recommendations.
 * Sends a natural language query to POST /api/recommendations.
 */
export function useRecommendations() {
  return useMutation<RecommendationApiResponse, ApiError, RecommendationRequest>({
    mutationFn: (request) =>
      apiClient.post<RecommendationApiResponse>('/recommendations', {
        query: request.query,
        limit: request.limit ?? 5,
        sourcePerfume: request.sourcePerfume,
        modes: request.modes,
      }),
  });
}
