import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Button, Card, CardContent, CardHeader } from '@/components/ui';
import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD } from '@/engine/matcher';
import type { EvaluationMetrics } from '@/engine/types';
import type { WorkerRequest, WorkerResponse } from '@/engine/worker';
import { useDatasetStore } from '@/store/datasetStore';

const SEVERITY_CHART_COLORS: Record<string, string> = {
  Critical: '#dc2626',
  High: '#ea580c',
  Moderate: '#d97706',
  Low: '#64748b',
};

export function EvaluationDashboardPage() {
  const { patients, hiddenLabels, nearMisses, medicines, interactions, initialized } =
    useDatasetStore();

  const [confidenceThreshold, setConfidenceThreshold] = useState(AUTO_ACCEPT_CONFIDENCE_THRESHOLD);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0 });
  const [metrics, setMetrics] = useState<EvaluationMetrics | null>(null);
  const [error, setError] = useState('');
  const workerRef = useRef<Worker | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const runWorkerEvaluation = useCallback(
    (threshold: number) => {
      if (!initialized) return;
      workerRef.current?.terminate();
      setRunning(true);
      setError('');
      setProgress({ processed: 0, total: patients.length });

      const worker = new Worker(new URL('../engine/worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'progress') {
          setProgress({ processed: msg.processed, total: msg.total });
        } else if (msg.type === 'result') {
          setMetrics(msg.metrics);
          setRunning(false);
          worker.terminate();
        } else if (msg.type === 'error') {
          setError(msg.message);
          setRunning(false);
          worker.terminate();
        }
      };

      worker.onerror = (err) => {
        setError(err.message || 'Web Worker execution failed.');
        setRunning(false);
        worker.terminate();
      };

      const req: WorkerRequest = {
        type: 'run_evaluation',
        payload: {
          patients,
          hiddenLabels,
          nearMisses,
          medicines,
          interactions,
          confidenceThreshold: threshold,
        },
      };
      worker.postMessage(req);
    },
    [initialized, patients, hiddenLabels, nearMisses, medicines, interactions]
  );

  const handleThresholdChange = (val: number) => {
    setConfidenceThreshold(val);
    if (!metrics) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      runWorkerEvaluation(val);
    }, 280);
  };

  const pctProgress =
    progress.total > 0 ? Math.min(100, Math.round((progress.processed / progress.total) * 100)) : 0;

  const qualityChartData = metrics
    ? [
        { metric: 'Auto-Matched', pct: metrics.matchingAccuracyPct },
        { metric: 'Manual Queue', pct: metrics.manualReviewPct },
        { metric: 'Serious Precision', pct: metrics.seriousIssuePrecisionPct },
        { metric: 'Serious Recall', pct: metrics.seriousIssueRecallPct },
        { metric: 'Near-Miss Recall', pct: metrics.nearMissRecallPct },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Evaluation Dashboard
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Benchmarks the safety engine inside a Web Worker across{' '}
            {patients.length.toLocaleString()} patients against{' '}
            <code className="font-mono text-xs">hidden_labels.csv</code> and{' '}
            {nearMisses.length} seeded near-miss cases.
          </p>
        </div>

        <Button
          onClick={() => runWorkerEvaluation(confidenceThreshold)}
          disabled={!initialized || running}
          size="lg"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          {running ? 'Running in Web Worker...' : 'Run 5,000-Patient Evaluation'}
        </Button>
      </div>

      {/* Confidence Threshold Trade-off Slider */}
      <Card className="border-medical-200">
        <CardContent className="py-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-medical-600" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Name-Matching Confidence Cutoff: <span className="font-mono text-medical-700">{confidenceThreshold}%</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Adjust the threshold (default 85%) to observe the safety vs. manual-review volume trade-off live.
                </p>
              </div>
            </div>
            {confidenceThreshold !== AUTO_ACCEPT_CONFIDENCE_THRESHOLD && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleThresholdChange(AUTO_ACCEPT_CONFIDENCE_THRESHOLD)}
              >
                Reset to 85%
              </Button>
            )}
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs font-mono text-slate-500">65% (More auto)</span>
            <input
              type="range"
              min={65}
              max={99}
              step={1}
              value={confidenceThreshold}
              onChange={(e) => handleThresholdChange(Number(e.target.value))}
              aria-label="Confidence threshold slider"
              className="flex-1 accent-medical-600 cursor-pointer"
            />
            <span className="text-xs font-mono text-slate-500">99% (Stricter)</span>
          </div>
        </CardContent>
      </Card>

      {/* Progress Bar */}
      {(running || metrics) && (
        <Card>
          <CardContent className="py-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span className="flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-medical-600" aria-hidden="true" />
                {running
                  ? `Evaluating patients in background Web Worker: ${progress.processed.toLocaleString()} / ${progress.total.toLocaleString()}`
                  : `Completed ${metrics?.totalPatients.toLocaleString()} patients at ${metrics?.confidenceThreshold}% cutoff in ${metrics?.durationMs} ms`}
              </span>
              <span className="font-mono font-bold">{running ? `${pctProgress}%` : '100%'}</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={running ? pctProgress : 100}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full rounded-full bg-medical-600 transition-all duration-150"
                style={{ width: `${running ? pctProgress : 100}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!metrics && !running && (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <BarChart3 className="mx-auto h-10 w-10 text-medical-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Ready to run full benchmark
            </h2>
            <p className="mx-auto max-w-lg text-xs text-slate-600">
              Click &quot;Run 5,000-Patient Evaluation&quot; above to execute all four safety checks in a dedicated Web Worker without blocking the UI.
            </p>
          </CardContent>
        </Card>
      )}

      {metrics && (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Card>
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Matching Accuracy
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {metrics.matchingAccuracyPct}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.matchedTokens.toLocaleString()} / {metrics.totalTokens.toLocaleString()} auto-accepted
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-200 bg-amber-50/40">
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                  Manual Review Vol.
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-900">
                  {metrics.manualReviewPct}%
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  {metrics.manualReviewTokens.toLocaleString()} tokens queued
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Serious Precision
                </p>
                <p className="mt-1 text-2xl font-bold text-medical-700">
                  {metrics.seriousIssuePrecisionPct}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  TP: {metrics.truePositives} · FP: {metrics.falsePositives}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Serious Recall
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {metrics.seriousIssueRecallPct}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  F1: {metrics.seriousIssueF1Pct}% · FN: {metrics.falseNegatives}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Near-Miss Recall
                </p>
                <p className="mt-1 text-2xl font-bold text-orange-700">
                  {metrics.nearMissRecallPct}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.nearMissDetected} / {metrics.nearMissCount} seeded cases
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Alert Fatigue
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {metrics.avgLowSeverityAlertsPerPatient}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Avg low alerts / patient
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <h2 className="text-base font-semibold text-slate-900">
                  Accuracy, Manual Queue & Recall (%)
                </h2>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={qualityChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} unit="%" />
                    <Tooltip formatter={(v) => [`${v}%`, 'Rate']} />
                    <Bar dataKey="pct" fill="#0B5FA5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <h2 className="text-base font-semibold text-slate-900">
                  Detected Alerts by Severity
                </h2>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.severityDistribution}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="severity" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {metrics.severityDistribution.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_CHART_COLORS[entry.severity] || '#0B5FA5'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Confusion Matrix + Findings Breakdown */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <h2 className="text-base font-semibold text-slate-900">
                  Serious-Issue Confusion Matrix
                </h2>
                <p className="text-xs text-slate-500">
                  Critical &amp; High findings compared against <code className="font-mono">hidden_labels.csv</code>
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                      True Positive (TP)
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-900">
                      {metrics.truePositives.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-700">Serious issues caught</p>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                      False Positive (FP)
                    </p>
                    <p className="mt-1 text-2xl font-bold text-amber-900">
                      {metrics.falsePositives.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-800">Extra serious alerts</p>
                  </div>

                  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
                      False Negative (FN)
                    </p>
                    <p className="mt-1 text-2xl font-bold text-red-900">
                      {metrics.falseNegatives.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[11px] text-red-700">Missed / queued for review</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      True Negative (TN)
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {metrics.trueNegatives.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Clean patients verified</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <h2 className="text-base font-semibold text-slate-900">
                  Findings Breakdown by Check Domain
                </h2>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.issueTypeDistribution}
                    layout="vertical"
                    margin={{ top: 8, right: 24, left: 32, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="issueType"
                      width={145}
                      tick={{ fontSize: 12, fill: '#334155' }}
                    />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1D74BD" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Missed Near-Miss Analysis */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-600" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Missed Near-Miss Analysis ({metrics.missedNearMisses.length} of {metrics.nearMissCount})
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  Why certain seeded cases were not auto-flagged (safety vs. automation transparency)
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {metrics.missedNearMisses.length === 0 ? (
                <div className="px-6 py-8 text-center text-xs text-slate-600">
                  <p className="font-semibold text-emerald-800">
                    All {metrics.nearMissCount} seeded near-miss cases were detected at the {metrics.confidenceThreshold}% cutoff.
                  </p>
                  <p className="mt-1">
                    Try raising the confidence slider above (e.g., to 92%–98%) to inspect which typo-heavy near-miss cases intentionally drop into Manual Review rather than guessing.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Patient ID</th>
                        <th className="px-4 py-2.5 font-semibold">Case</th>
                        <th className="px-4 py-2.5 font-semibold">Expected Issue</th>
                        <th className="px-4 py-2.5 font-semibold">Entered Medicines</th>
                        <th className="px-4 py-2.5 font-semibold">Reason Missed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {metrics.missedNearMisses.slice(0, 50).map((item) => (
                        <tr key={item.patientId}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                            {item.patientId}
                          </td>
                          <td className="px-4 py-2.5 text-slate-800">{item.caseTitle}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <SeverityBadge severity={item.expectedSeverity} />
                              <span className="text-slate-700">{item.expectedIssueType}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {item.enteredMedicines.join(', ')}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-amber-900">
                            {item.reasonMissed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              <Activity className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Evaluation adheres strictly to loaded dataset rules. Unrecognized tokens are routed to manual review rather than guessed, which intentionally trades raw recall for clinical safety.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
