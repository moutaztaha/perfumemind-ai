'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ImagePlus, Trash2, ExternalLink, Search, Sparkles, CheckSquare, Square, CheckCircle2, XCircle, Copy } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

interface PerfumeImage {
  id: string;
  thumbnailPath: string;
  isPrimary: boolean;
  imageVerified: boolean;
}

interface PerfumeItem {
  id: string;
  name: string;
  brand: { name: string };
  images: PerfumeImage[];
}

interface PaginatedPerfumes {
  items: PerfumeItem[];
  total: number;
  page: number;
  totalPages: number;
}

export default function AdminPerfumesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [imageUrlInput, setImageUrlInput] = useState<Record<string, string>>({});
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data, isLoading } = useQuery<PaginatedPerfumes>({
    queryKey: ['admin-perfumes', page],
    queryFn: () => apiClient.get<PaginatedPerfumes>('/perfumes', { limit: 20, page }),
  });

  const addImageMutation = useMutation({
    mutationFn: ({ perfumeId, imageUrl }: { perfumeId: string; imageUrl: string }) =>
      apiClient.post(`/perfumes/${perfumeId}/image`, { imageUrl, isPrimary: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      setNotification({ type: 'success', message: 'Image added successfully' });
      setTimeout(() => setNotification(null), 3000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'Failed to add image' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  const removeImageMutation = useMutation({
    mutationFn: ({ perfumeId, imageId }: { perfumeId: string; imageId: string }) =>
      apiClient.delete(`/perfumes/${perfumeId}/image/${imageId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      setNotification({ type: 'success', message: 'Image removed' });
      setTimeout(() => setNotification(null), 3000);
    },
  });

  const autoFindMutation = useMutation({
    mutationFn: ({ perfumeId }: { perfumeId: string }) =>
      apiClient.post<{ success: boolean; imageUrl: string | null; message?: string }>(
        '/images/discover-and-attach',
        { perfumeId },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      if (res.success) {
        setNotification({ type: 'success', message: 'Image auto-discovered and attached' });
      } else {
        setNotification({ type: 'error', message: res.message || 'No image found from any source' });
      }
      setTimeout(() => setNotification(null), 4000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'Auto-discovery failed' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  const enrichMutation = useMutation({
    mutationFn: ({ perfumeId }: { perfumeId: string }) =>
      apiClient.post<{
        success: boolean;
        message: string;
        updatedFields?: string[];
        notesUpdated?: boolean;
      }>(`/admin/perfumes/${perfumeId}/reprocess`, {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      if (res.success) {
        setNotification({
          type: 'success',
          message: `${res.message}${res.notesUpdated ? ' (notes refreshed)' : ''}`,
        });
      } else {
        setNotification({ type: 'error', message: res.message });
      }
      setTimeout(() => setNotification(null), 5000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'AI enrich failed' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  const discoverAlternativesMutation = useMutation({
    mutationFn: ({ perfumeId }: { perfumeId: string }) =>
      apiClient.post<{
        success: boolean;
        message: string;
        originalName: string;
        alternatives: { id: string; name: string; brand: string; similarityScore: number; isNew: boolean }[];
      }>(`/admin/perfumes/${perfumeId}/discover-alternatives`, {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      if (res.success) {
        const listText = res.alternatives.map(a => `${a.name} (${a.brand}) - ${a.similarityScore}%`).join(', ');
        setNotification({
          type: 'success',
          message: `Linked ${res.alternatives.length} alternatives for ${res.originalName}: ${listText || 'None found'}`,
        });
      } else {
        setNotification({ type: 'error', message: res.message });
      }
      setTimeout(() => setNotification(null), 10000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'Find alternatives failed' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  const bulkMutation = useMutation({
    mutationFn: ({ action, perfumeIds }: { action: 'enrich' | 'discover-image' | 'delete'; perfumeIds: string[] }) =>
      apiClient.post<{
        success: boolean;
        action: string;
        total: number;
        succeeded: number;
        failed: number;
      }>('/admin/perfumes/bulk', { action, perfumeIds }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
      setSelectedIds(new Set());
      setNotification({
        type: res.failed === 0 ? 'success' : 'error',
        message: `Bulk ${res.action}: ${res.succeeded}/${res.total} succeeded${res.failed > 0 ? ` (${res.failed} failed)` : ''}`,
      });
      setTimeout(() => setNotification(null), 6000);
    },
    onError: (err: any) => {
      setNotification({ type: 'error', message: err.message || 'Bulk action failed' });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  const verifyImageMutation = useMutation({
    mutationFn: ({ perfumeId, imageId, verified }: { perfumeId: string; imageId: string; verified: boolean }) =>
      apiClient.put(`/admin/perfumes/${perfumeId}/image/${imageId}/verify`, { verified }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes'] });
    },
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!data) return;
    const allOnPage = data.items.map((p) => p.id);
    const allSelected = allOnPage.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        allOnPage.forEach((id) => next.delete(id));
      } else {
        allOnPage.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const runBulk = (action: 'enrich' | 'discover-image' | 'delete') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (action === 'delete' && !confirm(`Delete ${ids.length} perfumes? This cannot be undone.`)) return;
    bulkMutation.mutate({ action, perfumeIds: ids });
  };

  const handleAddImage = (perfumeId: string) => {
    const url = imageUrlInput[perfumeId]?.trim();
    if (!url) return;
    addImageMutation.mutate({ perfumeId, imageUrl: url });
    setImageUrlInput((prev) => ({ ...prev, [perfumeId]: '' }));
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Perfume Image Manager</h1>
          <p className="text-sm text-foreground-muted mt-1">
            Add, replace, or remove images for each perfume. Paste a direct image URL (.jpg, .png, .webp).
          </p>
        </div>
        <Link href="/admin">
          <Button variant="ghost" size="sm">← Back to Admin</Button>
        </Link>
      </div>

      {notification && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${
          notification.type === 'success'
            ? 'border-green-500/30 bg-green-500/10 text-green-400'
            : 'border-red-500/30 bg-red-500/10 text-red-400'
        }`}>
          {notification.message}
        </div>
      )}

      {/* Bulk action toolbar */}
      {data && data.items.length > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-2">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="flex items-center gap-2 text-xs font-semibold text-foreground-subtle hover:text-foreground"
          >
            {data.items.every((p) => selectedIds.has(p.id)) ? (
              <CheckSquare size={14} className="text-purple-400" />
            ) : (
              <Square size={14} />
            )}
            <span>
              {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select all on page'}
            </span>
          </button>

          {selectedIds.size > 0 && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => runBulk('discover-image')}
                disabled={bulkMutation.isPending}
              >
                <Search size={14} className="mr-1" /> Find Images
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => runBulk('enrich')}
                disabled={bulkMutation.isPending}
              >
                <Sparkles size={14} className="mr-1" /> AI Enrich
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => runBulk('delete')}
                disabled={bulkMutation.isPending}
                className="text-rose-400 hover:text-rose-300"
              >
                <Trash2 size={14} className="mr-1" /> Delete
              </Button>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-12 text-foreground-muted">Loading perfumes...</div>
      ) : (
        <div className="space-y-4">
          {data?.items.map((perfume) => (
            <Card key={perfume.id} className="overflow-hidden">
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  {/* Selection checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(perfume.id)}
                    className="mt-1 text-foreground-subtle hover:text-foreground transition-colors"
                    aria-label={selectedIds.has(perfume.id) ? 'Deselect' : 'Select'}
                  >
                    {selectedIds.has(perfume.id) ? (
                      <CheckSquare size={16} className="text-purple-400" />
                    ) : (
                      <Square size={16} />
                    )}
                  </button>

                  {/* Current image */}
                  <div className="relative w-20 h-24 flex-shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.02] overflow-hidden">
                    {perfume.images[0] ? (
                      <Image
                        src={perfume.images[0].thumbnailPath}
                        alt={perfume.name}
                        fill
                        className="object-contain p-1"
                        sizes="80px"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-foreground-subtle">
                        <ImagePlus size={20} />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/perfumes/${perfume.id}`}
                        className="text-sm font-semibold text-foreground truncate hover:text-purple-300"
                      >
                        {perfume.name}
                      </Link>
                      <span className="text-xs text-foreground-muted">— {perfume.brand.name}</span>
                      <Link href={`/perfume/${perfume.id}`} className="ml-auto text-foreground-subtle hover:text-purple-400">
                        <ExternalLink size={14} />
                      </Link>
                    </div>

                    {/* Image URL input */}
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={imageUrlInput[perfume.id] || ''}
                        onChange={(e) => setImageUrlInput((prev) => ({ ...prev, [perfume.id]: e.target.value }))}
                        placeholder="Paste image URL (https://...jpg)"
                        className="flex-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-xs text-foreground outline-none focus:border-purple-500/50"
                        onKeyDown={(e) => e.key === 'Enter' && handleAddImage(perfume.id)}
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleAddImage(perfume.id)}
                        disabled={!imageUrlInput[perfume.id]?.trim() || addImageMutation.isPending}
                      >
                        <ImagePlus size={14} className="mr-1" />
                        Add
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => autoFindMutation.mutate({ perfumeId: perfume.id })}
                        disabled={autoFindMutation.isPending}
                        title="Auto-find an image from public sources"
                      >
                        <Search size={14} className="mr-1" />
                        {autoFindMutation.isPending && autoFindMutation.variables?.perfumeId === perfume.id
                          ? 'Searching...'
                          : 'Auto-find'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => enrichMutation.mutate({ perfumeId: perfume.id })}
                        disabled={enrichMutation.isPending}
                        title="Regenerate description, notes, and scores via AI"
                      >
                        <Sparkles size={14} className="mr-1" />
                        {enrichMutation.isPending && enrichMutation.variables?.perfumeId === perfume.id
                          ? 'Enriching...'
                          : 'AI Enrich'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => discoverAlternativesMutation.mutate({ perfumeId: perfume.id })}
                        disabled={discoverAlternativesMutation.isPending}
                        title="Find alternative/clone fragrances via AI and link them"
                      >
                        <Copy size={14} className="mr-1" />
                        {discoverAlternativesMutation.isPending && discoverAlternativesMutation.variables?.perfumeId === perfume.id
                          ? 'Searching...'
                          : 'Find Alternatives'}
                      </Button>
                    </div>

                    {/* Existing images with verification toggle */}
                    {perfume.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-3">
                        {perfume.images.map((img) => (
                          <div key={img.id} className="relative group flex flex-col items-center gap-1">
                            <div className={`relative h-36 w-36 rounded-lg overflow-hidden border-2 ${
                              img.imageVerified
                                ? 'border-emerald-500/60'
                                : 'border-amber-500/60'
                            }`}>
                              <Image
                                src={img.thumbnailPath}
                                alt=""
                                fill
                                className="object-contain bg-white/[0.02] p-0.5"
                                sizes="144px"
                              />
                              <button
                                onClick={() => removeImageMutation.mutate({ perfumeId: perfume.id, imageId: img.id })}
                                className="absolute -top-1 -right-1 hidden group-hover:flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white z-10"
                                title="Remove image"
                              >
                                <Trash2 size={8} />
                              </button>
                            </div>
                            {/* Verify toggle */}
                            <button
                              onClick={() => verifyImageMutation.mutate({
                                perfumeId: perfume.id,
                                imageId: img.id,
                                verified: !img.imageVerified,
                              })}
                              className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold transition-all ${
                                img.imageVerified
                                  ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                                  : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                              }`}
                              title={img.imageVerified ? 'Image verified ✅ — click to unverify' : 'Image not verified ❌ — click to verify'}
                            >
                              {img.imageVerified ? (
                                <><CheckCircle2 size={10} /> ✅</>
                              ) : (
                                <><XCircle size={10} /> ❌</>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <span className="text-sm text-foreground-muted">
                Page {data.page} of {data.totalPages} ({data.total} perfumes)
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="ghost" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
