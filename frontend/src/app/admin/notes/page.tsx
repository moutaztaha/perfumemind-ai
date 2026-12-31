'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Save, Trash2, Combine, Search, RefreshCw, Edit2 } from 'lucide-react';

interface AdminNote {
  id: string;
  name: string;
  category: string | null;
  _count: { perfumes: number };
}

export default function AdminNotesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [mergeFrom, setMergeFrom] = useState<string | null>(null);
  const [mergeTo, setMergeTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data, isLoading } = useQuery<AdminNote[]>({
    queryKey: ['admin-notes', search],
    queryFn: () => apiClient.get<AdminNote[]>('/admin/notes', search ? { q: search } : undefined),
  });

  const showMessage = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiClient.put(`/admin/notes/${id}`, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-notes'] });
      setEditingId(null);
      setEditName('');
      showMessage('success', 'Note renamed');
    },
    onError: (err: any) => showMessage('error', err.message || 'Rename failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/admin/notes/${id}/delete`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-notes'] });
      showMessage('success', 'Note deleted');
    },
    onError: (err: any) => showMessage('error', err.message || 'Delete failed'),
  });

  const mergeMutation = useMutation({
    mutationFn: ({ sourceId, targetId }: { sourceId: string; targetId: string }) =>
      apiClient.post<{
        success: boolean;
        sourceNote: string;
        targetNote: string;
        linksMoved: number;
        duplicatesRemoved: number;
      }>('/admin/notes/merge', { sourceId, targetId }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-notes'] });
      setMergeFrom(null);
      setMergeTo(null);
      showMessage(
        'success',
        `Merged "${res.sourceNote}" into "${res.targetNote}": ${res.linksMoved} links moved, ${res.duplicatesRemoved} duplicates removed`,
      );
    },
    onError: (err: any) => showMessage('error', err.message || 'Merge failed'),
  });

  const startEdit = (note: AdminNote) => {
    setEditingId(note.id);
    setEditName(note.name);
  };

  const handleDelete = (note: AdminNote) => {
    if (note._count.perfumes > 0) {
      showMessage('error', `Cannot delete: ${note._count.perfumes} perfumes still reference this note. Use merge instead.`);
      return;
    }
    if (!confirm(`Delete note "${note.name}"?`)) return;
    deleteMutation.mutate(note.id);
  };

  const handleMerge = () => {
    if (!mergeFrom || !mergeTo) return;
    if (mergeFrom === mergeTo) {
      showMessage('error', 'Source and target must differ');
      return;
    }
    const fromNote = data?.find((n) => n.id === mergeFrom);
    const toNote = data?.find((n) => n.id === mergeTo);
    if (!fromNote || !toNote) return;
    if (!confirm(`Merge "${fromNote.name}" into "${toNote.name}"? All perfumes referencing "${fromNote.name}" will be re-linked to "${toNote.name}".`)) {
      return;
    }
    mergeMutation.mutate({ sourceId: mergeFrom, targetId: mergeTo });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-purple-400 hover:text-purple-300"
        >
          <ChevronLeft size={14} />
          Back to Dashboard
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-foreground">Note Manager</h1>
        <p className="mt-1 text-sm text-foreground-subtle">
          Rename, merge, or delete notes. Merging consolidates duplicate notes (e.g. &quot;sandalwood&quot; vs &quot;sandal wood&quot;) without losing perfume links.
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

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Combine size={16} className="text-purple-400" />
            <h2 className="text-sm font-semibold">Merge two notes</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
            <NoteSelect notes={data ?? []} value={mergeFrom} onChange={setMergeFrom} placeholder="Source (will be deleted)" />
            <span className="self-center text-xs text-foreground-muted">→</span>
            <NoteSelect notes={data ?? []} value={mergeTo} onChange={setMergeTo} placeholder="Target (will keep)" />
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

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-subtle" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes..."
          className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] pl-9 pr-3 py-2 text-sm text-foreground outline-none focus:border-purple-500/50"
        />
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-foreground-muted">Loading notes...</div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-foreground-muted">{data?.length ?? 0} notes</p>
          {data?.map((note) => (
            <Card key={note.id}>
              <CardContent className="p-3">
                <div className="flex items-center gap-3">
                  {editingId === note.id ? (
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
                        onClick={() => renameMutation.mutate({ id: note.id, name: editName })}
                        disabled={!editName.trim() || editName === note.name || renameMutation.isPending}
                      >
                        <Save size={14} className="mr-1" /> Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-sm font-semibold text-foreground">{note.name}</span>
                      {note.category && (
                        <span className="text-xs text-foreground-muted bg-white/[0.04] px-2 py-0.5 rounded">
                          {note.category}
                        </span>
                      )}
                      <span className="text-xs text-foreground-muted bg-white/[0.04] px-2 py-0.5 rounded">
                        {note._count.perfumes} uses
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => startEdit(note)}>
                        <Edit2 size={14} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-400 hover:text-rose-300"
                        onClick={() => handleDelete(note)}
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

function NoteSelect({
  notes,
  value,
  onChange,
  placeholder,
}: {
  notes: AdminNote[];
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
      {notes.map((n) => (
        <option key={n.id} value={n.id}>
          {n.name} ({n._count.perfumes})
        </option>
      ))}
    </select>
  );
}
