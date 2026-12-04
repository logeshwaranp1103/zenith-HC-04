import { normalizeClinicalTerm, normalizeMedicineName } from './normalizer';
import type {
  DeprescribingSuggestion,
  FindingConfidence,
  InteractionRule,
  MedicineMatchResult,
  PatientInput,
  SafetyAlert,
} from './types';

interface ConfirmedEntry {
  match: MedicineMatchResult;
  genericKey: string;
}

function getConfirmedEntries(matches: MedicineMatchResult[]): ConfirmedEntry[] {
  return matches
    .filter(
      (m) =>
        (m.status === 'auto_accepted' || m.status === 'manual_confirmed') &&
        m.matchedMedicine !== null
    )
    .map((m) => ({
      match: m,
      genericKey: normalizeMedicineName(m.matchedMedicine!.genericName),
    }));
}

function deriveFindingConfidence(minMatchConfidence: number): FindingConfidence {
  if (minMatchConfidence >= 95) return 'High';
  if (minMatchConfidence >= 85) return 'Moderate';
  return 'Low';
}

function formatPrescriberSource(match: MedicineMatchResult): string | null {
  const p = match.prescriber?.trim();
  const h = match.hospital?.trim();
  if (p && h) return `${p} (${h})`;
  if (p) return p;
  if (h) return h;
  return null;
}

function buildCrossPrescriberNote(entries: ConfirmedEntry[]): string | undefined {
  const sources = entries
    .map((e) => ({
      med: e.match.matchedMedicine?.genericName || e.match.originalInput,
      label: formatPrescriberSource(e.match),
      prescriber: e.match.prescriber?.trim().toLowerCase() || '',
      hospital: e.match.hospital?.trim().toLowerCase() || '',
    }))
    .filter((s) => Boolean(s.label));

  if (sources.length < 2) return undefined;

  const distinctKeys = new Set(
    sources.map((s) => `${s.prescriber}|||${s.hospital}`)
  );
  if (distinctKeys.size < 2) return undefined;

  const details = sources.map((s) => `${s.med}: ${s.label}`).join(' · ');
  return `These medicines come from different prescribers (${details}).`;
}

export function buildInteractionLookup(
  interactions: InteractionRule[]
): Map<string, InteractionRule> {
  const map = new Map<string, InteractionRule>();
  for (const rule of interactions) {
    const a = normalizeMedicineName(rule.medicineA);
    const b = normalizeMedicineName(rule.medicineB);
    if (!a || !b || a === b) continue;
    const key = a < b ? `${a}|||${b}` : `${b}|||${a}`;
    if (!map.has(key)) {
      map.set(key, rule);
    }
  }
  return map;
}

/**
 * 1. Drug Interaction check: every unique pair of confirmed medicines against interactions.csv
 */
export function checkInteractions(
  matches: MedicineMatchResult[],
  interactionLookup: Map<string, InteractionRule>
): SafetyAlert[] {
  const confirmed = getConfirmedEntries(matches);
  const alerts: SafetyAlert[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < confirmed.length; i++) {
    for (let j = i + 1; j < confirmed.length; j++) {
      const a = confirmed[i];
      const b = confirmed[j];
      if (a.genericKey === b.genericKey) continue;

      const pairKey =
        a.genericKey < b.genericKey
          ? `${a.genericKey}|||${b.genericKey}`
          : `${b.genericKey}|||${a.genericKey}`;

      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const rule = interactionLookup.get(pairKey);
      if (!rule) continue;

      const minConf = Math.min(a.match.confidence, b.match.confidence);
      const medAName = a.match.matchedMedicine!.genericName;
      const medBName = b.match.matchedMedicine!.genericName;

      alerts.push({
        id: `int-${pairKey}`,
        issueType: 'Drug Interaction',
        severity: rule.severity,
        medicinesInvolved: [medAName, medBName],
        explanation: `${rule.clinicalEffect}. Mechanism: ${rule.mechanism}.`,
        suggestedAction: rule.recommendedAction,
        matchingConfidence: minConf,
        findingConfidence: deriveFindingConfidence(minConf),
        limitations:
          'Based strictly on interaction pairs in the loaded dataset. Dose, timing, and patient lab trends (e.g., INR, electrolytes) were not evaluated.',
        crossPrescriberNote: buildCrossPrescriberNote([a, b]),
        evidence: {
          sourceFile: 'interactions.csv',
          ruleSummary: `Pair rule: ${rule.medicineA} + ${rule.medicineB} (${rule.severity})`,
          rawFields: {
            medicine_a: rule.medicineA,
            medicine_b: rule.medicineB,
            severity: rule.severity,
            mechanism: rule.mechanism,
            clinical_effect: rule.clinicalEffect,
          },
        },
      });
    }
  }

  return alerts;
}

