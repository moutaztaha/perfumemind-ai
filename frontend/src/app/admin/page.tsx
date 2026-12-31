'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  Database,
  Image,
  Clock,
  AlertTriangle,
  RefreshCw,
  Play,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────

interface AdminStats {
  totalPerfumes: number;
  totalImages: number;
  pendingJobs: number;
  failedJobs: number;
  lastCrawlTimestamp: string | null;
}

interface FailedJob {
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

interface ActiveJob {
  id: string;
  type: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'RETRYING';
  sourceUrl: string | null;
  itemsFound: number;
  itemsProcessed: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  source: { name: string };
  errors?: unknown;
}

interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface TriggerJobResponse {
  success: boolean;
  message: string;
  jobId: string;
  jobType: string;
  queuedAt: string;
}

type TriggerJobType = 'crawl-discovery' | 'crawl-reviews' | 'ai-similarity' | 'image-reprocess';

// ─── Component ───────────────────────────────────────────────

export default function AdminDashboardPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [failedJobsPage, setFailedJobsPage] = useState(1);
  const [activeJobIds, setActiveJobIds] = useState<Set<string>>(new Set());
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // ─── Queries ─────────────────────────────────────────────

  const { data: stats, isLoading: statsLoading } = useQuery<AdminStats>({
    queryKey: ['admin', 'stats'],
    queryFn: () => apiClient.get<AdminStats>('/admin/stats'),
    refetchInterval: 5_000,
  });

  const { data: activeJobs } = useQuery<ActiveJob[]>({
    queryKey: ['admin', 'active-jobs'],
    queryFn: () => apiClient.get<ActiveJob[]>('/admin/jobs/active'),
    refetchInterval: 3_000, // Poll every 3 seconds for live progress
    enabled: activeJobIds.size > 0 || true, // always poll
  });

  const { data: failedJobs, isLoading: failedJobsLoading } = useQuery<PaginatedResponse<FailedJob>>({
    queryKey: ['admin', 'failed-jobs', failedJobsPage],
    queryFn: () =>
      apiClient.get<PaginatedResponse<FailedJob>>('/admin/failed-jobs', {
        page: failedJobsPage,
        limit: 50,
      }),
    refetchInterval: 30_000,
  });

  // ─── Mutations ───────────────────────────────────────────

