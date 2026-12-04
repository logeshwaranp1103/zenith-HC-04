import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD } from './matcher';
import { normalizeMedicineName } from './normalizer';
import { createEngineContext, runSafetyCheck } from './safetyEngine';
import type {
  EvaluationMetrics,
  HiddenLabel,
  InteractionRule,
  IssueType,
  Medicine,
  MissedNearMissItem,
  NearMissCase,
  PatientRecord,
  Severity,
} from './types';

function makeIssueSignature(issueType: string, medicines: string[]): string {
  const normType = issueType.toLowerCase().includes('inter')
    ? 'interaction'
    : issueType.toLowerCase().includes('dup')
    ? 'duplicate'
    : issueType.toLowerCase().includes('renal')
    ? 'renal'
    : 'contra';
  const sortedMeds = medicines
    .map((m) => normalizeMedicineName(m))
    .filter(Boolean)
    .sort()
    .join('+');
  return `${normType}::${sortedMeds}`;
}

function isSerious(sev: Severity): boolean {
  return sev === 'Critical' || sev === 'High';
}

export function evaluateDataset(
  patients: PatientRecord[],
  hiddenLabels: HiddenLabel[],
  nearMisses: NearMissCase[],
  medicines: Medicine[],
  interactions: InteractionRule[],
  onProgress?: (processed: number, total: number) => void,
  confidenceThreshold = AUTO_ACCEPT_CONFIDENCE_THRESHOLD
): EvaluationMetrics {
  const start = performance.now();
  const ctx = createEngineContext(medicines, interactions);

  const labelsByPatient = new Map<string, HiddenLabel[]>();
  for (const label of hiddenLabels) {
    labelsByPatient.set(label.patientId, [...(labelsByPatient.get(label.patientId) || []), label]);
  }

  const nearMissMap = new Map<string, NearMissCase>();
  for (const nm of nearMisses) {
    nearMissMap.set(nm.patientId, nm);
  }
  const nearMissIds = new Set(nearMissMap.keys());
  if (nearMissIds.size === 0) {
    for (const p of patients) {
      if (p.isNearMiss) nearMissIds.add(p.patientId);
    }
  }

  let totalTokens = 0;
  let matchedTokens = 0;
  let manualReviewTokens = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let nearMissDetected = 0;
  let lowSeverityCount = 0;
  const missedNearMisses: MissedNearMissItem[] = [];

  const sevCounts: Record<Severity, number> = {
    Critical: 0,
    High: 0,
    Moderate: 0,
    Low: 0,
  };

  const typeCounts: Record<IssueType, number> = {
    'Drug Interaction': 0,
    'Duplicate Therapy': 0,
    'Renal Dose Concern': 0,
    Contraindication: 0,
  };

  const total = patients.length;
  const BATCH = 100;

  for (let i = 0; i < total; i++) {
    const patient = patients[i];
    const report = runSafetyCheck(patient, ctx, 'Evaluator', confidenceThreshold);

    for (const m of report.matches) {
      totalTokens++;
      if (m.status === 'auto_accepted' && m.matchedMedicine !== null) {
        matchedTokens++;
      } else {
        manualReviewTokens++;
      }
    }

    for (const alert of report.alerts) {
      sevCounts[alert.severity]++;
      typeCounts[alert.issueType]++;
      if (alert.severity === 'Low') lowSeverityCount++;
    }

    const expectedSerious = new Set<string>();
    const pLabels = labelsByPatient.get(patient.patientId) || [];
    for (const lbl of pLabels) {
      if (isSerious(lbl.severity)) {
        expectedSerious.add(makeIssueSignature(lbl.issueType, lbl.medicinesInvolved));
      }
    }

    const predictedSerious = new Set<string>();
    for (const alert of report.alerts) {
      if (isSerious(alert.severity)) {
        predictedSerious.add(makeIssueSignature(alert.issueType, alert.medicinesInvolved));
      }
    }

    for (const sig of predictedSerious) {
      if (expectedSerious.has(sig)) tp++;
      else fp++;
    }
    for (const sig of expectedSerious) {
      if (!predictedSerious.has(sig)) fn++;
    }
    if (expectedSerious.size === 0 && predictedSerious.size === 0) {
      tn++;
    }

    if (nearMissIds.has(patient.patientId)) {
      const hasMatch = Array.from(expectedSerious).some((sig) => predictedSerious.has(sig));
      const caught =
        hasMatch || (expectedSerious.size === 0 && report.alerts.some((a) => isSerious(a.severity)));

      if (caught) {
        nearMissDetected++;
      } else {
        const nm = nearMissMap.get(patient.patientId);
        const heldMeds = report.matches
          .filter((m) => m.status === 'needs_manual_review')
          .map((m) => `${m.originalInput} (${m.confidence}%)`);
        const reasonMissed =
          heldMeds.length > 0
            ? `Held for manual review below ${confidenceThreshold}% threshold: ${heldMeds.join(', ')}`
            : 'Matched medicines did not trigger the expected serious rule at current threshold';

        missedNearMisses.push({
          patientId: patient.patientId,
          caseTitle: nm?.caseTitle || `Near-miss ${patient.patientId}`,
          category: nm?.category || 'Near Miss',
          expectedIssueType: nm?.expectedIssueType || 'Serious Issue',
          expectedSeverity: nm?.expectedSeverity || 'High',
          expectedMedicines: nm?.expectedMedicines || [],
          enteredMedicines: patient.medicines,
          reasonMissed,
        });
      }
    }

    if (onProgress && ((i + 1) % BATCH === 0 || i + 1 === total)) {
      onProgress(i + 1, total);
    }
  }

  const nearMissCount = nearMissIds.size;
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 100;
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 100;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    confidenceThreshold,
    totalPatients: total,
    nearMissCount,
    matchingAccuracyPct: totalTokens > 0 ? Number(((matchedTokens / totalTokens) * 100).toFixed(1)) : 0,
    matchedTokens,
    manualReviewTokens,
    manualReviewPct: totalTokens > 0 ? Number(((manualReviewTokens / totalTokens) * 100).toFixed(1)) : 0,
    totalTokens,
    seriousIssuePrecisionPct: Number(precision.toFixed(1)),
    seriousIssueRecallPct: Number(recall.toFixed(1)),
    seriousIssueF1Pct: Number(f1.toFixed(1)),
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    trueNegatives: tn,
    nearMissRecallPct: nearMissCount > 0 ? Number(((nearMissDetected / nearMissCount) * 100).toFixed(1)) : 0,
    nearMissDetected,
    missedNearMisses,
    avgLowSeverityAlertsPerPatient: total > 0 ? Number((lowSeverityCount / total).toFixed(3)) : 0,
    severityDistribution: (['Critical', 'High', 'Moderate', 'Low'] as Severity[]).map((severity) => ({
      severity,
      count: sevCounts[severity],
    })),
    issueTypeDistribution: (
      ['Drug Interaction', 'Duplicate Therapy', 'Renal Dose Concern', 'Contraindication'] as IssueType[]
    ).map((issueType) => ({
      issueType,
      count: typeCounts[issueType],
    })),
    durationMs: Math.round(performance.now() - start),
  };
}
