'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import Link from 'next/link';
import { CheckCircle2, XCircle, Trash2, Copy, Plus, Minus, Loader2, Sparkles, ChevronRight } from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────

interface Alternative {
  id: string;
  name: string;
  brand: string;
  similarityScore: number;
  explanation: string | null;
  imageUrl: string | null;
  concentration: string;
  gender: string;
}

interface AlternativesResponse {
  originalName: string;
  originalBrand: string;
  alternatives: Alternative[];
}

interface DiscoverResponse {
  success: boolean;
  message: string;
  originalName: string;
  alternatives: { id: string; name: string; brand: string; similarityScore: number; isNew: boolean }[];
}

// ─── Alternatives Panel Component ──────────────────────────────

function AlternativesPanel({ perfumeId, perfumeName }: { perfumeId: string; perfumeName: string }) {
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery<AlternativesResponse>({
    queryKey: ['perfume-alternatives', perfumeId],
    queryFn: () => apiClient.get<AlternativesResponse>(`/admin/perfumes/${perfumeId}/alternatives`),
  });

  const discoverMutation = useMutation<DiscoverResponse, Error, void>({
    mutationFn: () => apiClient.post<DiscoverResponse>(`/admin/perfumes/${perfumeId}/discover-alternatives`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['perfume-alternatives', perfumeId] });
    },
  });

  const alternatives = data?.alternatives || [];
  const hasAlternatives = alternatives.length > 0;

  return (
    <div className="border-t border-white/[0.06] bg-white/[0.015] px-4 py-4 space-y-3 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-purple-400" />
          <span className="text-xs font-semibold text-foreground-muted">
            Alternatives for <span className="text-purple-400">{perfumeName}</span>
          </span>
          {hasAlternatives && (
            <span className="text-[10px] bg-purple-500/15 text-purple-400 px-2 py-0.5 rounded-full font-medium">
              {alternatives.length} found
            </span>
          )}
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => discoverMutation.mutate()}
          disabled={discoverMutation.isPending}
          className="text-[11px] gap-1.5 h-7 px-3 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/20 rounded-full"
        >
          {discoverMutation.isPending ? (
            <>
              <Loader2 size={11} className="animate-spin" />
              Discovering...
            </>
          ) : (
            <>
              <Copy size={11} />
              {hasAlternatives ? 'Re-discover' : 'Discover via AI'}
            </>
          )}
        </Button>
      </div>

      {/* Loading state */}
      {(isLoading || discoverMutation.isPending) && !hasAlternatives && (
        <div className="flex items-center justify-center py-6 gap-2">
          <Loader2 size={16} className="animate-spin text-purple-400" />
          <span className="text-xs text-foreground-muted">
            {discoverMutation.isPending ? 'AI is searching for alternatives...' : 'Loading alternatives...'}
          </span>
        </div>
      )}

      {/* Error state */}
      {(isError || discoverMutation.isError) && (
        <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
          {discoverMutation.error?.message || 'Failed to load alternatives'}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !discoverMutation.isPending && !hasAlternatives && !isError && (
        <div className="text-center py-5">
          <p className="text-xs text-foreground-subtle">No alternatives linked yet.</p>
          <p className="text-[10px] text-foreground-subtle mt-1">Click "Discover via AI" to find clones and alternatives.</p>
        </div>
      )}

      {/* Alternatives list */}
      {hasAlternatives && (
        <div className="space-y-1.5">
          {alternatives.map((alt, idx) => {
            const scoreColor =
              alt.similarityScore >= 90
                ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25'
                : alt.similarityScore >= 80
                ? 'text-purple-400 bg-purple-500/15 border-purple-500/25'
                : alt.similarityScore >= 70
                ? 'text-amber-400 bg-amber-500/15 border-amber-500/25'
                : 'text-zinc-400 bg-zinc-500/15 border-zinc-500/25';

            const barColor =
              alt.similarityScore >= 90
                ? 'bg-emerald-500'
                : alt.similarityScore >= 80
                ? 'bg-purple-500'
                : alt.similarityScore >= 70
                ? 'bg-amber-500'
                : 'bg-zinc-500';

            return (
              <div
                key={alt.id}
                className="flex items-center gap-3 bg-white/[0.025] hover:bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2.5 transition-all group"
                style={{ animationDelay: `${idx * 60}ms` }}
              >
                {/* Thumbnail */}
                <Link
                  href={`/admin/perfumes/${alt.id}`}
                  className="relative w-11 h-11 rounded-lg overflow-hidden bg-white/[0.04] shrink-0 border border-white/[0.06] hover:border-purple-500/40 transition-colors"
                >
                  {alt.imageUrl ? (
                    <Image
                      src={alt.imageUrl}
                      alt={alt.name}
                      fill
                      className="object-contain p-0.5"
                      sizes="44px"
                    />
                  ) : (
                    <span className="flex items-center justify-center w-full h-full text-xs text-white/20 font-bold">
                      {alt.name.charAt(0)}
                    </span>
                  )}
                </Link>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/admin/perfumes/${alt.id}`}
                    className="text-xs font-medium text-foreground hover:text-purple-400 truncate block transition-colors"
                  >
                    {alt.name}
                  </Link>
                  <p className="text-[10px] text-foreground-subtle mt-0.5 truncate">
                    {alt.brand} · {alt.concentration}
                    {alt.explanation && (
                      <span className="ml-1 text-foreground-muted"> — {alt.explanation.slice(0, 80)}{alt.explanation.length > 80 ? '...' : ''}</span>
                    )}
                  </p>
                </div>

                {/* Match score */}
                <div className="shrink-0 flex items-center gap-2">
                  <div className="w-16 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${alt.similarityScore}%` }}
                    />
                  </div>
                  <span className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded border ${scoreColor}`}>
                    {alt.similarityScore}%
                  </span>
                </div>

                {/* Link arrow */}
                <Link href={`/perfume/${alt.id}`} target="_blank" className="text-foreground-subtle hover:text-purple-400 transition-colors shrink-0" title="View public page">
                  <ChevronRight size={14} />
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Success toast for discover */}
      {discoverMutation.isSuccess && (
        <div className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-lg animate-fade-in">
          ✓ Found {discoverMutation.data?.alternatives?.length || 0} alternatives for {discoverMutation.data?.originalName}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────

export default function PerfumeManagementPage() {
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();

  const showMessage = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const toggleExpanded = (perfumeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(perfumeId)) {
        next.delete(perfumeId);
      } else {
        next.add(perfumeId);
      }
      return next;
    });
  };

  const { data, isLoading } = useQuery({
    queryKey: ['admin-perfumes-mgmt', page],
    queryFn: () => apiClient.get<any>('/perfumes', { limit: 20, page }),
  });

  const verifyImageMutation = useMutation({
    mutationFn: ({ perfumeId, imageId, verified }: { perfumeId: string; imageId: string; verified: boolean }) =>
      apiClient.put(`/admin/perfumes/${perfumeId}/image/${imageId}/verify`, { verified }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes-mgmt'] });
      showMessage('success', 'Image verification updated');
    },
    onError: (err: any) => {
      showMessage('error', err.message || 'Verification failed');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (perfumeId: string) => apiClient.delete(`/perfumes/${perfumeId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfumes-mgmt'] });
      showMessage('success', 'Perfume deleted successfully');
    },
    onError: (err: any) => {
      showMessage('error', err.message || 'Delete failed');
    },
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Perfume Management</h1>
          <p className="text-sm text-foreground-muted mt-1">Browse, edit, and manage perfume records ({data?.total || 0} total)</p>
        </div>
        <Link href="/admin" className="text-xs text-purple-400 hover:text-purple-300">← Back</Link>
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

      {isLoading ? <p className="text-foreground-muted">Loading...</p> : (
        <div className="space-y-2">
          {(data?.items || []).map((p: any) => {
            const primaryImage = p.images?.[0];
            const isExpanded = expandedIds.has(p.id);
            return (
              <Card key={p.id} className="overflow-hidden">
                <CardContent className="p-3 flex items-center gap-4">
                  <Link
                    href={`/admin/perfumes/${p.id}`}
                    className={`relative w-36 h-40 rounded overflow-hidden bg-white/[0.03] flex items-center justify-center shrink-0 border-2 transition-all hover:border-purple-500/50 ${
                      primaryImage
                        ? primaryImage.imageVerified
                          ? 'border-emerald-500/60'
                          : 'border-amber-500/60'
                        : 'border-white/[0.06]'
                    }`}
                  >
                    {primaryImage ? (
                      <Image
                        src={primaryImage.thumbnailPath}
                        alt={p.name}
                        fill
                        className="object-contain p-1 bg-white/[0.02] transition-transform hover:scale-105"
                        sizes="144px"
                      />
                    ) : (
                      <span className="text-4xl text-white/20">{p.name?.charAt(0)}</span>
                    )}
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Link href={`/admin/perfumes/${p.id}`} className="text-sm font-medium hover:text-purple-400 truncate">
                        {p.name}
                      </Link>
                      <Link href={`/perfume/${p.id}`} target="_blank" className="text-foreground-subtle hover:text-purple-400" title="View public page">
                        <span className="inline-block hover:scale-110 transition-transform">↗</span>
                      </Link>
                    </div>
                    <p className="text-xs text-foreground-muted mt-1">{p.brand?.name} · {p.concentration} · {p.gender}</p>
                  </div>
                  
                  {/* Expand/Collapse Alternatives Toggle */}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleExpanded(p.id)}
                    className={`shrink-0 text-xs gap-1.5 h-8 px-3 rounded-lg border transition-all ${
                      isExpanded
                        ? 'border-purple-500/30 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20'
                        : 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] text-foreground-muted'
                    }`}
                    title={isExpanded ? 'Hide Alternatives' : 'Show Alternatives'}
                  >
                    {isExpanded ? <Minus size={12} /> : <Plus size={12} />}
                    Alternatives
                  </Button>

                  {/* Image Correctness Yes/No Toggle */}
                  {primaryImage && (
                    <button
                      onClick={() => verifyImageMutation.mutate({
                        perfumeId: p.id,
                        imageId: primaryImage.id,
                        verified: !primaryImage.imageVerified,
                      })}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-all shrink-0 ${
                        primaryImage.imageVerified
                          ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/30'
                      }`}
                      title={primaryImage.imageVerified ? 'Click to mark incorrect (No)' : 'Click to mark correct (Yes)'}
                    >
                      {primaryImage.imageVerified ? (
                        <>
                          <CheckCircle2 size={12} className="text-emerald-400" />
                          <span>Correct? Yes</span>
                        </>
                      ) : (
                        <>
                          <XCircle size={12} className="text-amber-400" />
                          <span>Correct? No</span>
                        </>
                      )}
                    </button>
                  )}

                  <span className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${p.enrichmentStatus === 'COMPLETE' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>{p.enrichmentStatus}</span>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8 w-8 p-0 shrink-0"
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (confirm(`Are you sure you want to delete "${p.name}"?`)) {
                        deleteMutation.mutate(p.id);
                      }
                    }}
                    title="Delete Perfume"
                  >
                    <Trash2 size={14} />
                  </Button>
                </CardContent>

                {/* Expandable Alternatives Panel */}
                {isExpanded && (
                  <AlternativesPanel perfumeId={p.id} perfumeName={p.name} />
                )}
              </Card>
            );
          })}

          {data?.totalPages > 1 && (
            <div className="flex justify-between pt-4">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span className="text-xs text-foreground-muted">Page {page} of {data.totalPages}</span>
              <Button size="sm" variant="ghost" disabled={page >= data.totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
