import { describe, expect, it } from 'vitest';
import { normalizeMedicineName, parseMedicineListInput } from '../normalizer';

describe('normalizeMedicineName', () => {
  it('lowercases, collapses whitespace, and removes punctuation', () => {
    expect(normalizeMedicineName('  Warfarin!!  ')).toBe('warfarin');
    expect(normalizeMedicineName('Amoxicillin-Clavulanate')).toBe('amoxicillin clavulanate');
  });

  it('strips trailing dosage and formulation words', () => {
    expect(normalizeMedicineName('Metformin 500mg Tablet')).toBe('metformin');
    expect(normalizeMedicineName('Lisinopril 10 mg cap')).toBe('lisinopril');
    expect(normalizeMedicineName('Brufen 400mg SR')).toBe('brufen');
  });

  it('parses pasted multi-line or numbered medicine lists cleanly', () => {
    const parsed = parseMedicineListInput('1. Warfarin 5mg\n- Brufen 400mg\nLipitor, Omeprazole');
    expect(parsed).toEqual(['Warfarin 5mg', 'Brufen 400mg', 'Lipitor', 'Omeprazole']);
  });
});
