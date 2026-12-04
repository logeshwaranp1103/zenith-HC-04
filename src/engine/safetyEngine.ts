import {
  buildInteractionLookup,
  checkContraindications,
  checkDuplicateTherapy,
  checkInteractions,
  checkRenalConcerns,
  generateDeprescribingSuggestions,
} from './checks';
import {
  AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
  buildMedicineIndex,
  matchMedicineList,
  type MedicineIndex,
} from './matcher';
import type {
  CoverageSummary,
  InteractionRule,
  Medicine,
  MedicineMatchResult,
  PatientInput,
  SafetyAlert,
  SafetyReport,
  Severity,
} from './types';

export const MANDATORY_DISCLAIMER =
  'This application is designed only to support clinical review. A qualified clinician must make the final decision. It does not replace professional medical judgement.';

export const NO_ISSUES_EXACT_MESSAGE = 'No issue was identified in the information checked.';

const SEVERITY_ORDER: Record<Severity, number> = {
  Critical: 0,
  High: 1,
  Moderate: 2,
  Low: 3,
};

export function sortAlertsBySeverity(alerts: SafetyAlert[]): SafetyAlert[] {
  return [...alerts].sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.matchingConfidence - a.matchingConfidence;
  });
}

export function buildCoverageSummary(
  matches: MedicineMatchResult[],
  patient: PatientInput
): CoverageSummary {
  const checkedMeds = matches.filter(
    (m) =>
      (m.status === 'auto_accepted' || m.status === 'manual_confirmed') &&
      m.matchedMedicine !== null
  );
  const uncheckedMeds = matches.filter(
    (m) =>
      m.status !== 'auto_accepted' &&
      m.status !== 'manual_confirmed'
  );

  const checkedDomains: string[] = [];
  const notCheckedNotes: string[] = [];

  if (checkedMeds.length >= 2) {
    checkedDomains.push('Pairwise drug interactions');
    checkedDomains.push('Duplicate / overlapping therapy');
  } else {
    notCheckedNotes.push(
      'Fewer than 2 confirmed medicines were matched, so drug-drug interaction and duplicate therapy comparisons could not be completed.'
    );
  }

  if (patient.egfr !== null && Number.isFinite(patient.egfr)) {
    checkedDomains.push(`Renal dose check (eGFR ${patient.egfr} mL/min/1.73m²)`);
  } else {
    notCheckedNotes.push('eGFR was not provided, so renal dose concerns were NOT checked.');
  }

  if (patient.diagnoses.length > 0) {
    checkedDomains.push(`Diagnosis contraindications (${patient.diagnoses.length} conditions)`);
  } else {
    notCheckedNotes.push('No diagnoses were entered, so diagnosis contraindications were NOT checked.');
  }

  if (patient.pregnancyStatus === 'Pregnant' || patient.pregnancyStatus === 'Not Pregnant' || patient.pregnancyStatus === 'Not Applicable') {
    checkedDomains.push(`Pregnancy status (${patient.pregnancyStatus})`);
  } else {
    notCheckedNotes.push(
      'Pregnancy status is Unknown; teratogenic Category D/X medications could not be screened for pregnancy exposure.'
    );
  }

  if (uncheckedMeds.length > 0) {
    const noun = uncheckedMeds.length === 1 ? 'medicine' : 'medicines';
    notCheckedNotes.unshift(
      `${uncheckedMeds.length} ${noun} could not be matched with sufficient confidence and ${uncheckedMeds.length === 1 ? 'was' : 'were'} not checked (${uncheckedMeds.map((u) => `"${u.originalInput}"`).join(', ')}).`
    );
  }

  return {
    totalSubmittedMedicines: matches.length,
    checkedMedicinesCount: checkedMeds.length,
    uncheckedMedicinesCount: uncheckedMeds.length,
    checkedMedicines: checkedMeds.map((m) => m.matchedMedicine!.genericName),
    uncheckedMedicines: uncheckedMeds.map((m) => m.originalInput),
    checkedDomains,
    notCheckedNotes,
  };
}

export interface EngineContext {
  medicineIndex: MedicineIndex;
  interactionLookup: Map<string, InteractionRule>;
}

export function createEngineContext(
  medicines: Medicine[],
  interactions: InteractionRule[]
): EngineContext {
  return {
    medicineIndex: buildMedicineIndex(medicines),
    interactionLookup: buildInteractionLookup(interactions),
  };
}

/**
 * Runs all 4 safety checks against already-resolved matches (used both on initial report
 * and when a pharmacist resolves an item in the Manual Review Queue).
 */
export function evaluateMatches(
  patient: PatientInput,
  matches: MedicineMatchResult[],
  ctx: EngineContext,
  createdBy = 'Clinician',
  existingId?: string
): SafetyReport {
  const rawAlerts = [
    ...checkInteractions(matches, ctx.interactionLookup),
    ...checkDuplicateTherapy(matches),
    ...checkRenalConcerns(matches, patient),
    ...checkContraindications(matches, patient),
  ];

  const alerts = sortAlertsBySeverity(rawAlerts);
  const deprescribingSuggestions = generateDeprescribingSuggestions(alerts);
  const coverage = buildCoverageSummary(matches, patient);

  return {
    id: existingId || `CHK-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    createdBy,
    patient,
    matches,
    alerts,
    deprescribingSuggestions,
    coverage,
    emptyMessage: alerts.length === 0 ? NO_ISSUES_EXACT_MESSAGE : null,
    decisions: {},
    disclaimer: MANDATORY_DISCLAIMER,
  };
}

export function runSafetyCheck(
  patient: PatientInput,
  ctx: EngineContext,
  createdBy = 'Clinician',
  confidenceThreshold = AUTO_ACCEPT_CONFIDENCE_THRESHOLD
): SafetyReport {
  const matches = matchMedicineList(
    patient.medicines,
    ctx.medicineIndex,
    confidenceThreshold,
    patient.medicineSources
  );
  return evaluateMatches(patient, matches, ctx, createdBy);
}
