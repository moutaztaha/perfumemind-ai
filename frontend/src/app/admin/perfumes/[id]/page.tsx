'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import Image from 'next/image';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Save, ChevronLeft, Sparkles, RefreshCw, Trash2, Search, ImagePlus, CheckCircle2, XCircle,
} from 'lucide-react';

interface PerfumeNote {
  layer: 'TOP' | 'MIDDLE' | 'BASE';
  note: { id: string; name: string };
}

interface PerfumeImage {
  id: string;
  thumbnailPath: string;
  isPrimary: boolean;
  imageVerified: boolean;
  sourceUrl?: string;
  originalPath?: string;
}

interface PerfumeDetail {
  id: string;
  name: string;
  brand: { id: string; name: string };
  gender: string;
  concentration: string;
  description: string | null;
  personality: string | null;
  releaseYear: number | null;
  longevity: number | null;
  projection: number | null;
  sillage: number | null;
  priceMin: number | null;
  priceMax: number | null;
  notes: PerfumeNote[];
  images: PerfumeImage[];
  nextId?: string | null;
  prevId?: string | null;
}

const GENDERS = ['MASCULINE', 'FEMININE', 'UNISEX'] as const;
const CONCENTRATIONS = ['EDP', 'EDT', 'PARFUM', 'COLOGNE'] as const;
const LAYERS: Array<'TOP' | 'MIDDLE' | 'BASE'> = ['TOP', 'MIDDLE', 'BASE'];

