'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api-client';

// ─── Types ───────────────────────────────────────────────────

export interface AdminStats {
  totalPerfumes: number;
  totalImages: number;
  pendingJobs: number;
  failedJobs: number;
  lastCrawlTimestamp: string | null;
}

export interface FailedJob {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  type: string;
  status: string;
  errors: unknown;
  itemsFound: number;
  itemsProcessed: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TriggerJobResponse {
  success: boolean;
  message: string;
  jobType: string;
  queuedAt: string;
}

export type TriggerJobType =
  | 'crawl-discovery'
  | 'crawl-reviews'
  | 'ai-similarity'
  | 'image-reprocess';

// ─── Hooks ───────────────────────────────────────────────────

/**
 * Fetch admin dashboard statistics.
 * Auto-refreshes every 30 seconds per Requirement 11.3.
 */
export function useAdminStats() {
  return useQuery<AdminStats>({
    queryKey: ['admin', 'stats'],
    queryFn: () => apiClient.get<AdminStats>('/admin/stats'),
    refetchInterval: 30_000,
  });
}

/**
 * Fetch paginated failed job logs.
 * Auto-refreshes every 30 seconds per Requirement 11.3.
 */
export function useFailedJobs(page = 1, limit = 50) {
  return useQuery<PaginatedResponse<FailedJob>>({
    queryKey: ['admin', 'failed-jobs', page],
    queryFn: () =>
      apiClient.get<PaginatedResponse<FailedJob>>('/admin/failed-jobs', {
        page,
        limit,
      }),
    refetchInterval: 30_000,
  });
}

/**
 * Mutation to trigger a job via POST /api/admin/jobs/trigger.
 * Invalidates admin queries on success per Requirement 11.4.
 */
export function useTriggerJob() {
  const queryClient = useQueryClient();

  return useMutation<TriggerJobResponse, ApiError, TriggerJobType>({
    mutationFn: (type) =>
      apiClient.post<TriggerJobResponse>('/admin/jobs/trigger', { type }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}
