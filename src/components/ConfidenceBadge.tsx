import { CheckCircle2, HelpCircle, ShieldCheck, XCircle } from 'lucide-react';
import type { MatchStatus } from '@/engine/types';
import { cn } from './ui';

export function ConfidenceBadge({
  confidence,
  status,
  className,
}: {
  confidence: number;
  status: MatchStatus;
  className?: string;
}) {
  if (status === 'manual_confirmed') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800',
          className
        )}
      >
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Clinician Confirmed (100%)</span>
      </span>
    );
  }

  if (status === 'manual_rejected') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700',
          className
        )}
      >
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Rejected / Excluded</span>
      </span>
    );
  }

  if (status === 'needs_manual_review') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900',
          className
        )}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Needs manual review ({confidence}%)</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800',
        className
      )}
    >
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Auto-accepted ({confidence}%)</span>
    </span>
  );
}
