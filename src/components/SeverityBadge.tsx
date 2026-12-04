import { AlertCircle, AlertTriangle, Info, OctagonAlert } from 'lucide-react';
import type { Severity } from '@/engine/types';
import { cn } from './ui';

const SEVERITY_STYLES: Record<
  Severity,
  {
    bg: string;
    text: string;
    border: string;
    cardAccent: string;
    icon: typeof OctagonAlert;
    label: string;
  }
> = {
  Critical: {
    bg: 'bg-red-50',
    text: 'text-red-800',
    border: 'border-red-300',
    cardAccent: 'border-l-4 border-l-red-600',
    icon: OctagonAlert,
    label: 'Critical',
  },
  High: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-300',
    cardAccent: 'border-l-4 border-l-orange-500',
    icon: AlertTriangle,
    label: 'High',
  },
  Moderate: {
    bg: 'bg-amber-50',
    text: 'text-amber-900',
    border: 'border-amber-300',
    cardAccent: 'border-l-4 border-l-amber-500',
    icon: AlertCircle,
    label: 'Moderate',
  },
  Low: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    cardAccent: 'border-l-4 border-l-slate-400',
    icon: Info,
    label: 'Low',
  },
};

export function getSeverityAccentClass(severity: Severity): string {
  return SEVERITY_STYLES[severity].cardAccent;
}

export function SeverityBadge({
  severity,
  className,
}: {
  severity: Severity;
  className?: string;
}) {
  const cfg = SEVERITY_STYLES[severity];
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        cfg.bg,
        cfg.text,
        cfg.border,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
