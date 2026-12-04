import { normalizeClinicalTerm, splitMultiValue } from './normalizer';
import type {
  HiddenLabel,
  InteractionRule,
  Medicine,
  NearMissCase,
  PatientRecord,
  PregnancyStatus,
  Severity,
} from './types';

export type DatasetKey = 'medicines' | 'interactions' | 'patients' | 'hiddenLabels' | 'nearMisses';

export interface ValidationResult<T> {
  rows: T[];
  rowCount: number;
  warnings: string[];
  error: string | null;
  detectedColumns: string[];
}

/**
 * Case-insensitive header lookup supporting multiple common organiser column aliases.
 */
function buildRowAccessor(rawRow: Record<string, unknown>) {
  const normalizedMap = new Map<string, unknown>();
  for (const [key, val] of Object.entries(rawRow)) {
    normalizedMap.set(normalizeClinicalTerm(key).replace(/\s+/g, '_'), val);
  }

  return function getField(aliases: string[]): string {
    for (const alias of aliases) {
      const k = normalizeClinicalTerm(alias).replace(/\s+/g, '_');
      if (normalizedMap.has(k)) {
        const val = normalizedMap.get(k);
        if (val !== undefined && val !== null) {
          return String(val).trim();
        }
      }
    }
    return '';
  };
}

function parseBool(val: string): boolean {
  const v = val.trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === '1' || v === 'y' || v === 'required';
}