/**
 * 2. Duplicate / Overlapping Therapy check
 */
export function checkDuplicateTherapy(matches: MedicineMatchResult[]): SafetyAlert[] {
  const confirmed = getConfirmedEntries(matches);
  const alerts: SafetyAlert[] = [];

  const byGeneric = new Map<string, ConfirmedEntry[]>();
  for (const entry of confirmed) {
    byGeneric.set(entry.genericKey, [...(byGeneric.get(entry.genericKey) || []), entry]);
  }

  for (const [gKey, entries] of byGeneric.entries()) {
    if (entries.length > 1) {
      const med = entries[0].match.matchedMedicine!;
      const genericName = med.genericName;
      const inputs = entries.map((e) => e.match.originalInput).join(' and ');
      const minConf = Math.min(...entries.map((e) => e.match.confidence));
      alerts.push({
        id: `dup-ingredient-${gKey}`,
        issueType: 'Duplicate Therapy',
        severity: 'Critical',
        medicinesInvolved: [genericName],
        explanation: `Duplicate active ingredient detected: "${inputs}" both resolve to ${genericName}.`,
        suggestedAction:
          'Verify whether duplicate entries represent intentional split dosing or unintentional double prescribing across clinics, and reconcile to a single active order.',
        matchingConfidence: minConf,
        findingConfidence: deriveFindingConfidence(minConf),
        limitations:
          'Strength and dosing frequency were not compared; confirm whether separate entries reflect intended morning/evening dosing.',
        crossPrescriberNote: buildCrossPrescriberNote(entries),
        evidence: {
          sourceFile: 'medicines.csv',
          ruleSummary: `Multiple submitted entries resolved to ${med.id} (${genericName})`,
          rawFields: {
            medicine_id: med.id,
            generic_name: med.genericName,
            drug_class: med.drugClass,
            entered_variants: inputs,
          },
        },
      });
    }
  }

  const uniqueConfirmed = Array.from(byGeneric.values()).map((arr) => arr[0]);

  const byClass = new Map<string, ConfirmedEntry[]>();
  for (const entry of uniqueConfirmed) {
    const cls = entry.match.matchedMedicine!.drugClass.trim();
    if (!cls || cls.toLowerCase() === 'unspecified class') continue;
    const normCls = normalizeClinicalTerm(cls);
    byClass.set(normCls, [...(byClass.get(normCls) || []), entry]);
  }

  const flaggedPairKeys = new Set<string>();

  for (const [normCls, entries] of byClass.entries()) {
    if (entries.length > 1) {
      const displayClass = entries[0].match.matchedMedicine!.drugClass;
      const names = entries.map((e) => e.match.matchedMedicine!.genericName);
      const minConf = Math.min(...entries.map((e) => e.match.confidence));

      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const k = [entries[i].genericKey, entries[j].genericKey].sort().join('|||');
          flaggedPairKeys.add(k);
        }
      }

      alerts.push({
        id: `dup-class-${normCls}`,
        issueType: 'Duplicate Therapy',
        severity: 'High',
        medicinesInvolved: names,
        explanation: `${names.join(' and ')} belong to the same therapeutic class (${displayClass}), creating additive toxicity risk without clear added benefit.`,
        suggestedAction:
          'Review whether both agents in the same class are clinically intended or if one was started without discontinuing an older prescription.',
        matchingConfidence: minConf,
        findingConfidence: deriveFindingConfidence(minConf),
        limitations:
          'Some combination regimens intentionally pair agents (e.g., short-term overlap during cross-titration); clinical timeline is not available in the medicine list.',
        crossPrescriberNote: buildCrossPrescriberNote(entries),
        evidence: {
          sourceFile: 'medicines.csv',
          ruleSummary: `Shared drug_class "${displayClass}" across ${names.join(', ')}`,
          rawFields: {
            drug_class: displayClass,
            matched_medicines: entries
              .map((e) => `${e.match.matchedMedicine!.id}:${e.match.matchedMedicine!.genericName}`)
              .join('; '),
          },
        },
      });
    }
  }

  const byPurpose = new Map<string, ConfirmedEntry[]>();
  for (const entry of uniqueConfirmed) {
    const purpose = entry.match.matchedMedicine!.therapeuticPurpose.trim();
    if (!purpose) continue;
    const normPurpose = normalizeClinicalTerm(purpose);
    byPurpose.set(normPurpose, [...(byPurpose.get(normPurpose) || []), entry]);
  }

  for (const [normPurpose, entries] of byPurpose.entries()) {
    if (entries.length <= 1) continue;
    const unflaggedPairs: ConfirmedEntry[] = [];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const k = [entries[i].genericKey, entries[j].genericKey].sort().join('|||');
        if (!flaggedPairKeys.has(k)) {
          if (!unflaggedPairs.includes(entries[i])) unflaggedPairs.push(entries[i]);
          if (!unflaggedPairs.includes(entries[j])) unflaggedPairs.push(entries[j]);
        }
      }
    }
    if (unflaggedPairs.length > 1) {
      const displayPurpose = entries[0].match.matchedMedicine!.therapeuticPurpose;
      const names = unflaggedPairs.map((e) => e.match.matchedMedicine!.genericName);
      const minConf = Math.min(...unflaggedPairs.map((e) => e.match.confidence));
      alerts.push({
        id: `dup-purpose-${normPurpose}`,
        issueType: 'Duplicate Therapy',
        severity: 'Moderate',
        medicinesInvolved: names,
        explanation: `${names.join(' and ')} share an overlapping therapeutic purpose (${displayPurpose}).`,
        suggestedAction:
          'Confirm whether combination therapy is intentional (e.g., dual blood-pressure control) or represents redundant prescribing.',
        matchingConfidence: minConf,
        findingConfidence: deriveFindingConfidence(minConf),
        limitations:
          'Therapeutic purpose matching identifies overlapping goals across distinct classes; synergistic multi-drug regimens may be clinically appropriate.',
        crossPrescriberNote: buildCrossPrescriberNote(unflaggedPairs),
        evidence: {
          sourceFile: 'medicines.csv',
          ruleSummary: `Shared therapeutic_purpose "${displayPurpose}"`,
          rawFields: {
            therapeutic_purpose: displayPurpose,
            matched_medicines: unflaggedPairs
              .map((e) => `${e.match.matchedMedicine!.id}:${e.match.matchedMedicine!.genericName}`)
              .join('; '),
          },
        },
      });
    }
  }

  return alerts;
}

