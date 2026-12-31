'use client';

import { useState, useEffect } from 'react';
import { ShieldCheck, KeyRound, X } from 'lucide-react';

/**
 * Admin layout that shows a token-entry banner when:
 *   1. The server has ADMIN_API_TOKEN configured (returns 401), AND
 *   2. The browser does not have a token in localStorage.
 *
 * Token is stored in localStorage and auto-attached to all /admin requests
 * by api-client.ts.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [needsToken, setNeedsToken] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem('admin_api_token');
    setHasToken(!!stored);

    // Probe the server: if /admin/stats returns 401, we need a token
    const probeUrl = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}/admin/stats`;
    fetch(probeUrl, {
      headers: stored ? { Authorization: `Bearer ${stored}` } : {},
    })
      .then((res) => {
        if (res.status === 401) setNeedsToken(true);
      })
      .catch(() => {
        // Network error — not a token issue
      });
  }, []);

  const saveToken = () => {
    if (!tokenInput.trim()) return;
    window.localStorage.setItem('admin_api_token', tokenInput.trim());
    setHasToken(true);
    setNeedsToken(false);
    setShowInput(false);
    setTokenInput('');
    // Reload so all queries refetch with the new token
    window.location.reload();
  };

  const clearToken = () => {
    if (!confirm('Sign out of admin?')) return;
    window.localStorage.removeItem('admin_api_token');
    setHasToken(false);
    window.location.reload();
  };

  return (
    <div className="min-h-screen">
      {/* Token banner */}
      {needsToken && !hasToken && (
        <div className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-3">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-3 text-sm">
            <ShieldCheck size={16} className="text-amber-400" />
            <span className="text-amber-300 font-semibold">Admin token required</span>
            {showInput ? (
              <>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveToken()}
                  placeholder="Paste ADMIN_API_TOKEN value"
                  className="flex-1 min-w-[200px] rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-xs text-foreground outline-none focus:border-amber-500/50"
                  autoFocus
                />
                <button
                  onClick={saveToken}
                  disabled={!tokenInput.trim()}
                  className="rounded-lg bg-amber-500/80 hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  onClick={() => setShowInput(false)}
                  className="text-amber-300 hover:text-amber-200"
                >
                  <X size={14} />
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowInput(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/10"
              >
                <KeyRound size={12} />
                Enter token
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sign-out badge when authenticated */}
      {hasToken && needsToken && (
        <div className="border-b border-emerald-500/20 bg-emerald-500/5 px-4 py-2">
          <div className="max-w-6xl mx-auto flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <ShieldCheck size={12} />
              Admin authenticated
            </span>
            <button
              onClick={clearToken}
              className="text-emerald-300 hover:text-emerald-200 font-semibold"
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      <div className="px-4 py-6">{children}</div>
    </div>
  );
}
