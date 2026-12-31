'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function DatabaseStatsPage() {
  const { data: stats, isLoading } = useQuery({ queryKey: ['admin-stats-full'], queryFn: () => apiClient.get<any>('/admin/stats') });
  const { data: brands } = useQuery({ queryKey: ['brands-count'], queryFn: () => apiClient.get<any>('/brands') });
  const { data: categories } = useQuery({ queryKey: ['categories-count'], queryFn: () => apiClient.get<any>('/categories') });

  // Categories endpoint returns a grouped object, not an array — count across groups
  const categoryCount = categories
    ? (categories.scentFamilies?.length ?? 0) +
      (categories.styles?.length ?? 0) +
      (categories.moods?.length ?? 0)
    : 0;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Database Statistics</h1>
          <p className="text-sm text-foreground-muted mt-1">View counts, growth, and data health</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatBox label="Total Perfumes" value={stats?.totalPerfumes || 0} />
          <StatBox label="Total Images" value={stats?.totalImages || 0} />
          <StatBox label="Total Brands" value={(brands || []).length} />
          <StatBox label="Total Categories" value={categoryCount} />
          <StatBox label="Pending Jobs" value={stats?.pendingJobs || 0} />
          <StatBox label="Failed Jobs" value={stats?.failedJobs || 0} />
          <StatBox label="Last Crawl" value={stats?.lastCrawlTimestamp ? new Date(stats.lastCrawlTimestamp).toLocaleDateString() : 'Never'} />
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <Card><CardContent className="p-4 text-center">
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-xs text-foreground-muted mt-1">{label}</p>
    </CardContent></Card>
  );
}