function parseNumber(val: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function normalizeSeverity(raw: string): Severity {
  const v = raw.trim().toLowerCase();
  if (v.includes('crit') || v === 'major' || v === 'contraindicated' || v === 'severe') {
    return 'Critical';
  }
  if (v.includes('high') || v === 'significant') {
    return 'High';
  }
  if (v.includes('mod') || v === 'medium') {
    return 'Moderate';
  }
  return 'Low';
}

export function normalizePregnancyStatus(raw: string): PregnancyStatus {
  const v = raw.trim().toLowerCase();
  if (!v || v === 'unknown' || v === 'u') return 'Unknown';
  if (v === 'pregnant' || v === 'yes' || v === 'true' || v === 'y') return 'Pregnant';
  if (v === 'n/a' || v === 'na' || v === 'not applicable') return 'Not Applicable';
  return 'Not Pregnant';
}

function extractHeaders(rawRows: Record<string, unknown>[]): string[] {
  if (rawRows.length === 0) return [];
  return Object.keys(rawRows[0]).map((h) => h.trim()).filter(Boolean);
}

function hasAnyAlias(headers: string[], aliases: string[]): boolean {
  const normHeaders = new Set(headers.map((h) => normalizeClinicalTerm(h).replace(/\s+/g, '_')));
  return aliases.some((a) => normHeaders.has(normalizeClinicalTerm(a).replace(/\s+/g, '_')));
}

export function adaptMedicinesRows(rawRows: Record<string, unknown>[]): ValidationResult<Medicine> {
  const detectedColumns = extractHeaders(rawRows);
  if (rawRows.length === 0) {
    return { rows: [], rowCount: 0, warnings: [], error: 'medicines.csv has no rows.', detectedColumns };
  }

  const genericAliases = ['generic_name', 'generic', 'medicine_name', 'drug_name', 'name'];
  if (!hasAnyAlias(detectedColumns, genericAliases)) {
    return {
      rows: [],
      rowCount: 0,
      warnings: [],
      error: `Missing required medicine name column. Expected one of: ${genericAliases.join(', ')}`,
      detectedColumns,
    };
  }

  const rows: Medicine[] = [];
  const warnings: string[] = [];

  rawRows.forEach((raw, idx) => {
    const get = buildRowAccessor(raw);
    const genericName = get(genericAliases);
    if (!genericName) {
      warnings.push(`Row ${idx + 1}: skipped blank generic name.`);
      return;
    }

    rows.push({
      id: get(['medicine_id', 'id', 'med_id']) || `MED-${idx + 1}`,
      genericName,
      drugClass: get(['drug_class', 'class', 'therapeutic_class', 'category']) || 'Unspecified Class',
      therapeuticPurpose: get(['therapeutic_purpose', 'purpose', 'indication', 'therapeutic_use']) || '',
      commonBrands: splitMultiValue(get(['common_brands', 'brands', 'brand_names', 'brand'])),
      renalAdjustmentFlag: parseBool(get(['renal_adjustment_flag', 'renal_adjustment', 'renal_flag', 'renal_adjust'])),
      renalEgfrThreshold: parseNumber(get(['renal_egfr_threshold', 'egfr_threshold', 'renal_cutoff', 'egfr_cutoff'])),
      pregnancyCategory: get(['pregnancy_category', 'preg_category', 'pregnancy_cat']) || 'Unknown',
      contraindicatedDiagnoses: splitMultiValue(get(['contraindicated_diagnoses', 'contraindications', 'contra_diagnoses'])),
      warningDiagnoses: splitMultiValue(get(['warning_diagnoses', 'precautions', 'caution_diagnoses'])),
    });
  });

  return { rows, rowCount: rows.length, warnings: warnings.slice(0, 10), error: null, detectedColumns };
}

export function adaptInteractionsRows(rawRows: Record<string, unknown>[]): ValidationResult<InteractionRule> {
  const detectedColumns = extractHeaders(rawRows);
  if (rawRows.length === 0) {
    return { rows: [], rowCount: 0, warnings: [], error: 'interactions.csv has no rows.', detectedColumns };
  }

  const aAliases = ['medicine_a', 'drug_a', 'drug1', 'medicine_1', 'med_a', 'object_drug'];
  const bAliases = ['medicine_b', 'drug_b', 'drug2', 'medicine_2', 'med_b', 'precipitant_drug'];
  if (!hasAnyAlias(detectedColumns, aAliases) || !hasAnyAlias(detectedColumns, bAliases)) {
    return {
      rows: [],
      rowCount: 0,
      warnings: [],
      error: `Missing required interaction pair columns (e.g., medicine_a & medicine_b). Found: ${detectedColumns.join(', ')}`,
      detectedColumns,
    };
  }

  const rows: InteractionRule[] = [];
  const warnings: string[] = [];

  rawRows.forEach((raw, idx) => {
    const get = buildRowAccessor(raw);
    const medicineA = get(aAliases);
    const medicineB = get(bAliases);
    if (!medicineA || !medicineB) {
      warnings.push(`Row ${idx + 1}: missing medicine pair.`);
      return;
    }

    rows.push({
      medicineA,
      medicineB,
      severity: normalizeSeverity(get(['severity', 'level', 'risk_level', 'interaction_severity']) || 'Moderate'),
      mechanism: get(['mechanism', 'interaction_mechanism']) || 'Potential pharmacodynamic or pharmacokinetic interaction',
      clinicalEffect: get(['clinical_effect', 'effect', 'description', 'summary', 'reason']) || 'Clinically significant drug-drug interaction reported in dataset.',
      recommendedAction: get(['recommended_action', 'action', 'management', 'recommendation']) || 'Review combination and monitor patient closely or consider an alternative.',
    });
  });

  return { rows, rowCount: rows.length, warnings: warnings.slice(0, 10), error: null, detectedColumns };
}

export function adaptPatientsRows(rawRows: Record<string, unknown>[]): ValidationResult<PatientRecord> {
  const detectedColumns = extractHeaders(rawRows);
  if (rawRows.length === 0) {
    return { rows: [], rowCount: 0, warnings: [], error: 'patients.csv has no rows.', detectedColumns };
  }

  const idAliases = ['patient_id', 'id', 'subject_id'];
  const medsAliases = ['medicines', 'medicine_list', 'medications', 'drugs'];
  if (!hasAnyAlias(detectedColumns, idAliases) || !hasAnyAlias(detectedColumns, medsAliases)) {
    return {
      rows: [],
      rowCount: 0,
      warnings: [],
      error: `Missing required patient columns (patient_id and medicines). Found: ${detectedColumns.join(', ')}`,
      detectedColumns,
    };
  }

  const rows: PatientRecord[] = [];
  const warnings: string[] = [];

  rawRows.forEach((raw, idx) => {
    const get = buildRowAccessor(raw);
    const patientId = get(idAliases);
    if (!patientId) {
      warnings.push(`Row ${idx + 1}: missing patient_id.`);
      return;
    }

    rows.push({
      patientId,
      age: parseNumber(get(['age', 'age_years'])),
      weightKg: parseNumber(get(['weight_kg', 'weight', 'wt_kg'])),
      egfr: parseNumber(get(['egfr', 'e_gfr', 'renal_egfr'])),
      pregnancyStatus: normalizePregnancyStatus(get(['pregnancy_status', 'pregnant', 'pregnancy'])),
      diagnoses: splitMultiValue(get(['diagnoses', 'conditions', 'diagnosis'])),
      medicines: splitMultiValue(get(medsAliases)),
      isNearMiss: parseBool(get(['is_near_miss', 'near_miss'])),
    });
  });

  return { rows, rowCount: rows.length, warnings: warnings.slice(0, 10), error: null, detectedColumns };
}

export function adaptHiddenLabelsRows(rawRows: Record<string, unknown>[]): ValidationResult<HiddenLabel> {
  const detectedColumns = extractHeaders(rawRows);
  if (rawRows.length === 0) {
    return { rows: [], rowCount: 0, warnings: [], error: 'hidden_labels.csv has no rows.', detectedColumns };
  }

  const idAliases = ['patient_id', 'id'];
  if (!hasAnyAlias(detectedColumns, idAliases)) {
    return {
      rows: [],
      rowCount: 0,
      warnings: [],
      error: `Missing patient_id column in hidden_labels. Found: ${detectedColumns.join(', ')}`,
      detectedColumns,
    };
  }

  const rows: HiddenLabel[] = rawRows
    .map((raw) => {
      const get = buildRowAccessor(raw);
      const patientId = get(idAliases);
      if (!patientId) return null;
      return {
        patientId,
        issueType: get(['issue_type', 'type', 'category']) || 'Drug Interaction',
        severity: normalizeSeverity(get(['severity', 'level']) || 'High'),
        medicinesInvolved: splitMultiValue(get(['medicines_involved', 'medicines', 'drugs'])),
        description: get(['description', 'reason', 'details']) || '',
      };
    })
    .filter((r): r is HiddenLabel => r !== null);

  return { rows, rowCount: rows.length, warnings: [], error: null, detectedColumns };
}

export function adaptNearMissesRows(rawRows: Record<string, unknown>[]): ValidationResult<NearMissCase> {
  const detectedColumns = extractHeaders(rawRows);
  if (rawRows.length === 0) {
    return { rows: [], rowCount: 0, warnings: [], error: 'near_misses.csv has no rows.', detectedColumns };
  }

  const idAliases = ['patient_id', 'id'];
  if (!hasAnyAlias(detectedColumns, idAliases)) {
    return {
      rows: [],
      rowCount: 0,
      warnings: [],
      error: `Missing patient_id column in near_misses. Found: ${detectedColumns.join(', ')}`,
      detectedColumns,
    };
  }

  const rows: NearMissCase[] = rawRows
    .map((raw) => {
      const get = buildRowAccessor(raw);
      const patientId = get(idAliases);
      if (!patientId) return null;
      return {
        patientId,
        caseTitle: get(['case_title', 'title', 'name']) || `Near-miss ${patientId}`,
        category: get(['category', 'issue_type']) || 'Near Miss',
        notes: get(['notes', 'clinical_notes', 'description']) || '',
        expectedIssueType: get(['expected_issue_type', 'issue_type']) || 'Drug Interaction',
        expectedSeverity: normalizeSeverity(get(['expected_severity', 'severity']) || 'Critical'),
        expectedMedicines: splitMultiValue(get(['expected_medicines', 'medicines_involved', 'medicines'])),
      };
    })
    .filter((r): r is NearMissCase => r !== null);

  return { rows, rowCount: rows.length, warnings: [], error: null, detectedColumns };
}