export default function EditPerfumePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<PerfumeDetail>({
    queryKey: ['admin-perfume', id],
    queryFn: () => apiClient.get<PerfumeDetail>(`/perfumes/${id}`),
  });

  // Form state
  const [form, setForm] = useState<Partial<PerfumeDetail>>({});
  const [notesByLayer, setNotesByLayer] = useState<Record<string, string>>({
    TOP: '',
    MIDDLE: '',
    BASE: '',
  });
  const [imageUrl, setImageUrl] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showLightbox, setShowLightbox] = useState(false);
  const [excludedUrls, setExcludedUrls] = useState<string[]>([]);

  // Sync server state into form when data loads
  useEffect(() => {
    if (!data) return;
    setForm({
      name: data.name,
      gender: data.gender,
      concentration: data.concentration,
      description: data.description,
      personality: data.personality,
      releaseYear: data.releaseYear,
      longevity: data.longevity,
      projection: data.projection,
      sillage: data.sillage,
      priceMin: data.priceMin,
      priceMax: data.priceMax,
    });
    setNotesByLayer({
      TOP: data.notes.filter((n) => n.layer === 'TOP').map((n) => n.note.name).join(', '),
      MIDDLE: data.notes.filter((n) => n.layer === 'MIDDLE').map((n) => n.note.name).join(', '),
      BASE: data.notes.filter((n) => n.layer === 'BASE').map((n) => n.note.name).join(', '),
    });
  }, [data]);

  const showMessage = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Save metadata (name, scores, prices, etc.)
  const updateMutation = useMutation({
    mutationFn: (payload: any) => apiClient.put(`/perfumes/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'Perfume updated');
    },
    onError: (err: any) => showMessage('error', err.message || 'Save failed'),
  });

  // Delete perfume
  const deleteMutation = useMutation({
    mutationFn: () => apiClient.delete(`/perfumes/${id}`),
    onSuccess: () => {
      showMessage('success', 'Perfume deleted successfully');
      setTimeout(() => {
        router.push('/admin/perfume-management');
      }, 1500);
    },
    onError: (err: any) => showMessage('error', err.message || 'Delete failed'),
  });

  // AI re-enrich (regenerates everything)
  const enrichMutation = useMutation({
    mutationFn: () => apiClient.post(`/admin/perfumes/${id}/reprocess`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'AI enrichment complete');
    },
    onError: (err: any) => showMessage('error', err.message || 'Enrich failed'),
  });

  // Auto-find image
  const autoFindMutation = useMutation({
    mutationFn: (variables?: { excludeUrl?: string; excludeUrls?: string[] }) =>
      apiClient.post('/images/discover-and-attach', {
        perfumeId: id,
        excludeUrl: variables?.excludeUrl,
        excludeUrls: variables?.excludeUrls,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'Image discovered and attached');
    },
    onError: (err: any) => showMessage('error', err.message || 'No image found'),
  });

  // Add image by URL
  const addImageMutation = useMutation({
    mutationFn: () => apiClient.post(`/perfumes/${id}/image`, { imageUrl, isPrimary: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      setImageUrl('');
      showMessage('success', 'Image added successfully');
    },
    onError: (err: any) => showMessage('error', err.message || 'Add image failed'),
  });

  // Remove image
  const removeImageMutation = useMutation({
    mutationFn: (imageId: string) => apiClient.delete(`/perfumes/${id}/image/${imageId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'Image removed');
    },
  });

  // Verify image toggle
  const verifyImageMutation = useMutation({
    mutationFn: ({ imageId, verified }: { imageId: string; verified: boolean }) =>
      apiClient.put(`/admin/perfumes/${id}/image/${imageId}/verify`, { verified }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'Image verification updated');
    },
    onError: (err: any) => showMessage('error', err.message || 'Verification failed'),
  });

  const handleReprocessImage = async () => {
    if (!data || !data.images.length) return;
    const currentPrimary = data.images.find((img) => img.isPrimary) || data.images[0];
    if (currentPrimary) {
      try {
        const urlToExclude = currentPrimary.sourceUrl;
        
        let updatedExcludes = excludedUrls;
        if (urlToExclude) {
          updatedExcludes = [...excludedUrls, urlToExclude];
          setExcludedUrls(updatedExcludes);
        }

        await removeImageMutation.mutateAsync(currentPrimary.id);
        autoFindMutation.mutate({ 
          excludeUrl: urlToExclude || undefined,
          excludeUrls: updatedExcludes
        });
      } catch (err: any) {
        showMessage('error', err.message || 'Failed to replace image');
      }
    }
  };

  const handleSave = () => {
    const payload: any = {};
    for (const key of [
      'name', 'gender', 'concentration', 'description', 'personality',
      'releaseYear', 'longevity', 'projection', 'sillage', 'priceMin', 'priceMax',
    ] as const) {
      if (form[key] !== undefined && form[key] !== data?.[key]) {
        payload[key] = form[key];
      }
    }
    if (Object.keys(payload).length === 0) {
      showMessage('error', 'No changes to save');
      return;
    }
    updateMutation.mutate(payload);
  };

  // Notes save: replace all notes with the comma-separated lists per layer
  const saveNotesMutation = useMutation({
    mutationFn: () =>
      apiClient.put(`/admin/perfumes/${id}/notes`, {
        top: notesByLayer.TOP.split(',').map((s) => s.trim()).filter(Boolean),
        middle: notesByLayer.MIDDLE.split(',').map((s) => s.trim()).filter(Boolean),
        base: notesByLayer.BASE.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-perfume', id] });
      showMessage('success', 'Notes saved');
    },
    onError: (err: any) => showMessage('error', err.message || 'Save notes failed'),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-6 w-6 animate-spin text-purple-400" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-6 text-red-400">
        Failed to load perfume.
      </div>
    );
  }

  const primaryImage = data.images.find((img) => img.isPrimary) || data.images[0];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/perfume-management"
            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-purple-400 hover:text-purple-300"
          >
            <ChevronLeft size={14} />
            Back to list
          </Link>
          
          {(data.prevId || data.nextId) && (
            <>
              <div className="h-4 w-px bg-white/10" />
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-foreground-subtle hover:text-purple-400"
                  disabled={!data.prevId}
                  onClick={() => router.push(`/admin/perfumes/${data.prevId}`)}
                >
                  ← Prev
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-foreground-subtle hover:text-purple-400"
                  disabled={!data.nextId}
                  onClick={() => router.push(`/admin/perfumes/${data.nextId}`)}
                >
                  Next →
                </Button>
              </div>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => enrichMutation.mutate()} disabled={enrichMutation.isPending}>
            {enrichMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin mr-1" /> : <Sparkles size={14} className="mr-1" />}
            AI Enrich
          </Button>
          <Button size="sm" onClick={handleSave} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin mr-1" /> : <Save size={14} className="mr-1" />}
            Save Changes
          </Button>
          <Button
            variant="destructive"
            size="sm"
            className="bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/20"
            onClick={() => {
              if (confirm('Are you sure you want to delete this perfume? This action cannot be undone.')) {
                deleteMutation.mutate();
              }
            }}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin mr-1" /> : <Trash2 size={14} className="mr-1" />}
            Delete Perfume
          </Button>
        </div>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-foreground">{data.name}</h1>
        <p className="text-sm text-foreground-muted">— {data.brand.name}</p>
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

      {/* Reorganized two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Left Column: Image and Gallery Management */}
        <div className="space-y-6 lg:col-span-1">
          {/* Big Primary Image Display */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="text-base font-semibold">Primary Image</h2>
              
              <div
                className={`relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-white/[0.02] flex flex-col items-center justify-center border-2 transition-all ${
                  primaryImage
                    ? `cursor-zoom-in hover:bg-white/[0.04] ${
                        primaryImage.imageVerified
                          ? 'border-emerald-500/60'
                          : 'border-amber-500/60'
                      }`
                    : 'border-white/[0.08] p-6 text-center'
                }`}
                onClick={() => primaryImage && setShowLightbox(true)}
                title={primaryImage ? "Click to enlarge image" : undefined}
              >
                {primaryImage ? (
                  <Image
                    src={primaryImage.thumbnailPath}
                    alt={data.name}
                    fill
                    className="object-contain p-4 transition-transform hover:scale-[1.02]"
                    sizes="(max-width: 1024px) 100vw, 350px"
                    priority
                  />
                ) : (
                  <div className="space-y-4 flex flex-col items-center justify-center h-full w-full">
                    <span className="text-foreground-muted text-sm font-medium">No image available</span>
                    <div className="flex flex-col gap-2 w-full max-w-[200px]">
                      <Button
                        size="sm"
                        className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                        disabled={autoFindMutation.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          autoFindMutation.mutate({});
                        }}
                      >
                        <Search size={14} className="mr-1" /> Find Image
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full border border-white/[0.08]"
                        disabled={enrichMutation.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          enrichMutation.mutate();
                        }}
                      >
                        <Sparkles size={14} className="mr-1" /> AI Enrich Data
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {primaryImage && (
                <div className="space-y-3 border-t border-white/[0.06] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground-subtle uppercase">Is Image Correct?</span>
                    <button
                      onClick={() => verifyImageMutation.mutate({ imageId: primaryImage.id, verified: !primaryImage.imageVerified })}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-all ${
                        primaryImage.imageVerified
                          ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/30'
                      }`}
                    >
                      {primaryImage.imageVerified ? (
                        <>
                          <CheckCircle2 size={13} className="text-emerald-400" />
                          <span>Yes, Correct</span>
                        </>
                      ) : (
                        <>
                          <XCircle size={13} className="text-amber-400" />
                          <span>No, Incorrect</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!primaryImage.imageVerified && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20"
                      disabled={autoFindMutation.isPending || removeImageMutation.isPending}
                      onClick={handleReprocessImage}
                    >
                      <RefreshCw size={14} className={`mr-1 ${autoFindMutation.isPending ? 'animate-spin' : ''}`} />
                      Change Incorrect Image
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Manage Gallery Card */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="text-base font-semibold">Manage Gallery</h2>
              
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Paste direct URL (https://...)"
                  className="flex-1 min-w-0 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                />
                <Button size="sm" variant="secondary" disabled={!imageUrl.trim() || addImageMutation.isPending} onClick={() => addImageMutation.mutate()}>
                  Add
                </Button>
              </div>

              <Button size="sm" variant="ghost" className="w-full bg-white/[0.02] border border-white/[0.08]" disabled={autoFindMutation.isPending} onClick={() => autoFindMutation.mutate({})}>
                <Search size={14} className="mr-1" /> Auto-find Image
              </Button>

              {data.images.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  {data.images.map((img) => (
                    <div key={img.id} className="relative group flex flex-col gap-1">
                      <div className={`relative aspect-square w-full rounded overflow-hidden border-2 ${
                        img.imageVerified ? 'border-emerald-500/60' : 'border-amber-500/60'
                      }`}>
                        <Image
                          src={img.thumbnailPath}
                          alt=""
                          fill
                          className="object-contain bg-white/[0.02] p-1"
                          sizes="100px"
                        />
                        {img.isPrimary && (
                          <span className="absolute top-0.5 left-0.5 text-[8px] font-semibold bg-purple-500 text-white px-1 rounded">
                            Primary
                          </span>
                        )}
                        <button
                          onClick={() => removeImageMutation.mutate(img.id)}
                          className="absolute -top-1 -right-1 hidden group-hover:flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white"
                          title="Remove image"
                        >
                          <Trash2 size={8} />
                        </button>
                      </div>
                      <button
                        onClick={() => verifyImageMutation.mutate({ imageId: img.id, verified: !img.imageVerified })}
                        className={`flex items-center justify-center gap-0.5 rounded-full py-0.5 text-[9px] font-semibold transition-all ${
                          img.imageVerified
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {img.imageVerified ? 'Yes' : 'No'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-foreground-muted">No images yet.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Metadata and Notes forms */}
        <div className="space-y-6 lg:col-span-2">
          {/* Metadata */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="text-base font-semibold">Metadata</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Name">
                  <input
                    type="text"
                    value={form.name ?? ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                  />
                </Field>
                <Field label="Personality">
                  <input
                    type="text"
                    value={form.personality ?? ''}
                    onChange={(e) => setForm({ ...form, personality: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                  />
                </Field>
                <Field label="Gender">
                  <select
                    value={form.gender ?? ''}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                  >
                    {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </Field>
                <Field label="Concentration">
                  <select
                    value={form.concentration ?? ''}
                    onChange={(e) => setForm({ ...form, concentration: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                  >
                    {CONCENTRATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
                <Field label="Release Year">
                  <NumberInput value={form.releaseYear} onChange={(v) => setForm({ ...form, releaseYear: v })} />
                </Field>
                <Field label="Price Range">
                  <div className="flex gap-2">
                    <NumberInput value={form.priceMin} onChange={(v) => setForm({ ...form, priceMin: v })} placeholder="Min" />
                    <NumberInput value={form.priceMax} onChange={(v) => setForm({ ...form, priceMax: v })} placeholder="Max" />
                  </div>
                </Field>
                <Field label="Longevity (0-10)">
                  <NumberInput value={form.longevity} onChange={(v) => setForm({ ...form, longevity: v })} step={0.1} min={0} max={10} />
                </Field>
                <Field label="Projection (0-10)">
                  <NumberInput value={form.projection} onChange={(v) => setForm({ ...form, projection: v })} step={0.1} min={0} max={10} />
                </Field>
                <Field label="Sillage (0-10)" className="md:col-span-2">
                  <NumberInput value={form.sillage} onChange={(v) => setForm({ ...form, sillage: v })} step={0.1} min={0} max={10} />
                </Field>
              </div>

              <Field label="Description">
                <textarea
                  value={form.description ?? ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={4}
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50 resize-none"
                />
              </Field>
            </CardContent>
          </Card>

          {/* Notes */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Notes</h2>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => saveNotesMutation.mutate()}
                  disabled={saveNotesMutation.isPending}
                >
                  {saveNotesMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin mr-1" /> : <Save size={14} className="mr-1" />}
                  Save Notes
                </Button>
              </div>
              {LAYERS.map((layer) => (
                <Field key={layer} label={`${layer.charAt(0)}${layer.slice(1).toLowerCase()} notes (comma-separated)`}>
                  <input
                    type="text"
                    value={notesByLayer[layer]}
                    onChange={(e) => setNotesByLayer({ ...notesByLayer, [layer]: e.target.value })}
                    placeholder="e.g. bergamot, lemon, grapefruit"
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
                  />
                </Field>
              ))}
            </CardContent>
          </Card>
        </div>

      </div>

      {/* Lightbox Modal */}
      {showLightbox && primaryImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-sm transition-all duration-300 cursor-zoom-out"
          onClick={() => setShowLightbox(false)}
        >
          <div className="relative max-w-4xl max-h-[85vh] aspect-[3/4] w-[90vw] md:w-[60vw] lg:w-[40vw]">
            <Image
              src={primaryImage.thumbnailPath}
              alt={data.name}
              fill
              className="object-contain"
              sizes="80vw"
              priority
            />
          </div>
          <button
            onClick={() => setShowLightbox(false)}
            className="absolute top-4 right-4 rounded-full p-2 bg-white/10 hover:bg-white/20 text-white text-lg font-bold"
            title="Close"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ''}`}>
      <label className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">{label}</label>
      {children}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  step,
  min,
  max,
  placeholder,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  step?: number;
  min?: number;
  max?: number;
  placeholder?: string;
}) {
  return (
    <input
      type="number"
      value={value ?? ''}
      step={step ?? 1}
      min={min}
      max={max}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
    />
  );
}
