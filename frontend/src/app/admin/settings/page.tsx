'use client';

import React from 'react';
import Link from 'next/link';
import { AiSettingsForm } from '@/components/admin/settings/AiSettingsForm';
import { ChevronLeft } from 'lucide-react';

export default function AdminSettingsPage() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Back Link */}
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-purple-400 hover:text-purple-300 transition-colors"
        >
          <ChevronLeft size={14} />
          Back to Dashboard
        </Link>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          AI Provider Settings
        </h1>
        <p className="mt-1 text-sm text-foreground-subtle">
          Configure model parameters, credentials, and API endpoints for perfume note extraction and similarity recommendations.
        </p>
      </div>

      {/* Settings Form */}
      <div className="pt-2">
        <AiSettingsForm />
      </div>
    </div>
  );
}
