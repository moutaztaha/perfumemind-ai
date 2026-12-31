'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import Link from 'next/link';

export default function ImageManagementPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin-perfumes-images'], queryFn: () => apiClient.get<any>('/perfumes', { limit: 50 }) });
  const perfumes = data?.items || [];
  const withImages = perfumes.filter((p: any) => p.images?.length > 0);
  const withoutImages = perfumes.filter((p: any) => !p.images?.length);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Image Management</h1>
          <p className="text-sm text-foreground-muted mt-1">{withImages.length} with images · {withoutImages.length} missing images</p>
        </div>
        <div className="flex gap-3">
          <Link href="/admin/perfumes" className="text-xs px-3 py-1.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">Upload Images</Link>
          <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
        </div>
      </div>
      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <>
          <h2 className="text-sm font-semibold text-foreground-muted uppercase tracking-wider">Missing Images ({withoutImages.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {withoutImages.map((p: any) => (
              <Card key={p.id}><CardContent className="p-3 text-center">
                <div className="w-full h-20 rounded bg-white/[0.03] flex items-center justify-center mb-2"><span className="text-2xl text-white/10">{p.name?.charAt(0)}</span></div>
                <p className="text-xs font-medium truncate">{p.name}</p>
                <p className="text-[10px] text-foreground-muted">{p.brand?.name}</p>
              </CardContent></Card>
            ))}
          </div>
          <h2 className="text-sm font-semibold text-foreground-muted uppercase tracking-wider pt-4">Has Images ({withImages.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {withImages.map((p: any) => (
              <Card key={p.id}><CardContent className="p-3 text-center">
                <div className="relative w-full h-20 rounded bg-white/[0.03] flex items-center justify-center mb-2"><Image src={p.images[0].thumbnailPath} alt={p.name} fill className="object-contain" sizes="200px" /></div>
                <p className="text-xs font-medium truncate">{p.name}</p>
                <p className="text-[10px] text-foreground-muted">{p.brand?.name}</p>
              </CardContent></Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
