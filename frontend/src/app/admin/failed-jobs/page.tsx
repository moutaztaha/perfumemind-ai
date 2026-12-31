'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function FailedJobsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin-failed-jobs-page'], queryFn: () => apiClient.get<any>('/admin/failed-jobs', { limit: 50 }) });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Failed Job Logs</h1>
          <p className="text-sm text-foreground-muted mt-1">Investigate and retry failed operations ({data?.total || 0} total)</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="space-y-2">
          {(data?.items || []).length === 0 && <p className="text-foreground-muted text-sm py-8 text-center">No failed jobs. Everything is running smoothly!</p>}
          {(data?.items || []).map((job: any) => (
            <Card key={job.id} className="border-rose-500/10">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-rose-400">{job.sourceName} — {job.type}</p>
                    <p className="text-xs text-foreground-muted mt-1">{job.sourceUrl || 'No URL'}</p>
                    <p className="text-xs text-rose-300/70 mt-2">{typeof job.errors === 'object' ? JSON.stringify(job.errors) : job.errors || 'Unknown error'}</p>
                  </div>
                  <span className="text-[10px] text-foreground-muted shrink-0">{new Date(job.createdAt).toLocaleString()}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
