import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, Input } from '@/components/ui';
import type { Medicine } from '@/engine/types';
import { useAuthStore } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';
import { useWorkflowStore } from '@/store/workflowStore';

export function ManualReviewQueuePage() {
  const user = useAuthStore((s) => s.user);
  const { medicines, engineContext } = useDatasetStore();
  const { manualQueue, resolveManualReviewItem } = useWorkflowStore();

  const [tab, setTab] = useState<'pending' | 'resolved'>('pending');
  const [manualSearch, setManualSearch] = useState<Record<string, string>>({});

  const isDoctor = user?.role === 'doctor';
  const pendingItems = manualQueue.filter((q) => q.status === 'pending');
  const resolvedItems = manualQueue.filter((q) => q.status !== 'pending');
  const displayed = tab === 'pending' ? pendingItems : resolvedItems;

  const searchResultsByItem = useMemo(() => {
    const map = new Map<string, Medicine[]>();
    for (const item of pendingItems) {
      const q = (manualSearch[item.id] || '').trim().toLowerCase();
      if (q.length < 2) continue;
      map.set(
        item.id,
        medicines
          .filter(
            (m) =>
              m.genericName.toLowerCase().includes(q) ||
              m.commonBrands.some((b) => b.toLowerCase().includes(q))
          )
          .slice(0, 5)
      );
    }
    return map;
  }, [pendingItems, manualSearch, medicines]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manual Review Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Low-confidence or unrecognized medicine names are held here so MedSafe never guesses.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={tab === 'pending' ? 'primary' : 'outline'}
            onClick={() => setTab('pending')}
          >
            Pending ({pendingItems.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'resolved' ? 'primary' : 'outline'}
            onClick={() => setTab('resolved')}
          >
            Resolved ({resolvedItems.length})
          </Button>
        </div>
      </div>

      {displayed.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <ClipboardCheck className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              {tab === 'pending' ? 'No uncertain matches awaiting review' : 'No resolved items yet'}
            </h2>
            <p className="text-xs text-slate-500">
              {tab === 'pending'
                ? 'When a check encounters an unrecognizable drug name (e.g., Xyzalith-99 in the sample patient), it appears here with top candidate suggestions.'
                : 'Confirmed and rejected items will appear in this audit log.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {displayed.map((item) => {
            const customHits = searchResultsByItem.get(item.id) || [];
            return (
              <Card key={item.id}>
                <CardHeader className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-medical-700">
                      {item.reportId}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      Entered: "{item.originalInput}"
                    </span>
                    <Badge className="bg-amber-100 text-amber-900">
                      Best auto-score: {item.confidence}%
                    </Badge>
                    {item.status === 'confirmed' && (
                      <Badge className="bg-emerald-100 text-emerald-800">
                        Confirmed → {item.resolvedMedicineName}
                      </Badge>
                    )}
                    {item.status === 'rejected' && (
                      <Badge className="bg-slate-200 text-slate-700">Rejected</Badge>
                    )}
                  </div>
                  <Link
                    to={`/report/${item.reportId}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-medical-700 hover:underline"
                  >
                    Open Report
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="text-xs text-slate-600">
                    Patient: <strong className="text-slate-800">{item.patientLabel}</strong> · Normalized token:{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                      {item.normalizedInput || 'empty'}
                    </code>
                  </div>

                  {item.status === 'pending' ? (
                    <div className="space-y-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Top 3 Candidate Suggestions
                        </p>
                        {item.candidates.length === 0 ? (
                          <p className="mt-1.5 text-xs text-slate-500">
                            No close candidates found in medicines.csv. Use manual lookup below or reject.
                          </p>
                        ) : (
                          <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                            {item.candidates.map((cand) => (
                              <div
                                key={cand.medicine.id}
                                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-semibold text-slate-900">
                                      {cand.medicine.genericName}
                                    </span>
                                    <span className="rounded bg-white px-2 py-0.5 text-xs font-bold text-slate-700 border border-slate-200">
                                      {cand.confidence}%
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-slate-600">
                                    {cand.medicine.drugClass}
                                  </p>
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    Matched via {cand.matchedVia}: "{cand.matchedTerm}"
                                  </p>
                                </div>

                                {isDoctor && (
                                  <Button
                                    size="sm"
                                    className="mt-3 w-full"
                                    onClick={() =>
                                      resolveManualReviewItem(
                                        item.id,
                                        'confirmed',
                                        cand.medicine,
                                        user.name,
                                        engineContext
                                      )
                                    }
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    Confirm Match
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {isDoctor && (
                        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-end sm:justify-between">
                          <div className="flex-1 max-w-md space-y-1.5">
                            <label
                              htmlFor={`lookup-${item.id}`}
                              className="block text-xs font-semibold text-slate-700"
                            >
                              Or search medicines.csv manually
                            </label>
                            <div className="relative">
                              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                              <Input
                                id={`lookup-${item.id}`}
                                value={manualSearch[item.id] || ''}
                                onChange={(e) =>
                                  setManualSearch((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                placeholder="Type generic or brand name..."
                                className="pl-9"
                              />
                            </div>
                            {customHits.length > 0 && (
                              <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                                {customHits.map((med) => (
                                  <div
                                    key={med.id}
                                    className="flex items-center justify-between px-3 py-2 text-xs"
                                  >
                                    <span>
                                      <strong>{med.genericName}</strong> ({med.drugClass})
                                    </span>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        resolveManualReviewItem(
                                          item.id,
                                          'confirmed',
                                          med,
                                          user.name,
                                          engineContext
                                        )
                                      }
                                    >
                                      Confirm
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              resolveManualReviewItem(
                                item.id,
                                'rejected',
                                null,
                                user.name,
                                engineContext
                              )
                            }
                            className="text-red-700 hover:bg-red-50"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject & Keep Excluded
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>
                        Resolved as <strong className="capitalize">{item.status}</strong>
                        {item.resolvedMedicineName ? ` (${item.resolvedMedicineName})` : ''} by{' '}
                        {item.resolvedBy} on {item.resolvedAt ? new Date(item.resolvedAt).toLocaleString() : ''}.
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