  const triggerJobMutation = useMutation<TriggerJobResponse, ApiError, TriggerJobType>({
    mutationFn: (type) => apiClient.post<TriggerJobResponse>('/admin/jobs/trigger', { type }),
    onSuccess: (data) => {
      setActiveJobIds((prev) => new Set([...prev, data.jobId]));
      setNotification({
        type: 'success',
        message: `✅ ${data.jobType} started — watch progress below`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      setTimeout(() => setNotification(null), 8000);
    },
    onError: (error) => {
      setNotification({
        type: 'error',
        message: error.message || 'Failed to queue job. Please try again.',
      });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  // ─── Helpers ─────────────────────────────────────────────

  function formatTimestamp(ts: string | null | undefined): string {
    if (!ts) return '—';
    return new Date(ts).toLocaleString();
  }

  function getFailureReason(errors: unknown): string {
    if (!errors) return 'Unknown error';
    if (Array.isArray(errors) && errors.length > 0) {
      const first = errors[0];
      if (typeof first === 'string') return first;
      if (typeof first === 'object' && first !== null && 'message' in first) {
        return (first as { message: string }).message;
      }
    }
    if (typeof errors === 'string') return errors;
    return 'Unknown error';
  }

  // ─── Render ──────────────────────────────────────────────

  // De-duplicate activeJobs to prevent duplicate key warnings from API race conditions
  const uniqueActiveJobs = activeJobs
    ? Array.from(new Map(activeJobs.map((job) => [job.id, job])).values())
    : [];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          {t('page.admin')}
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Monitor system operations, manage jobs, and review data quality.
        </p>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          role="alert"
          className={`rounded-lg border px-4 py-3 text-sm ${
            notification.type === 'success'
              ? 'border-green-500/30 bg-green-500/10 text-green-400'
              : 'border-red-500/30 bg-red-500/10 text-red-400'
          }`}
        >
          {notification.message}
        </div>
      )}

      {/* Stats Cards */}
      <section aria-label="Database statistics">
        <h2 className="mb-4 text-lg font-semibold text-foreground">
          Database Statistics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            icon={<Database className="h-5 w-5 text-purple-400" />}
            label={t('admin.totalPerfumes')}
            value={statsLoading ? '...' : String(stats?.totalPerfumes ?? 0)}
          />
          <StatCard
            icon={<Image className="h-5 w-5 text-blue-400" />}
            label={t('admin.totalImages')}
            value={statsLoading ? '...' : String(stats?.totalImages ?? 0)}
          />
          <StatCard
            icon={<Clock className="h-5 w-5 text-yellow-400" />}
            label={t('admin.pendingJobs')}
            value={statsLoading ? '...' : String(stats?.pendingJobs ?? 0)}
          />
          <StatCard
            icon={<AlertTriangle className="h-5 w-5 text-red-400" />}
            label={t('admin.failedJobs')}
            value={statsLoading ? '...' : String(stats?.failedJobs ?? 0)}
          />
          <StatCard
            icon={<RefreshCw className="h-5 w-5 text-green-400" />}
            label={t('admin.lastCrawl')}
            value={statsLoading ? '...' : formatTimestamp(stats?.lastCrawlTimestamp)}
            small
          />
        </div>
      </section>

      {/* Manual Trigger Buttons */}
      <section aria-label="Job triggers">
        <h2 className="mb-4 text-lg font-semibold text-foreground">
          Manual Job Triggers
        </h2>
        <div className="flex flex-wrap gap-3">
          <TriggerButton
            label={t('admin.triggerCrawl')}
            jobType="crawl-discovery"
            isLoading={triggerJobMutation.isPending}
            onTrigger={(type) => triggerJobMutation.mutate(type)}
          />
          <TriggerButton
            label={t('admin.triggerSimilarity')}
            jobType="ai-similarity"
            isLoading={triggerJobMutation.isPending}
            onTrigger={(type) => triggerJobMutation.mutate(type)}
          />
          <TriggerButton
            label={t('admin.triggerReprocess')}
            jobType="image-reprocess"
            isLoading={triggerJobMutation.isPending}
            onTrigger={(type) => triggerJobMutation.mutate(type)}
          />
        </div>
      </section>

      {/* Live Job Progress Panel */}
      {uniqueActiveJobs.length > 0 && (
        <section aria-label="Active jobs">
          <h2 className="mb-4 text-lg font-semibold text-foreground flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-500" />
            </span>
            Live Job Progress
          </h2>
          <div className="space-y-3">
            {uniqueActiveJobs.map((job) => (
              <JobProgressCard key={job.id} job={job} />
            ))}
          </div>
        </section>
      )}

      {/* Dashboard Sections Overview */}
      <section aria-label="Dashboard sections">
        <h2 className="mb-4 text-lg font-semibold text-foreground">
          System Sections
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SectionCard title="AI Provider Settings" description="Configure active model provider, API credentials, and default models" href="/admin/settings" />
          <SectionCard title="Perfume Image Manager" description="Add, replace, or remove perfume bottle images" href="/admin/perfumes" />
          <SectionCard title="Brand Manager" description="Rename, merge, or delete duplicate brands" href="/admin/brands" />
          <SectionCard title="Note Manager" description="Rename, merge, or delete duplicate fragrance notes" href="/admin/notes" />
          <SectionCard title="Crawler Monitoring" description="View active crawlers, schedules, and source status" href="/admin/crawlers" />
          <SectionCard title="Perfume Management" description="Browse, edit, and manage perfume records" href="/admin/perfume-management" />
          <SectionCard title="Image Management" description="Monitor image processing and storage" href="/admin/images" />
          <SectionCard title="AI Processing Logs" description="Review AI extraction and analysis activity" href="/admin/ai-logs" />
          <SectionCard title="Similarity Review" description="Inspect similarity calculations and scores" href="/admin/similarity" />
          <SectionCard title="Source Management" description="Configure and manage crawl sources" href="/admin/sources" />
          <SectionCard title="Database Statistics" description="View counts, growth, and data health" href="/admin/stats" />
          <SectionCard title="Failed Job Logs" description="Investigate and retry failed operations" href="/admin/failed-jobs" />
        </div>
      </section>

      {/* Failed Jobs Table */}
      <section aria-label="Failed job logs">
        <h2 className="mb-4 text-lg font-semibold text-foreground">
          Failed Job Logs
        </h2>
        <Card>
          <CardContent className="p-0">
            {failedJobsLoading ? (
              <div className="flex items-center justify-center py-12 text-foreground-muted">
                Loading failed jobs...
              </div>
            ) : !failedJobs?.items.length ? (
              <div className="flex items-center justify-center py-12 text-foreground-muted">
                No failed jobs found.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-left text-foreground-muted">
                        <th className="px-4 py-3 font-medium">Source</th>
                        <th className="px-4 py-3 font-medium">Source URL</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Failure Reason</th>
                        <th className="px-4 py-3 font-medium">Timestamp</th>
                        <th className="px-4 py-3 font-medium">Retry Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {failedJobs.items.map((job) => (
                        <tr
                          key={job.id}
                          className="border-b border-white/[0.05] hover:bg-white/[0.02]"
                        >
                          <td className="px-4 py-3 text-foreground">
                            {job.sourceName}
                          </td>
                          <td className="max-w-[200px] truncate px-4 py-3 text-foreground-muted">
                            {job.sourceUrl || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-xs text-foreground-muted">
                              {job.type}
                            </span>
                          </td>
                          <td className="max-w-[250px] truncate px-4 py-3 text-red-400">
                            {getFailureReason(job.errors)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-foreground-muted">
                            {formatTimestamp(job.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-center text-foreground-muted">
                            {job.itemsProcessed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {failedJobs.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-white/[0.08] px-4 py-3">
                    <span className="text-sm text-foreground-muted">
                      Page {failedJobs.page} of {failedJobs.totalPages} ({failedJobs.total} total)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={failedJobsPage <= 1}
                        onClick={() => setFailedJobsPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={failedJobsPage >= failedJobs.totalPages}
                        onClick={() => setFailedJobsPage((p) => p + 1)}
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  small,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs text-foreground-muted">{label}</p>
          <p
            className={`font-semibold text-foreground ${small ? 'text-xs' : 'text-lg'}`}
            title={value}
          >
            {value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function TriggerButton({
  label,
  jobType,
  isLoading,
  onTrigger,
}: {
  label: string;
  jobType: TriggerJobType;
  isLoading: boolean;
  onTrigger: (type: TriggerJobType) => void;
}) {
  return (
    <Button
      variant="secondary"
      size="default"
      disabled={isLoading}
      onClick={() => onTrigger(jobType)}
    >
      <Play className="mr-2 h-4 w-4" />
      {label}
    </Button>
  );
}

function SectionCard({
  title,
  description,
  href,
}: {
  title: string;
  description: string;
  href?: string;
}) {
  const cardContent = (
    <Card className="glass-card-hover cursor-pointer h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-foreground-muted">{description}</p>
      </CardContent>
    </Card>
  );

  if (href) {
    return <Link href={href}>{cardContent}</Link>;
  }

  return cardContent;
}

// ─── Job Progress Card ─────────────────────────────────────────

const JOB_LABELS: Record<string, string> = {
  'crawl-discovery': '🕷️ Trigger Crawl',
  'crawl-reviews': '📝 Crawl Reviews',
  'ai-similarity': '🧬 Recalculate Similarity',
  'image-reprocess': '🖼️ Reprocess Images',
  'manual:crawl-discovery': '🕷️ Trigger Crawl',
  'manual:ai-similarity': '🧬 Recalculate Similarity',
  'manual:image-reprocess': '🖼️ Reprocess Images',
};

function JobProgressCard({ job }: { job: ActiveJob }) {
  const label = JOB_LABELS[job.sourceUrl || ''] || JOB_LABELS[job.type] || job.type;
  const progress = job.itemsFound > 0 ? Math.round((job.itemsProcessed / job.itemsFound) * 100) : 0;
  const isRunning = job.status === 'RUNNING' || job.status === 'PENDING';
  const isComplete = job.status === 'COMPLETED';
  const isFailed = job.status === 'FAILED';

  const statusColor = isComplete
    ? 'text-emerald-400 border-emerald-500/20 bg-emerald-500/5'
    : isFailed
    ? 'text-rose-400 border-rose-500/20 bg-rose-500/5'
    : 'text-purple-400 border-purple-500/20 bg-purple-500/5';

  const barColor = isComplete ? 'bg-emerald-500' : isFailed ? 'bg-rose-500' : 'bg-purple-500';

  return (
    <div className={`rounded-xl border p-4 ${statusColor}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {isRunning && (
            <RefreshCw className="h-4 w-4 animate-spin" />
          )}
          <span className="text-sm font-semibold">{label}</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="opacity-70">
            {job.itemsProcessed} / {job.itemsFound > 0 ? job.itemsFound : '?'} items
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusColor}`}>
            {job.status}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor} ${isRunning && job.itemsFound === 0 ? 'animate-pulse w-full opacity-40' : ''}`}
          style={{ width: job.itemsFound > 0 ? `${progress}%` : isRunning ? '100%' : '0%' }}
        />
      </div>

      <div className="flex items-center justify-between mt-2 text-[10px] opacity-60">
        <span>
          {job.startedAt ? `Started ${new Date(job.startedAt).toLocaleTimeString()}` : 'Queued...'}
        </span>
        {isComplete && job.completedAt && (
          <span>
            Completed {new Date(job.completedAt).toLocaleTimeString()} ·{' '}
            {job.itemsProcessed} items processed
          </span>
        )}
        {isFailed && (
          <span className="text-rose-400">
            Failed — check logs below
          </span>
        )}
        {isRunning && job.itemsFound > 0 && (
          <span>{progress}% complete</span>
        )}
      </div>
    </div>
  );
}
