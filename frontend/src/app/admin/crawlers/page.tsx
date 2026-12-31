'use client';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function CrawlerMonitoringPage() {
  // Fetch crawl logs
  const { data, isLoading } = useQuery({
    queryKey: ['admin-crawl-logs'],
    queryFn: () => apiClient.get<any>('/admin/crawl-logs', { limit: 50 }),
  });

  // Fetch crawler settings
  const { data: settings, refetch: refetchSettings } = useQuery({
    queryKey: ['admin-crawler-settings'],
    queryFn: () => apiClient.get<any>('/admin/crawler/settings'),
  });

  const [autoCrawl, setAutoCrawl] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Sync state with fetched settings only when settings are loaded or updated from database
  useEffect(() => {
    if (settings) {
      setAutoCrawl(settings.autoCrawl);
      setIntervalMinutes(settings.intervalMinutes);
    }
  }, [settings?.id, settings?.updatedAt]);

  // Mutation to update settings
  const updateSettingsMutation = useMutation({
    mutationFn: (payload: { autoCrawl: boolean; intervalMinutes: number }) =>
      apiClient.post<any>('/admin/crawler/settings', payload),
    onSuccess: () => {
      setNotification({ type: 'success', message: 'Crawler settings updated successfully' });
      refetchSettings();
      setTimeout(() => setNotification(null), 3000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'Failed to update settings' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Crawler Monitoring</h1>
          <p className="text-sm text-foreground-muted mt-1">View active crawlers, schedules, and source status</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          role="alert"
          className={`rounded-lg border px-4 py-3 text-sm transition-all duration-300 ${
            notification.type === 'success'
              ? 'border-green-500/30 bg-green-500/10 text-green-400'
              : 'border-red-500/30 bg-red-500/10 text-red-400'
          }`}
        >
          {notification.message}
        </div>
      )}

      {/* Settings Card */}
      <Card className="border border-purple-500/20 bg-background-card/50 backdrop-blur-md">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                ⚙️ Automatic Crawl Schedule
              </h2>
              <p className="text-sm text-foreground-muted">
                Configure the crawler to run automatically in the background at regular intervals.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCrawl}
                  onChange={(e) => setAutoCrawl(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-purple-955/40 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-purple-300 after:border-purple-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                <span className="ms-3 text-sm font-medium text-foreground">
                  {autoCrawl ? 'Auto-run Enabled' : 'Auto-run Disabled'}
                </span>
              </label>
            </div>
          </div>

          {autoCrawl && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-purple-500/5 p-4 rounded-lg border border-purple-500/10 transition-all">
              <div className="space-y-1 flex-1">
                <label htmlFor="intervalMinutes" className="block text-sm font-medium text-foreground">
                  Run Frequency (Minutes)
                </label>
                <p className="text-xs text-foreground-muted">
                  How often to automatically trigger the crawlers. (e.g., 10, 20, 60 minutes)
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  id="intervalMinutes"
                  type="number"
                  min="5"
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(Math.max(5, parseInt(e.target.value) || 5))}
                  className="w-24 px-3 py-2 text-sm bg-background/50 border border-purple-500/20 rounded-md text-foreground focus:outline-none focus:border-purple-500"
                />
                <span className="text-sm text-foreground-muted">minutes</span>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              onClick={() => updateSettingsMutation.mutate({ autoCrawl, intervalMinutes })}
              disabled={updateSettingsMutation.isPending}
              className="px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800 rounded-md transition-colors shadow-lg shadow-purple-500/20"
            >
              {updateSettingsMutation.isPending ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Crawl Logs list */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Crawl Job History</h2>
        {isLoading ? (
          <p className="text-foreground-muted">Loading...</p>
        ) : (
          <div className="space-y-3">
            {(data?.items || []).length === 0 && (
              <p className="text-foreground-muted text-sm py-8 text-center">
                No crawl jobs found. Click "Trigger Crawl" on the admin dashboard to start.
              </p>
            )}
            {(data?.items || []).map((job: any) => (
              <Card key={job.id} className="border border-purple-500/5 bg-background-card/40">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      {job.source?.name || 'Unknown'} — {job.type}
                    </p>
                    <p className="text-xs text-foreground-muted">
                      {new Date(job.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs">{job.itemsProcessed}/{job.itemsFound} items</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        job.status === 'COMPLETED'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : job.status === 'FAILED'
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-purple-500/10 text-purple-400'
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