/**
 * 3. Renal Dose Concerns
 */
export function checkRenalConcerns(
  matches: MedicineMatchResult[],
  patient: PatientInput
): SafetyAlert[] {
  if (patient.egfr === null || !Number.isFinite(patient.egfr)) {
    return [];
  }

  const confirmed = getConfirmedEntries(matches);
  const alerts: SafetyAlert[] = [];
  const seenMed = new Set<string>();

  for (const entry of confirmed) {
    const med = entry.match.matchedMedicine!;
    if (!med.renalAdjustmentFlag) continue;
    if (seenMed.has(entry.genericKey)) continue;
    seenMed.add(entry.genericKey);

    const threshold = med.renalEgfrThreshold;

    if (threshold !== null && Number.isFinite(threshold)) {
      if (patient.egfr < threshold) {
        const severity = patient.egfr < 30 || patient.egfr <= threshold * 0.65 ? 'Critical' : 'High';
        alerts.push({
          id: `renal-${entry.genericKey}`,
          issueType: 'Renal Dose Concern',
          severity,
          medicinesInvolved: [med.genericName],
          explanation: `Patient eGFR is ${patient.egfr} mL/min/1.73m², which is below the dataset renal threshold (${threshold} mL/min/1.73m²) for ${med.genericName}.`,
          suggestedAction:
            'Review renal dosing guidance, consider dose reduction or holding/switching to a non-renally cleared alternative, and verify recent renal trend.',
          matchingConfidence: entry.match.confidence,
          findingConfidence: deriveFindingConfidence(entry.match.confidence),
          limitations:
            'Current dose strength and dialysis status are not checked; dataset supplies an eGFR threshold flag without granular dose-titration tables.',
          evidence: {
            sourceFile: 'medicines.csv',
            ruleSummary: `${med.genericName}: renal_adjustment_flag=true, renal_egfr_threshold=${threshold}`,
            rawFields: {
              medicine_id: med.id,
              generic_name: med.genericName,
              renal_adjustment_flag: 'true',
              renal_egfr_threshold: String(threshold),
              patient_egfr: String(patient.egfr),
            },
          },
        });
      }
    } else if (patient.egfr < 60) {
      alerts.push({
        id: `renal-review-${entry.genericKey}`,
        issueType: 'Renal Dose Concern',
        severity: 'Moderate',
        medicinesInvolved: [med.genericName],
        explanation: `${med.genericName} is flagged in the dataset as requiring renal adjustment, and patient eGFR is reduced (${patient.egfr} mL/min/1.73m²). No drug-specific eGFR threshold was provided in the dataset.`,
        suggestedAction:
          'Perform manual renal dose review against current prescribing references for the patient’s current eGFR.',
        matchingConfidence: entry.match.confidence,
        findingConfidence: 'Moderate',
        limitations:
          'No specific eGFR cutoff was supplied for this medicine in the loaded dataset; flagged for dose review without applying an assumed drug threshold.',
        evidence: {
          sourceFile: 'medicines.csv',
          ruleSummary: `${med.genericName}: renal_adjustment_flag=true (no cutoff specified in dataset)`,
          rawFields: {
            medicine_id: med.id,
            generic_name: med.genericName,
            renal_adjustment_flag: 'true',
            renal_egfr_threshold: 'Not specified in dataset',
            patient_egfr: String(patient.egfr),
          },
        },
      });
    }
  }

  return alerts;
}

