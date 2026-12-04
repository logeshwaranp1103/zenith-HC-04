import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import {
  adaptHiddenLabelsRows,
  adaptInteractionsRows,
  adaptMedicinesRows,
  adaptNearMissesRows,
  adaptPatientsRows,
} from '../csvAdapter';
import { evaluateDataset } from '../evaluator';

function loadCsv(fileName: string): Record<string, unknown>[] {
  const fullPath = path.resolve(process.cwd(), 'public/data', fileName);
  const text = fs.readFileSync(fullPath, 'utf8');
  return Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  }).data;
}

describe('full public/data CSV ingestion & 5,000-patient evaluation', () => {
  it('adapts all 5 CSV datasets and achieves strong precision/recall on 5,000 patients', () => {
    const medsRes = adaptMedicinesRows(loadCsv('medicines.csv'));
    const interRes = adaptInteractionsRows(loadCsv('interactions.csv'));
    const ptsRes = adaptPatientsRows(loadCsv('patients.csv'));
    const labelsRes = adaptHiddenLabelsRows(loadCsv('hidden_labels.csv'));
    const nmRes = adaptNearMissesRows(loadCsv('near_misses.csv'));

    expect(medsRes.error).toBeNull();
    expect(interRes.error).toBeNull();
    expect(ptsRes.error).toBeNull();
    expect(labelsRes.error).toBeNull();
    expect(nmRes.error).toBeNull();

    expect(medsRes.rowCount).toBe(500);
    expect(interRes.rowCount).toBe(2000);
    expect(ptsRes.rowCount).toBe(5000);
    expect(nmRes.rowCount).toBe(300);

    const metrics = evaluateDataset(
      ptsRes.rows,
      labelsRes.rows,
      nmRes.rows,
      medsRes.rows,
      interRes.rows
    );

    expect(metrics.totalPatients).toBe(5000);
    expect(metrics.nearMissCount).toBe(300);
    expect(metrics.matchingAccuracyPct).toBeGreaterThan(95);
    expect(metrics.seriousIssuePrecisionPct).toBeGreaterThan(95);
    expect(metrics.seriousIssueRecallPct).toBeGreaterThan(90);
    expect(metrics.nearMissRecallPct).toBeGreaterThan(95);
  });
});
