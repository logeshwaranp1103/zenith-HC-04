export type Severity = 'Critical' | 'High' | 'Moderate' | 'Low';

export type IssueType =
  | 'Drug Interaction'
  | 'Duplicate Therapy'
  | 'Renal Dose Concern'
  | 'Contraindication';

export type PregnancyStatus = 'Not Pregnant' | 'Pregnant' | 'Unknown' | 'Not Applicable';

export interface Medicine {
  id: string;
  genericName: string;
  drugClass: string;
  therapeuticPurpose: string;
  commonBrands: string[];
  renalAdjustmentFlag: boolean;
  renalEgfrThreshold: number | null;
  pregnancyCategory: string;
  contraindicatedDiagnoses: string[];
  warningDiagnoses: string[];
}

export interface InteractionRule {
  medicineA: string;
  medicineB: string;
  severity: Severity;
  mechanism: string;
  clinicalEffect: string;
  recommendedAction: string;
}

export interface MedicineSourceMeta {
  prescriber?: string;
  hospital?: string;
}

export interface PatientInput {
  patientId?: string;
  age: number | null;
  weightKg: number | null;
  egfr: number | null;
  pregnancyStatus: PregnancyStatus;
  diagnoses: string[];
  medicines: string[];
  medicineSources?: MedicineSourceMeta[];
}

export interface PatientRecord extends PatientInput {
  patientId: string;
  isNearMiss: boolean;
}

export interface HiddenLabel {
  patientId: string;
  issueType: string;
  severity: Severity;
  medicinesInvolved: string[];
  description: string;
}

export interface NearMissCase {
  patientId: string;
  caseTitle: string;
  category: string;
  notes: string;
  expectedIssueType: string;
  expectedSeverity: Severity;
  expectedMedicines: string[];
}

export interface MatchCandidate {
  medicine: Medicine;
  matchedVia: 'generic' | 'brand';
  matchedTerm: string;
  confidence: number; // 0 - 100
}

export type MatchStatus = 'auto_accepted' | 'needs_manual_review' | 'manual_confirmed' | 'manual_rejected';

export interface MedicineMatchResult {
  id: string;
  originalInput: string;
  normalizedInput: string;
  status: MatchStatus;
  confidence: number;
  matchedMedicine: Medicine | null;
  matchedVia: 'generic' | 'brand' | 'fuzzy_generic' | 'fuzzy_brand' | 'manual' | 'unmatched';
  candidates: MatchCandidate[];
  prescriber?: string;
  hospital?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export type FindingConfidence = 'High' | 'Moderate' | 'Low';

export interface AlertEvidence {
  sourceFile: 'interactions.csv' | 'medicines.csv';
  ruleSummary: string;
  rawFields: Record<string, string>;
}

export interface SafetyAlert {
  id: string;
  issueType: IssueType;
  severity: Severity;
  medicinesInvolved: string[];
  explanation: string;
  suggestedAction: string;
  matchingConfidence: number; // min confidence of involved matched medicines
  findingConfidence: FindingConfidence;
  limitations: string;
  crossPrescriberNote?: string;
  evidence?: AlertEvidence;
}

export interface DeprescribingSuggestion {
  id: string;
  medicines: string[];
  basis: 'Duplicate Therapy' | 'Renal Dose Concern' | 'Contraindication';
  reasoning: string;
  clinicianReviewLabel: string;
}

export interface CoverageSummary {
  totalSubmittedMedicines: number;
  checkedMedicinesCount: number;
  uncheckedMedicinesCount: number;
  checkedMedicines: string[];
  uncheckedMedicines: string[];
  checkedDomains: string[];
  notCheckedNotes: string[];
}

export type AlertDecisionAction = 'acknowledged' | 'dismissed' | 'flagged';

export interface AlertDecision {
  alertId: string;
  action: AlertDecisionAction;
  reason?: string;
  decidedBy: string;
  decidedAt: string;
}

export interface SafetyReport {
  id: string;
  createdAt: string;
  createdBy: string;
  patient: PatientInput;
  matches: MedicineMatchResult[];
  alerts: SafetyAlert[];
  deprescribingSuggestions?: DeprescribingSuggestion[];
  coverage: CoverageSummary;
  emptyMessage: string | null; // Exactly "No issue was identified in the information checked." when alerts.length === 0
  decisions: Record<string, AlertDecision>;
  disclaimer: string;
}

export interface MissedNearMissItem {
  patientId: string;
  caseTitle: string;
  category: string;
  expectedIssueType: string;
  expectedSeverity: Severity;
  expectedMedicines: string[];
  enteredMedicines: string[];
  reasonMissed: string;
}

export interface EvaluationMetrics {
  confidenceThreshold: number;
  totalPatients: number;
  nearMissCount: number;
  matchingAccuracyPct: number;
  matchedTokens: number;
  manualReviewTokens: number;
  manualReviewPct: number;
  totalTokens: number;
  seriousIssuePrecisionPct: number;
  seriousIssueRecallPct: number;
  seriousIssueF1Pct: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  nearMissRecallPct: number;
  nearMissDetected: number;
  missedNearMisses: MissedNearMissItem[];
  avgLowSeverityAlertsPerPatient: number;
  severityDistribution: Array<{ severity: Severity; count: number }>;
  issueTypeDistribution: Array<{ issueType: IssueType; count: number }>;
  durationMs: number;
}

export interface DatasetBundle {
  medicines: Medicine[];
  interactions: InteractionRule[];
  patients: PatientRecord[];
  hiddenLabels: HiddenLabel[];
  nearMisses: NearMissCase[];
}
