'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function SimilarityReviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin-perfumes-sim'], queryFn: () => apiClient.get<any>('/perfumes', { limit: 20 }) });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Similarity Review</h1>
          <p className="text-sm text-foreground-muted mt-1">Inspect similarity calculations and scores between perfumes</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>
      <p className="text-sm text-foreground-muted">Click on any perfume to see its similarity links on the detail page.</p>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.items || []).map((p: any) => (
            <Link key={p.id} href={`/perfume/${p.id}`}>
              <Card className="glass-card-hover h-full">
                <CardContent className="p-4">
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-foreground-muted">{p.brand?.name}</p>
                  <div className="mt-2 flex gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-400">{p.similarFrom?.length || 0} similar</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">{p.cloneOf?.length || 0} clones</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
