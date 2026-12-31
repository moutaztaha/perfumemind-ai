'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function AiLogsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin-jobs'], queryFn: () => apiClient.get<any>('/admin/jobs', { limit: 50 }) });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI Processing Logs</h1>
          <p className="text-sm text-foreground-muted mt-1">Review AI extraction and analysis activity</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="space-y-2">
          {(data?.items || []).length === 0 && <p className="text-foreground-muted text-sm py-8 text-center">No AI processing logs yet.</p>}
          {(data?.items || []).map((job: any) => (
            <Card key={job.id}>
              <CardContent className="p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{job.type} — {job.source?.name}</p>
                  <p className="text-xs text-foreground-muted">Started: {job.startedAt ? new Date(job.startedAt).toLocaleString() : 'Pending'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-foreground-muted">{job.itemsProcessed} processed</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${job.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-400' : job.status === 'FAILED' ? 'bg-rose-500/10 text-rose-400' : job.status === 'RUNNING' ? 'bg-purple-500/10 text-purple-400' : 'bg-white/[0.05] text-foreground-muted'}`}>{job.status}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
