'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Save, Trash2, Combine, Search, RefreshCw, Edit2 } from 'lucide-react';

interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  isArabic: boolean;
  _count: { perfumes: number };
}

export default function AdminBrandsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [mergeFrom, setMergeFrom] = useState<string | null>(null);
  const [mergeTo, setMergeTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data, isLoading } = useQuery<AdminBrand[]>({
    queryKey: ['admin-brands'],
    queryFn: () => apiClient.get<AdminBrand[]>('/admin/brands'),
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter((b) => b.name.toLowerCase().includes(q) || b.slug.includes(q));
  }, [data, search]);

  const showMessage = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiClient.put(`/admin/brands/${id}`, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-brands'] });
      setEditingId(null);
      setEditName('');
      showMessage('success', 'Brand renamed');
    },
    onError: (err: any) => showMessage('error', err.message || 'Rename failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/brands/${id}/delete`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-brands'] });
      showMessage('success', 'Brand deleted');
    },
    onError: (err: any) => showMessage('error', err.message || 'Delete failed'),
  });

  const mergeMutation = useMutation({
    mutationFn: ({ sourceId, targetId }: { sourceId: string; targetId: string }) =>
      apiClient.post<{
        success: boolean;
        sourceBrand: string;
        targetBrand: string;
        perfumesMoved: number;
        duplicatesRemoved: number;
      }>('/admin/brands/merge', { sourceId, targetId }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-brands'] });
      setMergeFrom(null);
      setMergeTo(null);
      showMessage(
        'success',
        `Merged "${res.sourceBrand}" into "${res.targetBrand}": ${res.perfumesMoved} moved, ${res.duplicatesRemoved} duplicates removed`,
      );
    },
    onError: (err: any) => showMessage('error', err.message || 'Merge failed'),
  });

  const startEdit = (brand: AdminBrand) => {
    setEditingId(brand.id);
    setEditName(brand.name);
  };

  const handleDelete = (brand: AdminBrand) => {
    if (brand._count.perfumes > 0) {
      showMessage('error', `Cannot delete: ${brand._count.perfumes} perfumes still reference this brand. Use merge instead.`);
      return;
    }
    if (!confirm(`Delete brand "${brand.name}"?`)) return;
    deleteMutation.mutate(brand.id);
  };

  const handleMerge = () => {
    if (!mergeFrom || !mergeTo) return;
    if (mergeFrom === mergeTo) {
      showMessage('error', 'Source and target must differ');
      return;
    }
    const fromBrand = data?.find((b) => b.id === mergeFrom);
    const toBrand = data?.find((b) => b.id === mergeTo);
    if (!fromBrand || !toBrand) return;
    if (!confirm(`Merge "${fromBrand.name}" into "${toBrand.name}"? All perfumes will move to "${toBrand.name}" and "${fromBrand.name}" will be deleted.`)) {
      return;
    }
    mergeMutation.mutate({ sourceId: mergeFrom, targetId: mergeTo });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-purple-400 hover:text-purple-300"
        >
          <ChevronLeft size={14} />
          Back to Dashboard
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-foreground">Brand Manager</h1>
        <p className="mt-1 text-sm text-foreground-subtle">
          Rename, merge, or delete brands. Merging moves all perfumes from the source brand to the target brand.
        </p>
      </div>

      {feedback && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${
          feedback.type === 'success'
            ? 'border-green-500/30 bg-green-500/10 text-green-400'
            : 'border-red-500/30 bg-red-500/10 text-red-400'
        }`}>
          {feedback.message}
        </div>
      )}

      {/* Merge tool */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Combine size={16} className="text-purple-400" />
            <h2 className="text-sm font-semibold">Merge two brands</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
            <BrandSelect brands={data ?? []} value={mergeFrom} onChange={setMergeFrom} placeholder="Source (will be deleted)" />
            <span className="self-center text-xs text-foreground-muted">→</span>
            <BrandSelect brands={data ?? []} value={mergeTo} onChange={setMergeTo} placeholder="Target (will keep)" />
            <Button
              size="sm"
              onClick={handleMerge}
              disabled={!mergeFrom || !mergeTo || mergeMutation.isPending}
            >
              {mergeMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin mr-1" /> : <Combine size={14} className="mr-1" />}
              Merge
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-subtle" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search brands..."
          className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] pl-9 pr-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="text-center py-12 text-foreground-muted">Loading brands...</div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-foreground-muted">
            {filtered.length} of {data?.length ?? 0} brands
          </p>
          {filtered.map((brand) => (
            <Card key={brand.id}>
              <CardContent className="p-3">
                <div className="flex items-center gap-3">
                  {editingId === brand.id ? (
                    <>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-sm text-foreground outline-none focus:border-purple-500/50"
                        autoFocus
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => renameMutation.mutate({ id: brand.id, name: editName })}
                        disabled={!editName.trim() || editName === brand.name || renameMutation.isPending}
                      >
                        <Save size={14} className="mr-1" /> Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Link
                        href={`/brand/${brand.slug}`}
                        className="flex-1 text-sm font-semibold text-foreground hover:text-purple-300"
                      >
                        {brand.name}
                      </Link>
                      <span className="text-xs text-foreground-muted">{brand.slug}</span>
                      <span className="text-xs text-foreground-muted bg-white/[0.04] px-2 py-0.5 rounded">
                        {brand._count.perfumes} perfumes
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => startEdit(brand)}>
                        <Edit2 size={14} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-400 hover:text-rose-300"
                        onClick={() => handleDelete(brand)}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function BrandSelect({
  brands,
  value,
  onChange,
  placeholder,
}: {
  brands: AdminBrand[];
  value: string | null;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
    >
      <option value="">{placeholder}</option>
      {brands.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name} ({b._count.perfumes})
        </option>
      ))}
    </select>
  );
}
