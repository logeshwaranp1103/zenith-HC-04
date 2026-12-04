import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Flag,
  HelpCircle,
  Info,
  Pill,
  Share2,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import type { AlertDecision, AlertDecisionAction, SafetyAlert } from '@/engine/types';
import { getSeverityAccentClass, SeverityBadge } from './SeverityBadge';
import { Badge, Button, Card, CardContent, Input, cn } from './ui';

interface AlertCardProps {
  alert: SafetyAlert;
  decision?: AlertDecision;
  sharedWithPatient?: boolean;
  canReview: boolean;
  onDecide: (alertId: string, action: AlertDecisionAction, reason?: string) => void;
  onToggleShare?: (alertId: string) => void;
}

export function AlertCard({
  alert,
  decision,
  sharedWithPatient = false,
  canReview,
  onDecide,
  onToggleShare,
}: AlertCardProps) {
  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissError, setDismissError] = useState('');
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const handleConfirmDismiss = () => {
    if (!dismissReason.trim()) {
      setDismissError('Please provide a brief clinical reason for dismissing this alert.');
      return;
    }
    onDecide(alert.id, 'dismissed', dismissReason.trim());
    setDismissOpen(false);
    setDismissReason('');
    setDismissError('');
  };

  return (
    <Card
      className={cn(
        'print-break-inside-avoid transition-shadow',
        getSeverityAccentClass(alert.severity),
        decision?.action === 'dismissed' && 'opacity-75 bg-slate-50'
      )}
    >
      <CardContent className="space-y-4">
        {/* Header row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={alert.severity} />
              <Badge className="bg-medical-50 text-medical-800 border border-medical-200">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                {alert.issueType}
              </Badge>
              {decision && (
                <Badge
                  className={cn(
                    'border',
                    decision.action === 'acknowledged' && 'bg-emerald-50 text-emerald-800 border-emerald-200',
                    decision.action === 'dismissed' && 'bg-slate-100 text-slate-700 border-slate-300',
                    decision.action === 'flagged' && 'bg-purple-50 text-purple-800 border-purple-200'
                  )}
                >
                  {decision.action === 'acknowledged' && 'Acknowledged'}
                  {decision.action === 'dismissed' && 'Dismissed'}
                  {decision.action === 'flagged' && 'Flagged for Follow-up'}
                </Badge>
              )}
              {sharedWithPatient && (
                <Badge className="bg-sky-50 text-sky-800 border border-sky-200">
                  <Share2 className="h-3 w-3" aria-hidden="true" />
                  Shared with patient
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Pill className="h-4 w-4 text-medical-600 shrink-0" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900">
                {alert.medicinesInvolved.join(' + ')}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium">
              Match confidence: <strong>{alert.matchingConfidence}%</strong>
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium">
              Finding confidence: <strong>{alert.findingConfidence}</strong>
            </span>
          </div>
        </div>

        {/* Cross-prescriber highlight */}
        {alert.crossPrescriberNote && (
          <div className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-medium text-indigo-950">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />
            <span>{alert.crossPrescriberNote}</span>
          </div>
        )}

        {/* Plain-language explanation + Suggested action */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Clinical Explanation
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">{alert.explanation}</p>
          </div>
          <div className="rounded-lg bg-medical-50/60 p-3.5 border border-medical-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-medical-700">
              Suggested Action
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">{alert.suggestedAction}</p>
          </div>
        </div>

        {/* Limitations */}
        <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <div>
            <span className="font-semibold text-slate-700">Limitations / missing info: </span>
            <span>{alert.limitations}</span>
          </div>
        </div>

        {/* Evidence Trail Expander: "Why this alert?" */}
        {alert.evidence && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/80">
            <button
              type="button"
              onClick={() => setEvidenceOpen((v) => !v)}
              aria-expanded={evidenceOpen}
              className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/70 rounded-lg"
            >
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-medical-600" aria-hidden="true" />
                Why this alert? (Dataset evidence trail: {alert.evidence.sourceFile})
              </span>
              {evidenceOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {evidenceOpen && (
              <div className="border-t border-slate-200 px-3.5 py-3 text-xs space-y-2">
                <p className="font-medium text-slate-800">{alert.evidence.ruleSummary}</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {Object.entries(alert.evidence.rawFields).map(([key, val]) => (
                    <div key={key} className="rounded bg-white px-2.5 py-1.5 border border-slate-200">
                      <span className="font-mono text-[11px] text-slate-500">{key}: </span>
                      <span className="font-medium text-slate-900">{val}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recorded decision note */}
        {decision && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
            <span className="font-semibold capitalize">{decision.action}</span> by{' '}
            <span className="font-medium">{decision.decidedBy}</span> on{' '}
            {new Date(decision.decidedAt).toLocaleString()}
            {decision.reason ? ` — Reason: "${decision.reason}"` : ''}
          </div>
        )}

        {/* Clinician actions */}
        {canReview && (
          <div className="no-print border-t border-slate-100 pt-3">
            {!dismissOpen ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant={decision?.action === 'acknowledged' ? 'primary' : 'outline'}
                  onClick={() => onDecide(alert.id, 'acknowledged')}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Acknowledge
                </Button>
                <Button
                  size="sm"
                  variant={decision?.action === 'flagged' ? 'primary' : 'outline'}
                  onClick={() => onDecide(alert.id, 'flagged')}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  Flag
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDismissOpen(true)}
                  className="text-slate-600 hover:text-red-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Dismiss (with reason)
                </Button>
                {onToggleShare && (
                  <Button
                    size="sm"
                    variant={sharedWithPatient ? 'primary' : 'outline'}
                    onClick={() => onToggleShare(alert.id)}
                    className="sm:ml-auto"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {sharedWithPatient ? 'Shared with patient' : 'Share with patient'}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label
                  htmlFor={`dismiss-${alert.id}`}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  Reason for dismissing alert (required)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id={`dismiss-${alert.id}`}
                    value={dismissReason}
                    onChange={(e) => {
                      setDismissReason(e.target.value);
                      if (dismissError) setDismissError('');
                    }}
                    placeholder="e.g., Patient tolerating chronic therapy; specialist approved with close INR monitoring"
                  />
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" variant="primary" onClick={handleConfirmDismiss}>
                      Save Dismissal
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDismissOpen(false);
                        setDismissError('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
                {dismissError && <p className="text-xs font-medium text-red-700">{dismissError}</p>}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
