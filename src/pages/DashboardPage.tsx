import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ClipboardCheck,
  FileText,
  FlaskConical,
  ListChecks,
  PlusCircle,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Badge, Button, Card, CardContent, CardHeader, Input, Skeleton } from '@/components/ui';
import type { Severity } from '@/engine/types';
import { useAuthStore } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';
import { useWorkflowStore } from '@/store/workflowStore';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { patients, nearMisses, loading: dataLoading } = useDatasetStore();
  const { reports, manualQueue } = useWorkflowStore();
  const navigate = useNavigate();

  const [patientQuery, setPatientQuery] = useState('');

  const pendingQueueCount = manualQueue.filter((q) => q.status === 'pending').length;

  const severityTotals = useMemo(() => {
    const counts: Record<Severity, number> = {
      Critical: 0,
      High: 0,
      Moderate: 0,
      Low: 0,
    };
    for (const rep of reports) {
      for (const alert of rep.alerts) {
        counts[alert.severity]++;
      }
    }
    return counts;
  }, [reports]);

  const matchedPatients = useMemo(() => {
    const q = patientQuery.trim().toLowerCase();
    if (!q) return [];
    return patients
      .filter((p) => p.patientId.toLowerCase().includes(q))
      .slice(0, 8);
  }, [patientQuery, patients]);

  const nearMissById = useMemo(
    () => new Map(nearMisses.map((nm) => [nm.patientId, nm])),
    [nearMisses]
  );

  const canRunCheck = user?.role === 'doctor';

  return (
    <div className="space-y-6">
      {/* Header & Primary CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Clinical Safety Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review complete multi-prescriber medication lists, resolve uncertain matches, and inspect flagged risks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canRunCheck && (
            <>
              <Button
                variant="outline"
                onClick={() => navigate('/check/new?sample=1')}
              >
                <FlaskConical className="h-4 w-4 text-medical-600" aria-hidden="true" />
                Load sample patient
              </Button>
              <Button onClick={() => navigate('/check/new')}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                New Safety Check
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Severity & Queue Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {(['Critical', 'High', 'Moderate', 'Low'] as Severity[]).map((sev) => (
          <Card key={sev} className="flex flex-col">
            <CardContent className="flex flex-1 flex-col justify-between py-4">
              <div className="flex items-center justify-between gap-2">
                <SeverityBadge severity={sev} />
                <span className="text-2xl font-bold text-slate-900">{severityTotals[sev]}</span>
              </div>
              <p className="mt-3 text-xs text-slate-500">Alerts across {reports.length} checks</p>
            </CardContent>
          </Card>
        ))}

        <Card className="flex flex-col border-amber-200 bg-amber-50/40">
          <CardContent className="flex flex-1 flex-col justify-between py-4">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Manual Review
              </span>
              <span className="text-2xl font-bold text-amber-900">{pendingQueueCount}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
              <span className="text-amber-800">Awaiting doctor</span>
              {canRunCheck && (
                <Link
                  to="/review-queue"
                  className="shrink-0 font-semibold text-medical-700 hover:underline"
                >
                  View queue
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid items-stretch gap-6 lg:grid-cols-12">
        {/* Patient Lookup from patients.csv */}
        <Card className="flex h-full flex-col lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Patient Search (patients.csv)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Search patients by ID (e.g., <code className="font-mono">PT-0001</code> to{' '}
              <code className="font-mono">PT-{String(patients.length || 5000).padStart(4, '0')}</code>).
            </p>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
              <Input
                value={patientQuery}
                onChange={(e) => setPatientQuery(e.target.value)}
                placeholder="Search by Patient ID (e.g., PT-0001)..."
                className="pl-9"
                aria-label="Search patient by ID"
              />
            </div>

            {dataLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : !patientQuery.trim() ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center text-xs text-slate-500">
                <Search className="mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="font-medium text-slate-700">
                  Search by Patient ID to load a record
                </p>
                <p className="mt-1">
                  Enter an ID such as{' '}
                  <button
                    type="button"
                    onClick={() => setPatientQuery('PT-0001')}
                    className="font-mono font-semibold text-medical-700 underline"
                  >
                    PT-0001
                  </button>{' '}
                  to pre-fill demographics and medicines.
                </p>
              </div>
            ) : matchedPatients.length === 0 ? (
              <p className="text-sm text-slate-500">No patient matched "{patientQuery}".</p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {matchedPatients.map((p) => {
                  const nm = nearMissById.get(p.patientId);
                  return (
                    <div key={p.patientId} className="p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <UserRound className="h-4 w-4 text-slate-400" aria-hidden="true" />
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {p.patientId}
                          </span>
                          {p.isNearMiss && (
                            <Badge className="bg-orange-100 text-orange-800">Near-Miss Case</Badge>
                          )}
                        </div>
                        {canRunCheck && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/check/new?patientId=${encodeURIComponent(p.patientId)}`)}
                          >
                            Load in Wizard
                          </Button>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Age {p.age ?? 'N/A'} · eGFR {p.egfr ?? 'N/A'} · {p.pregnancyStatus} ·{' '}
                        {p.medicines.length} medicines
                      </p>
                      {nm && (
                        <p className="text-xs font-medium text-medical-700">{nm.caseTitle}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Safety Checks */}
        <Card className="flex h-full flex-col lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Safety Checks</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Saved locally in browser storage ({reports.length} total)
              </p>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {reports.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
                <FileText className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">No safety checks run yet</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Start a new check or load the sample near-miss patient to generate your first clinical safety report.
                </p>
                {canRunCheck && (
                  <div className="mt-4 flex justify-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => navigate('/check/new?sample=1')}>
                      Load sample patient
                    </Button>
                    <Button size="sm" onClick={() => navigate('/check/new')}>
                      New Safety Check
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 10).map((rep) => {
                  const critCount = rep.alerts.filter((a) => a.severity === 'Critical').length;
                  const highCount = rep.alerts.filter((a) => a.severity === 'High').length;
                  const modCount = rep.alerts.filter((a) => a.severity === 'Moderate').length;
                  return (
                    <div
                      key={rep.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-medical-700">
                            {rep.id}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {rep.patient.patientId || 'Ad-hoc Patient'}
                          </span>
                          <span className="text-xs text-slate-500">
                            · {new Date(rep.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {rep.coverage.checkedMedicinesCount}/{rep.coverage.totalSubmittedMedicines} medicines checked
                          {rep.coverage.uncheckedMedicinesCount > 0 && (
                            <span className="font-medium text-amber-800">
                              {' '}
                              ({rep.coverage.uncheckedMedicinesCount} awaiting review)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {critCount > 0 && (
                          <Badge className="bg-red-50 text-red-800 border border-red-200">
                            {critCount} Critical
                          </Badge>
                        )}
                        {highCount > 0 && (
                          <Badge className="bg-orange-50 text-orange-800 border border-orange-200">
                            {highCount} High
                          </Badge>
                        )}
                        {modCount > 0 && (
                          <Badge className="bg-amber-50 text-amber-900 border border-amber-200">
                            {modCount} Moderate
                          </Badge>
                        )}
                        {rep.alerts.length === 0 && (
                          <Badge className="bg-slate-100 text-slate-700">0 Findings</Badge>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/report/${rep.id}`)}
                        >
                          Open Report
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Compact "How MedSafe works" 5-step clinical workflow strip */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 shrink-0">
              How MedSafe works
            </span>
            <ol className="grid flex-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center lg:justify-between lg:gap-1.5">
              {[
                { step: 1, title: 'Enter details', icon: UserRound },
                { step: 2, title: 'Match names', icon: Search },
                { step: 3, title: 'Safety checks', icon: ShieldCheck },
                { step: 4, title: 'Prioritised report', icon: ListChecks },
                { step: 5, title: 'Doctor decides', icon: UserCheck },
              ].map((item, idx, arr) => {
                const Icon = item.icon;
                return (
                  <li key={item.step} className="flex items-center gap-1.5">
                    <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-medical-600 text-[11px] font-bold text-white">
                        {item.step}
                      </span>
                      <Icon className="h-3.5 w-3.5 shrink-0 text-medical-700" aria-hidden="true" />
                      <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {item.title}
                      </span>
                    </div>
                    {idx < arr.length - 1 && (
                      <ChevronRight
                        className="hidden h-4 w-4 shrink-0 text-slate-400 lg:block"
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
