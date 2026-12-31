'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';

export default function SourceManagementPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin-brands'], queryFn: () => apiClient.get<any>('/brands') });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Source Management</h1>
          <p className="text-sm text-foreground-muted mt-1">Configure and manage crawl sources and data providers</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
      </div>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground-muted uppercase tracking-wider">Brands as Sources ({(data || []).length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data || []).map((brand: any) => (
              <Card key={brand.id}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">{brand.name}</p>
                      <p className="text-xs text-foreground-muted">{brand.country || 'Unknown'} · {brand._count?.perfumes || 0} perfumes</p>
                    </div>
                    {brand.isArabic && <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">Arabic</span>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
