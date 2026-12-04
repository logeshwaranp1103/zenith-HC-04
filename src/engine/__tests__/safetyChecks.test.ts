import { describe, expect, it } from 'vitest';
import {
  createEngineContext,
  NO_ISSUES_EXACT_MESSAGE,
  runSafetyCheck,
} from '../safetyEngine';
import type { InteractionRule, Medicine, PatientInput } from '../types';

const TEST_MEDICINES: Medicine[] = [
  {
    id: 'M1',
    genericName: 'Warfarin',
    drugClass: 'Anticoagulant',
    therapeuticPurpose: 'Thromboembolism prophylaxis',
    commonBrands: ['Coumadin'],
    renalAdjustmentFlag: false,
    renalEgfrThreshold: null,
    pregnancyCategory: 'X',
    contraindicatedDiagnoses: ['Active Bleeding'],
    warningDiagnoses: [],
  },
  {
    id: 'M2',
    genericName: 'Ibuprofen',
    drugClass: 'NSAID',
    therapeuticPurpose: 'Pain and inflammation relief',
    commonBrands: ['Brufen'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: 30,
    pregnancyCategory: 'D',
    contraindicatedDiagnoses: ['Active Peptic Ulcer'],
    warningDiagnoses: [],
  },
  {
    id: 'M3',
    genericName: 'Naproxen',
    drugClass: 'NSAID',
    therapeuticPurpose: 'Pain and inflammation relief',
    commonBrands: ['Aleve'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: 30,
    pregnancyCategory: 'D',
    contraindicatedDiagnoses: ['Active Peptic Ulcer'],
    warningDiagnoses: [],
  },
  {
    id: 'M4',
    genericName: 'Metformin',
    drugClass: 'Biguanide',
    therapeuticPurpose: 'Glycemic control',
    commonBrands: ['Glucophage'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: 30,
    pregnancyCategory: 'B',
    contraindicatedDiagnoses: ['Metabolic Acidosis'],
    warningDiagnoses: [],
  },
  {
    id: 'M5',
    genericName: 'Glimepiride',
    drugClass: 'Sulfonylurea',
    therapeuticPurpose: 'Glycemic control',
    commonBrands: ['Amaryl'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: null, // Explicitly tests threshold-free renal dose review
    pregnancyCategory: 'C',
    contraindicatedDiagnoses: [],
    warningDiagnoses: [],
  },
  {
    id: 'M6',
    genericName: 'Paracetamol',
    drugClass: 'Analgesic',
    therapeuticPurpose: 'Pain and fever relief',
    commonBrands: ['Tylenol'],
    renalAdjustmentFlag: false,
    renalEgfrThreshold: null,
    pregnancyCategory: 'B',
    contraindicatedDiagnoses: ['Severe Hepatic Impairment'],
    warningDiagnoses: [],
  },
];

const TEST_INTERACTIONS: InteractionRule[] = [
  {
    medicineA: 'Warfarin',
    medicineB: 'Ibuprofen',
    severity: 'Critical',
    mechanism: 'Platelet inhibition and GI mucosal injury',
    clinicalEffect: 'Severe gastrointestinal bleeding risk',
    recommendedAction: 'Avoid NSAIDs with warfarin',
  },
];

describe('safetyEngine - all four safety checks & rules', () => {
  const ctx = createEngineContext(TEST_MEDICINES, TEST_INTERACTIONS);

  it('detects drug interactions across brand/typo inputs and sorts by severity', () => {
    const patient: PatientInput = {
      age: 70,
      weightKg: 75,
      egfr: 65,
      pregnancyStatus: 'Not Pregnant',
      diagnoses: [],
      medicines: ['Warfrin', 'Brufen 400mg'],
      medicineSources: [
        { prescriber: 'Dr. Nair', hospital: 'Metro Cardio' },
        { prescriber: 'Dr. Mehta', hospital: 'City Ortho' },
      ],
    };

    const report = runSafetyCheck(patient, ctx);
    expect(report.alerts.length).toBeGreaterThanOrEqual(1);
    const inter = report.alerts.find((a) => a.issueType === 'Drug Interaction');
    expect(inter).toBeDefined();
    expect(inter?.severity).toBe('Critical');
    expect(inter?.medicinesInvolved).toEqual(['Warfarin', 'Ibuprofen']);
    expect(inter?.limitations).toBeTruthy();
    expect(inter?.crossPrescriberNote).toContain('different prescribers');
    expect(inter?.evidence?.sourceFile).toBe('interactions.csv');
  });

  it('detects duplicate / overlapping therapy for same class and duplicate active ingredient', () => {
    const patient: PatientInput = {
      age: 55,
      weightKg: 70,
      egfr: 80,
      pregnancyStatus: 'Not Pregnant',
      diagnoses: [],
      medicines: ['Ibuprofen', 'Aleve', 'Brufen'],
    };

    const report = runSafetyCheck(patient, ctx);
    const dupAlerts = report.alerts.filter((a) => a.issueType === 'Duplicate Therapy');
    expect(dupAlerts.length).toBeGreaterThanOrEqual(2);
    expect(dupAlerts.some((a) => a.explanation.includes('Duplicate active ingredient'))).toBe(true);
    expect(dupAlerts.some((a) => a.explanation.includes('NSAID'))).toBe(true);
  });

  it('checks renal dose concerns using dataset thresholds and flags threshold-free renal meds for dose review', () => {
    const patient: PatientInput = {
      age: 72,
      weightKg: 78,
      egfr: 24,
      pregnancyStatus: 'Not Pregnant',
      diagnoses: [],
      medicines: ['Metformin', 'Glimepiride'],
    };

    const report = runSafetyCheck(patient, ctx);
    const renalAlerts = report.alerts.filter((a) => a.issueType === 'Renal Dose Concern');
    expect(renalAlerts).toHaveLength(2);

    const metAlert = renalAlerts.find((a) => a.medicinesInvolved.includes('Metformin'));
    expect(metAlert?.severity).toBe('Critical');
    expect(metAlert?.explanation).toContain('threshold (30');

    const glimAlert = renalAlerts.find((a) => a.medicinesInvolved.includes('Glimepiride'));
    expect(glimAlert?.severity).toBe('Moderate');
    expect(glimAlert?.explanation).toContain('No drug-specific eGFR threshold was provided');
  });

  it('detects pregnancy and diagnosis contraindications', () => {
    const patient: PatientInput = {
      age: 29,
      weightKg: 62,
      egfr: 95,
      pregnancyStatus: 'Pregnant',
      diagnoses: ['Active Peptic Ulcer'],
      medicines: ['Warfarin', 'Ibuprofen'],
    };

    const report = runSafetyCheck(patient, ctx);
    const contraAlerts = report.alerts.filter((a) => a.issueType === 'Contraindication');
    expect(contraAlerts.some((a) => a.medicinesInvolved.includes('Warfarin') && a.severity === 'Critical')).toBe(true);
    expect(contraAlerts.some((a) => a.medicinesInvolved.includes('Ibuprofen') && a.explanation.includes('Active Peptic Ulcer'))).toBe(true);
  });

  it('never uses low-confidence unmatched drugs in findings and reports what was not checked', () => {
    const patient: PatientInput = {
      age: 40,
      weightKg: 70,
      egfr: null,
      pregnancyStatus: 'Unknown',
      diagnoses: [],
      medicines: ['Paracetamol', 'UnkMysteryPill99'],
    };

    const report = runSafetyCheck(patient, ctx);
    expect(report.alerts).toHaveLength(0);
    expect(report.emptyMessage).toBe(NO_ISSUES_EXACT_MESSAGE);
    expect(report.coverage.uncheckedMedicinesCount).toBe(1);
    expect(report.coverage.notCheckedNotes.some((n) => n.includes('1 medicine could not be matched'))).toBe(true);
    expect(report.coverage.notCheckedNotes.some((n) => n.includes('eGFR was not provided'))).toBe(true);
  });

  it('generates dataset-derived deprescribing suggestions with clinician review labels', () => {
    const patient: PatientInput = {
      age: 74,
      weightKg: 78,
      egfr: 24,
      pregnancyStatus: 'Not Pregnant',
      diagnoses: ['Active Peptic Ulcer'],
      medicines: ['Ibuprofen', 'Naproxen', 'Metformin'],
    };
    const report = runSafetyCheck(patient, ctx);
    expect(report.deprescribingSuggestions?.length).toBeGreaterThanOrEqual(2);
    expect(
      report.deprescribingSuggestions?.every((s) =>
        s.clinicianReviewLabel.includes('Clinician review required')
      )
    ).toBe(true);
  });
});
