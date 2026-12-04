import { describe, expect, it } from 'vitest';
import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD, buildMedicineIndex, matchMedicineName } from '../matcher';
import type { Medicine } from '../types';

const SAMPLE_MEDS: Medicine[] = [
  {
    id: 'MED-1',
    genericName: 'Warfarin',
    drugClass: 'Anticoagulant',
    therapeuticPurpose: 'Thromboembolism prophylaxis',
    commonBrands: ['Coumadin', 'Jantoven'],
    renalAdjustmentFlag: false,
    renalEgfrThreshold: null,
    pregnancyCategory: 'X',
    contraindicatedDiagnoses: ['Active Bleeding'],
    warningDiagnoses: [],
  },
  {
    id: 'MED-2',
    genericName: 'Ibuprofen',
    drugClass: 'NSAID',
    therapeuticPurpose: 'Pain and inflammation relief',
    commonBrands: ['Brufen', 'Advil'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: 30,
    pregnancyCategory: 'D',
    contraindicatedDiagnoses: ['Active Peptic Ulcer'],
    warningDiagnoses: ['Hypertension'],
  },
  {
    id: 'MED-3',
    genericName: 'Metformin',
    drugClass: 'Biguanide',
    therapeuticPurpose: 'Glycemic control',
    commonBrands: ['Glucophage'],
    renalAdjustmentFlag: true,
    renalEgfrThreshold: 30,
    pregnancyCategory: 'B',
    contraindicatedDiagnoses: [],
    warningDiagnoses: [],
  },
];

describe('matchMedicineName', () => {
  const index = buildMedicineIndex(SAMPLE_MEDS);

  it('matches exact generic names with confidence 100 and auto-accepts', () => {
    const res = matchMedicineName('  warfarin 5mg ', index);
    expect(res.status).toBe('auto_accepted');
    expect(res.confidence).toBe(100);
    expect(res.matchedMedicine?.genericName).toBe('Warfarin');
  });

  it('maps exact brand names to their generic medicine', () => {
    const res = matchMedicineName('Brufen 400mg', index);
    expect(res.status).toBe('auto_accepted');
    expect(res.confidence).toBe(98);
    expect(res.matchedVia).toBe('brand');
    expect(res.matchedMedicine?.genericName).toBe('Ibuprofen');
  });

  it('auto-accepts realistic minor typos above confidence threshold', () => {
    const res = matchMedicineName('Warfrin', index);
    expect(res.status).toBe('auto_accepted');
    expect(res.confidence).toBeGreaterThanOrEqual(AUTO_ACCEPT_CONFIDENCE_THRESHOLD);
    expect(res.matchedMedicine?.genericName).toBe('Warfarin');
  });

  it('flags unrecognizable or low-confidence entries for manual review and never auto-accepts', () => {
    const res = matchMedicineName('Xyzalith-99', index);
    expect(res.status).toBe('needs_manual_review');
    expect(res.matchedMedicine).toBeNull();
    expect(res.confidence).toBeLessThan(AUTO_ACCEPT_CONFIDENCE_THRESHOLD);
    expect(res.candidates.length).toBeLessThanOrEqual(3);
  });
});