/**
 * 4. Contraindications
 */
export function checkContraindications(
  matches: MedicineMatchResult[],
  patient: PatientInput
): SafetyAlert[] {
  const confirmed = getConfirmedEntries(matches);
  const alerts: SafetyAlert[] = [];
  const seenKeys = new Set<string>();

  const normDiagnoses = patient.diagnoses
    .map((d) => ({ raw: d, norm: normalizeClinicalTerm(d) }))
    .filter((d) => d.norm.length > 0);

  for (const entry of confirmed) {
    const med = entry.match.matchedMedicine!;
    const pregCat = med.pregnancyCategory.trim().toUpperCase();

    if (patient.pregnancyStatus === 'Pregnant') {
      const hasPregnancyTag = med.contraindicatedDiagnoses.some(
        (d) => normalizeClinicalTerm(d) === 'pregnancy'
      );
      if (pregCat === 'X' || pregCat === 'D' || hasPregnancyTag) {
        const key = `contra-preg-${entry.genericKey}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const isCatX = pregCat === 'X' || (hasPregnancyTag && pregCat !== 'D');
          alerts.push({
            id: key,
            issueType: 'Contraindication',
            severity: isCatX ? 'Critical' : 'High',
            medicinesInvolved: [med.genericName],
            explanation: `${med.genericName} carries Pregnancy Category ${med.pregnancyCategory || 'contraindication'} and is prescribed to a patient marked as Pregnant.`,
            suggestedAction: isCatX
              ? 'Discontinue or avoid use during pregnancy and consult obstetrics/prescriber immediately for a pregnancy-safe alternative.'
              : 'Evaluate fetal risk versus maternal clinical necessity urgently and transition to a safer alternative if feasible.',
            matchingConfidence: entry.match.confidence,
            findingConfidence: deriveFindingConfidence(entry.match.confidence),
            limitations:
              'Trimester/gestational age and prior specialist risk-benefit discussions are not captured.',
            evidence: {
              sourceFile: 'medicines.csv',
              ruleSummary: `${med.genericName}: pregnancy_category=${med.pregnancyCategory}`,
              rawFields: {
                medicine_id: med.id,
                generic_name: med.genericName,
                pregnancy_category: med.pregnancyCategory,
                patient_pregnancy_status: patient.pregnancyStatus,
              },
            },
          });
        }
      }
    }

    for (const contra of med.contraindicatedDiagnoses) {
      const normContra = normalizeClinicalTerm(contra);
      if (!normContra || normContra === 'pregnancy') continue;

      const matchedDiag = normDiagnoses.find(
        (d) => d.norm === normContra || d.norm.includes(normContra)
      );

      if (matchedDiag) {
        const key = `contra-diag-${entry.genericKey}-${normContra}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          alerts.push({
            id: key,
            issueType: 'Contraindication',
            severity: 'Critical',
            medicinesInvolved: [med.genericName],
            explanation: `${med.genericName} is listed in the dataset as contraindicated with "${contra}" (matched patient diagnosis: "${matchedDiag.raw}").`,
            suggestedAction:
              'Review indication immediately; hold or replace with an alternative medicine not contraindicated in this condition.',
            matchingConfidence: entry.match.confidence,
            findingConfidence: deriveFindingConfidence(entry.match.confidence),
            limitations:
              'Disease severity, acute vs. historical diagnosis status, and specialist overrides are not represented in the problem list.',
            evidence: {
              sourceFile: 'medicines.csv',
              ruleSummary: `${med.genericName}: contraindicated_diagnoses includes "${contra}"`,
              rawFields: {
                medicine_id: med.id,
                generic_name: med.genericName,
                contraindicated_diagnoses: med.contraindicatedDiagnoses.join('; '),
                matched_patient_diagnosis: matchedDiag.raw,
              },
            },
          });
        }
      }
    }

    for (const warn of med.warningDiagnoses) {
      const normWarn = normalizeClinicalTerm(warn);
      if (!normWarn) continue;

      const matchedDiag = normDiagnoses.find(
        (d) => d.norm === normWarn || d.norm.includes(normWarn)
      );

      if (matchedDiag) {
        const key = `warn-diag-${entry.genericKey}-${normWarn}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          alerts.push({
            id: key,
            issueType: 'Contraindication',
            severity: 'Moderate',
            medicinesInvolved: [med.genericName],
            explanation: `${med.genericName} carries a clinical precaution with "${warn}" (matched patient diagnosis: "${matchedDiag.raw}").`,
            suggestedAction:
              'Assess symptom control, monitor condition-specific parameters, and confirm risk-benefit remains favorable.',
            matchingConfidence: entry.match.confidence,
            findingConfidence: deriveFindingConfidence(minConfidence(entry)),
            limitations:
              'Precaution alerts depend on dataset diagnosis labels and do not reflect current symptom stability.',
            evidence: {
              sourceFile: 'medicines.csv',
              ruleSummary: `${med.genericName}: warning_diagnoses includes "${warn}"`,
              rawFields: {
                medicine_id: med.id,
                generic_name: med.genericName,
                warning_diagnoses: med.warningDiagnoses.join('; '),
                matched_patient_diagnosis: matchedDiag.raw,
              },
            },
          });
        }
      }
    }
  }

  return alerts;
}

function minConfidence(entry: ConfirmedEntry): number {
  return entry.match.confidence;
}

/**
 * Generates optional clinician-reviewed deprescribing considerations strictly from
 * detected dataset alerts (duplicate therapy, renal flags, critical contraindications).
 * Never invents external guidelines or unverified rules.
 */
export function generateDeprescribingSuggestions(
  alerts: SafetyAlert[]
): DeprescribingSuggestion[] {
  const suggestions: DeprescribingSuggestion[] = [];
  const seen = new Set<string>();
  const REVIEW_LABEL =
    'Clinician review required — confirm clinical indication before stopping or changing any medicine.';

  for (const alert of alerts) {
    if (alert.issueType === 'Duplicate Therapy' && !seen.has(`dep-${alert.id}`)) {
      seen.add(`dep-${alert.id}`);
      suggestions.push({
        id: `dep-${alert.id}`,
        medicines: alert.medicinesInvolved,
        basis: 'Duplicate Therapy',
        reasoning: `Dataset flags overlapping therapy (${alert.evidence?.ruleSummary || alert.explanation}). Reconciling to a single agent removes redundant exposure.`,
        clinicianReviewLabel: REVIEW_LABEL,
      });
    } else if (
      alert.issueType === 'Renal Dose Concern' &&
      alert.severity === 'Critical' &&
      !seen.has(`dep-${alert.id}`)
    ) {
      seen.add(`dep-${alert.id}`);
      suggestions.push({
        id: `dep-${alert.id}`,
        medicines: alert.medicinesInvolved,
        basis: 'Renal Dose Concern',
        reasoning: `Patient eGFR falls below the dataset cutoff (${alert.evidence?.rawFields.renal_egfr_threshold || 'threshold'}). Consider holding or substituting with clinician oversight.`,
        clinicianReviewLabel: REVIEW_LABEL,
      });
    } else if (
      alert.issueType === 'Contraindication' &&
      alert.severity === 'Critical' &&
      !seen.has(`dep-${alert.id}`)
    ) {
      seen.add(`dep-${alert.id}`);
      suggestions.push({
        id: `dep-${alert.id}`,
        medicines: alert.medicinesInvolved,
        basis: 'Contraindication',
        reasoning: `Dataset records a direct contraindication (${alert.evidence?.ruleSummary || alert.explanation}). Consider discontinuing if a safer alternative is appropriate.`,
        clinicianReviewLabel: REVIEW_LABEL,
      });
    }
  }

  return suggestions;
}
