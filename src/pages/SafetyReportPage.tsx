import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  FlaskConical,
  History,
  Info,
  Printer,
  RefreshCw,
  Scissors,
} from 'lucide-react';
import { AlertCard } from '@/components/AlertCard';
import { ConfidenceBadge } from '@/components/ConfidenceBadge';
import { exportSafetyReportPdf } from '@/components/pdfExport';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Badge, Button, Card, CardContent, CardHeader } from '@/components/ui';
import { generateDeprescribingSuggestions } from '@/engine/checks';
import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD, matchMedicineName } from '@/engine/matcher';
import { evaluateMatches, MANDATORY_DISCLAIMER } from '@/engine/safetyEngine';
import type { AlertDecisionAction, IssueType, SafetyAlert, Severity } from '@/engine/types';
import { useAuthStore } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';
import { useWorkflowStore, type SharedAlertMetadata } from '@/store/workflowStore';

const EMPTY_SHARED_MAP: Record<string, SharedAlertMetadata> = {};

export function SafetyReportPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const { medicines, engineContext } = useDatasetStore();
  const report = useWorkflowStore((s) => s.reports.find((r) => r.id === id));
  const sharedAlertsByReport = useWorkflowStore((s) => s.sharedAlertsByReport);
  const auditLogs = useWorkflowStore((s) => s.auditLogs);
  const decideAlert = useWorkflowStore((s) => s.decideAlert);
  const toggleShareWithPatient = useWorkflowStore((s) => s.toggleShareWithPatient);
  const logAuditEvent = useWorkflowStore((s) => s.logAuditEvent);

  const sharedMap = (id && sharedAlertsByReport?.[id]) || EMPTY_SHARED_MAP;

  const [showLowPriority, setShowLowPriority] = useState(false);

  // Alert Filters
  const [filterType, setFilterType] = useState<IssueType | 'All'>('All');
  const [filterSeverity, setFilterSeverity] = useState<Severity | 'All'>('All');
  const [onlyUnacknowledged, setOnlyUnacknowledged] = useState(false);

  // What-If Simulator state: map match.id -> { mode: 'keep' | 'stop' | 'replace', replacementName?: string }
  const [whatIfActions, setWhatIfActions] = useState<
    Record<string, { mode: 'keep' | 'stop' | 'replace'; replacementName?: string }>
  >({});
  const [whatIfResult, setWhatIfResult] = useState<{
    resolvedAlerts: SafetyAlert[];
    remainingAlerts: SafetyAlert[];
    newAlerts: SafetyAlert[];
  } | null>(null);

  const reportAuditLogs = useMemo(() => {
    if (!report) return [];
    const pid = report.patient.patientId;
    return (auditLogs || []).filter(
      (a) => a.reportId === report.id || (pid && a.patientId === pid)
    );
  }, [auditLogs, report]);

  const deprescribingSuggestions = useMemo(() => {
    if (!report) return [];
    return report.deprescribingSuggestions ?? generateDeprescribingSuggestions(report.alerts);
  }, [report]);

  if (!report) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Safety Report Not Found</h1>
          <p className="text-sm text-slate-600">
            This report ID does not exist in local browser history.
          </p>
          <Link to="/dashboard">
            <Button variant="outline">Back to Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const filteredAlerts = report.alerts.filter((alert) => {
    if (filterType !== 'All' && alert.issueType !== filterType) return false;
    if (filterSeverity !== 'All' && alert.severity !== filterSeverity) return false;
    if (onlyUnacknowledged && report.decisions[alert.id]?.action === 'acknowledged') return false;
    return true;
  });

  const highPriorityAlerts = filteredAlerts.filter((a) => a.severity !== 'Low');
  const lowPriorityAlerts = filteredAlerts.filter((a) => a.severity === 'Low');
  const canReview = user?.role === 'doctor';

  const handleDecide = (alertId: string, action: AlertDecisionAction, reason?: string) => {
    decideAlert(report.id, alertId, action, user?.name || 'Clinician', reason);
  };

  const handleToggleShare = (alertId: string) => {
    toggleShareWithPatient(report.id, alertId, user?.name || 'Doctor');
  };

  const handleRunWhatIf = () => {
    if (!engineContext) return;
    const simulatedMatches = report.matches
      .map((m) => {
        const cfg = whatIfActions[m.id];
        if (!cfg || cfg.mode === 'keep') return m;
        if (cfg.mode === 'stop') return null;
        if (cfg.mode === 'replace' && cfg.replacementName) {
          return matchMedicineName(
            cfg.replacementName,
            engineContext.medicineIndex,
            `whatif-${m.id}`,
            AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
            { prescriber: m.prescriber, hospital: m.hospital }
          );
        }
        return m;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const simulatedReport = evaluateMatches(
      report.patient,
      simulatedMatches,
      engineContext,
      user?.name || 'Doctor',
      'WHAT-IF'
    );

    const beforeIds = new Set(report.alerts.map((a) => a.id));
    const afterIds = new Set(simulatedReport.alerts.map((a) => a.id));

    const resolvedAlerts = report.alerts.filter((a) => !afterIds.has(a.id));
    const remainingAlerts = simulatedReport.alerts.filter((a) => beforeIds.has(a.id));
    const newAlerts = simulatedReport.alerts.filter((a) => !beforeIds.has(a.id));

    setWhatIfResult({ resolvedAlerts, remainingAlerts, newAlerts });

    const changesSummary = Object.entries(whatIfActions)
      .filter(([, v]) => v.mode !== 'keep')
      .map(([mId, v]) => {
        const orig = report.matches.find((m) => m.id === mId)?.matchedMedicine?.genericName || mId;
        return v.mode === 'stop' ? `Stop ${orig}` : `Replace ${orig} → ${v.replacementName}`;
      })
      .join(', ');

    if (changesSummary) {
      logAuditEvent(
        report.id,
        report.patient.patientId || 'Ad-hoc',
        'what_if_tested',
        user?.name || 'Doctor',
        `Simulated What-If (${changesSummary}): ${resolvedAlerts.length} alerts resolved, ${remainingAlerts.length} remaining.`
      );
    }
  };

  const activeWhatIfCount = Object.values(whatIfActions).filter((v) => v.mode !== 'keep').length;

  return (
    <div className="space-y-6">
      {/* Header & Export Buttons */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/dashboard"
            className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-medical-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Medication Safety Report
            </h1>
            <Badge className="bg-slate-100 text-slate-700 font-mono">{report.id}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Checked on {new Date(report.createdAt).toLocaleString()} by {report.createdBy}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </Button>
          <Button onClick={() => exportSafetyReportPdf(report)}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Patient Profile + Coverage & What Was Not Checked */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="py-3">
            <h2 className="text-sm font-semibold text-slate-900">Patient Context</h2>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-700">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500">Patient ID:</span>{' '}
                <strong className="text-slate-900">{report.patient.patientId || 'Ad-hoc'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Age / Weight:</span>{' '}
                <strong className="text-slate-900">
                  {report.patient.age ?? 'N/A'} yrs / {report.patient.weightKg ?? 'N/A'} kg
                </strong>
              </div>
              <div>
                <span className="text-slate-500">eGFR:</span>{' '}
                <strong className="text-slate-900">
                  {report.patient.egfr !== null ? `${report.patient.egfr} mL/min/1.73m²` : 'Not provided'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Pregnancy:</span>{' '}
                <strong className="text-slate-900">{report.patient.pregnancyStatus}</strong>
              </div>
            </div>
            <div className="pt-1 text-xs">
              <span className="text-slate-500">Diagnoses: </span>
              <span className="font-medium text-slate-900">
                {report.patient.diagnoses.length > 0 ? report.patient.diagnoses.join(', ') : 'None entered'}
              </span>
            </div>
            <div className="pt-1 text-xs text-slate-600">
              {(report.patient.patientId || '').toUpperCase() === 'PT-0001' ? (
                <span className="text-medical-700 font-medium">
                  Patient portal linked: alerts shared below appear in Arjun Kumar&apos;s (&quot;Notes from my doctor&quot;) view.
                </span>
              ) : (
                <span>
                  Patient portal (<code className="font-mono">patient@medsafe.demo</code>) is linked to{' '}
                  <code className="font-mono">PT-0001</code>.
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 border-medical-200">
          <CardHeader className="py-3 bg-medical-50/50">
            <h2 className="text-sm font-semibold text-slate-900">
              Coverage Summary: What Was & Was Not Checked
            </h2>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-start gap-2 text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {report.coverage.checkedMedicinesCount} of {report.coverage.totalSubmittedMedicines}{' '}
                  submitted medicines verified ({report.coverage.checkedMedicines.join(', ') || 'none'})
                </p>
                <p className="mt-0.5 text-slate-600">
                  Domains checked: {report.coverage.checkedDomains.join(' · ') || 'Basic name screening only'}
                </p>
              </div>
            </div>

            {report.coverage.notCheckedNotes.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-1 text-amber-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Gaps / Items Not Checked</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {report.coverage.notCheckedNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Prioritised Alerts + Filters */}
      <section aria-label="Prioritised safety alerts" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Prioritised Clinical Findings ({filteredAlerts.length}
              {filteredAlerts.length !== report.alerts.length ? ` of ${report.alerts.length}` : ''})
            </h2>
            <span className="text-xs text-slate-500">
              Sorted Critical → High → Moderate → Low
            </span>
          </div>

          {report.alerts.length > 0 && (
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filter:</span>
              </div>
              <select
                aria-label="Filter by issue type"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as IssueType | 'All')}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
              >
                <option value="All">All types</option>
                <option value="Drug Interaction">Drug Interaction</option>
                <option value="Duplicate Therapy">Duplicate Therapy</option>
                <option value="Renal Dose Concern">Renal Dose Concern</option>
                <option value="Contraindication">Contraindication</option>
              </select>

              <select
                aria-label="Filter by severity"
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value as Severity | 'All')}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
              >
                <option value="All">All severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnacknowledged}
                  onChange={(e) => setOnlyUnacknowledged(e.target.checked)}
                  className="rounded border-slate-300 text-medical-600"
                />
                <span>Only unacknowledged</span>
              </label>
            </div>
          )}
        </div>

        {report.emptyMessage ? (
          <Card>
            <CardContent className="py-8 text-center space-y-2">
              <Info className="mx-auto h-8 w-8 text-medical-600" aria-hidden="true" />
              <p className="text-base font-semibold text-slate-900">{report.emptyMessage}</p>
              <p className="mx-auto max-w-xl text-xs text-slate-600">
                Note: Absence of an automated alert does not guarantee clinical safety. Review any unchecked items and clinical context before prescribing.
              </p>
            </CardContent>
          </Card>
        ) : filteredAlerts.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-sm text-slate-600">
              No alerts match the active filters.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {highPriorityAlerts.length === 0 && lowPriorityAlerts.length > 0 && (
              <Card>
                <CardContent className="py-4 text-sm text-slate-700">
                  No Critical, High, or Moderate severity issues match the filter. Review lower-priority alerts below if needed.
                </CardContent>
              </Card>
            )}

            {highPriorityAlerts.map((alert) => (
              <AlertCard
                key={alert.id}
                alert={alert}
                decision={report.decisions[alert.id]}
                sharedWithPatient={Boolean(sharedMap[alert.id])}
                canReview={canReview}
                onDecide={handleDecide}
                onToggleShare={handleToggleShare}
              />
            ))}

            {lowPriorityAlerts.length > 0 && (
              <div className="space-y-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setShowLowPriority((v) => !v)}
                  className="no-print w-full justify-between"
                >
                  <span>
                    Show lower-priority alerts ({lowPriorityAlerts.length} Low-severity{' '}
                    {lowPriorityAlerts.length === 1 ? 'alert' : 'alerts'})
                  </span>
                  {showLowPriority ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>

                {showLowPriority && (
                  <div className="space-y-3">
                    {lowPriorityAlerts.map((alert) => (
                      <AlertCard
                        key={alert.id}
                        alert={alert}
                        decision={report.decisions[alert.id]}
                        sharedWithPatient={Boolean(sharedMap[alert.id])}
                        canReview={canReview}
                        onDecide={handleDecide}
                        onToggleShare={handleToggleShare}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* What-If Re-check Simulator */}
      {canReview && report.matches.some((m) => m.matchedMedicine) && (
        <Card className="no-print border-medical-200">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between py-3.5 bg-slate-50">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-medical-600" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  What-If Re-check Simulator (Before vs After)
                </h2>
                <p className="text-xs text-slate-500">
                  Mark medicines as stopped or replaced to test which alerts disappear without changing the saved report.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {whatIfResult && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setWhatIfActions({});
                    setWhatIfResult(null);
                  }}
                >
                  Reset
                </Button>
              )}
              <Button size="sm" onClick={handleRunWhatIf} disabled={activeWhatIfCount === 0}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Run What-If Re-check
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {report.matches
                .filter((m) => m.matchedMedicine)
                .map((m) => {
                  const current = whatIfActions[m.id] || { mode: 'keep' };
                  return (
                    <div
                      key={m.id}
                      className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {m.matchedMedicine!.genericName}
                        </span>
                        <span className="ml-2 text-slate-500">({m.matchedMedicine!.drugClass})</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`What-if action for ${m.matchedMedicine!.genericName}`}
                          value={current.mode}
                          onChange={(e) => {
                            const mode = e.target.value as 'keep' | 'stop' | 'replace';
                            setWhatIfActions((prev) => ({
                              ...prev,
                              [m.id]: {
                                mode,
                                replacementName:
                                  mode === 'replace'
                                    ? prev[m.id]?.replacementName || 'Paracetamol'
                                    : undefined,
                              },
                            }));
                          }}
                          className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
                        >
                          <option value="keep">Keep as prescribed</option>
                          <option value="stop">Mark as Stopped</option>
                          <option value="replace">Replace with alternative</option>
                        </select>

                        {current.mode === 'replace' && (
                          <select
                            aria-label={`Replacement medicine for ${m.matchedMedicine!.genericName}`}
                            value={current.replacementName || 'Paracetamol'}
                            onChange={(e) =>
                              setWhatIfActions((prev) => ({
                                ...prev,
                                [m.id]: { mode: 'replace', replacementName: e.target.value },
                              }))
                            }
                            className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
                          >
                            {medicines.slice(0, 95).map((opt) => (
                              <option key={opt.id} value={opt.genericName}>
                                {opt.genericName} ({opt.drugClass})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            {whatIfResult && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                  <p className="text-xs font-bold text-emerald-900">
                    Alerts Resolved ({whatIfResult.resolvedAlerts.length})
                  </p>
                  {whatIfResult.resolvedAlerts.length === 0 ? (
                    <p className="text-xs text-emerald-800">No alerts were eliminated by this change.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {whatIfResult.resolvedAlerts.map((a) => (
                        <li key={a.id} className="flex items-center gap-2 text-emerald-900 line-through">
                          <SeverityBadge severity={a.severity} />
                          <span>
                            {a.issueType}: {a.medicinesInvolved.join(' + ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    Remaining / New Alerts ({whatIfResult.remainingAlerts.length + whatIfResult.newAlerts.length})
                  </p>
                  {whatIfResult.remainingAlerts.length + whatIfResult.newAlerts.length === 0 ? (
                    <p className="text-xs text-emerald-800 font-medium">
                      Zero remaining alerts in simulated list.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {whatIfResult.newAlerts.map((a) => (
                        <li key={a.id} className="flex items-center gap-2 text-amber-900 font-medium">
                          <Badge className="bg-amber-100 text-amber-900">NEW</Badge>
                          <SeverityBadge severity={a.severity} />
                          <span>{a.medicinesInvolved.join(' + ')}</span>
                        </li>
                      ))}
                      {whatIfResult.remainingAlerts.map((a) => (
                        <li key={a.id} className="flex items-center gap-2 text-slate-700">
                          <SeverityBadge severity={a.severity} />
                          <span>
                            {a.issueType}: {a.medicinesInvolved.join(' + ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Optional: Clinician-Reviewed Deprescribing Suggestions */}
      {deprescribingSuggestions.length > 0 && (
        <Card className="print-break-inside-avoid">
          <CardHeader className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scissors className="h-4 w-4 text-medical-600" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Deprescribing Considerations (Dataset-Derived)
                </h2>
              </div>
              <Badge className="bg-amber-100 text-amber-900">Clinician review required</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {deprescribingSuggestions.map((sug) => (
              <div
                key={sug.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {sug.medicines.join(' + ')} ({sug.basis})
                  </span>
                  <span className="font-semibold text-medical-700">Clinician review required</span>
                </div>
                <p className="text-slate-700">{sug.reasoning}</p>
                <p className="text-[11px] text-slate-500">{sug.clinicianReviewLabel}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Medicine Matching Audit Table */}
      <Card className="print-break-inside-avoid">
        <CardHeader className="py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Submitted Medicine Name-Matching Audit
          </h2>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Entered</th>
                  <th className="px-4 py-2.5 font-semibold">Prescriber / Hospital</th>
                  <th className="px-4 py-2.5 font-semibold">Resolved Generic</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.matches.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{m.originalInput}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {m.prescriber || m.hospital
                        ? `${m.prescriber || 'Unspecified'}${m.hospital ? ` · ${m.hospital}` : ''}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {m.matchedMedicine ? m.matchedMedicine.genericName : 'Unresolved (excluded from checks)'}
                    </td>
                    <td className="px-4 py-2.5">
                      <ConfidenceBadge confidence={m.confidence} status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Audit Log Timeline */}
      <Card className="no-print">
        <CardHeader className="py-3 flex flex-row items-center gap-2">
          <History className="h-4 w-4 text-medical-600" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">
            Patient Clinical Review Audit Log ({reportAuditLogs.length})
          </h2>
        </CardHeader>
        <CardContent>
          {reportAuditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No audit events recorded for this check yet.</p>
          ) : (
            <ol className="space-y-2.5 border-l-2 border-slate-200 pl-4">
              {reportAuditLogs.map((entry) => (
                <li key={entry.id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-medical-600 ring-2 ring-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{entry.actor}</span>
                    <Badge className="bg-slate-100 text-slate-700 uppercase text-[10px]">
                      {entry.action.replace('_', ' ')}
                    </Badge>
                    <span className="text-slate-400">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600">{entry.details}</p>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      {/* Mandatory Report Disclaimer Box */}
      <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs font-medium text-slate-800">
        <strong>Clinical Disclaimer:</strong> {MANDATORY_DISCLAIMER}
      </div>
    </div>
  );
}
