import Papa from 'papaparse';
import { create } from 'zustand';
import {
  adaptHiddenLabelsRows,
  adaptInteractionsRows,
  adaptMedicinesRows,
  adaptNearMissesRows,
  adaptPatientsRows,
  type DatasetKey,
  type ValidationResult,
} from '@/engine/csvAdapter';
import { createEngineContext, type EngineContext } from '@/engine/safetyEngine';
import type {
  HiddenLabel,
  InteractionRule,
  Medicine,
  NearMissCase,
  PatientRecord,
} from '@/engine/types';
import { idbClearOverrides, idbGetOverride, idbSetOverride } from './indexedDb';

export interface DatasetMetadata {
  key: DatasetKey;
  fileName: string;
  rowCount: number;
  source: 'public' | 'uploaded' | 'fallback_mock';
  isMockData: boolean;
  detectedColumns: string[];
  warnings: string[];
  loadedAt: string;
}

interface DatasetState {
  loading: boolean;
  initialized: boolean;
  error: string | null;
  isMockData: boolean;
  medicines: Medicine[];
  interactions: InteractionRule[];
  patients: PatientRecord[];
  hiddenLabels: HiddenLabel[];
  nearMisses: NearMissCase[];
  engineContext: EngineContext | null;
  metadata: Record<DatasetKey, DatasetMetadata>;
  initializeDatasets: () => Promise<void>;
  uploadDatasetCsv: (
    key: DatasetKey,
    fileName: string,
    csvText: string
  ) => Promise<{ ok: boolean; error?: string; rowCount?: number; warnings?: string[] }>;
  resetToBundledDatasets: () => Promise<void>;
}

const BASE_URL = import.meta.env.BASE_URL || '/';

const FILE_PATHS: Record<DatasetKey, string> = {
  medicines: `${BASE_URL}data/medicines.csv`,
  interactions: `${BASE_URL}data/interactions.csv`,
  patients: `${BASE_URL}data/patients.csv`,
  hiddenLabels: `${BASE_URL}data/hidden_labels.csv`,
  nearMisses: `${BASE_URL}data/near_misses.csv`,
};

const DEFAULT_NAMES: Record<DatasetKey, string> = {
  medicines: 'medicines.csv',
  interactions: 'interactions.csv',
  patients: 'patients.csv',
  hiddenLabels: 'hidden_labels.csv',
  nearMisses: 'near_misses.csv',
};

function parseCsvText(csvText: string): Record<string, unknown>[] {
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  return parsed.data || [];
}

function validateByKey(key: DatasetKey, rawRows: Record<string, unknown>[]): ValidationResult<unknown> {
  switch (key) {
    case 'medicines':
      return adaptMedicinesRows(rawRows);
    case 'interactions':
      return adaptInteractionsRows(rawRows);
    case 'patients':
      return adaptPatientsRows(rawRows);
    case 'hiddenLabels':
      return adaptHiddenLabelsRows(rawRows);
    case 'nearMisses':
      return adaptNearMissesRows(rawRows);
  }
}

const INITIAL_META: Record<DatasetKey, DatasetMetadata> = {
  medicines: { key: 'medicines', fileName: 'medicines.csv', rowCount: 0, source: 'public', isMockData: true, detectedColumns: [], warnings: [], loadedAt: '' },
  interactions: { key: 'interactions', fileName: 'interactions.csv', rowCount: 0, source: 'public', isMockData: true, detectedColumns: [], warnings: [], loadedAt: '' },
  patients: { key: 'patients', fileName: 'patients.csv', rowCount: 0, source: 'public', isMockData: true, detectedColumns: [], warnings: [], loadedAt: '' },
  hiddenLabels: { key: 'hiddenLabels', fileName: 'hidden_labels.csv', rowCount: 0, source: 'public', isMockData: true, detectedColumns: [], warnings: [], loadedAt: '' },
  nearMisses: { key: 'nearMisses', fileName: 'near_misses.csv', rowCount: 0, source: 'public', isMockData: true, detectedColumns: [], warnings: [], loadedAt: '' },
};

export const useDatasetStore = create<DatasetState>((set, get) => ({
  loading: false,
  initialized: false,
  error: null,
  isMockData: true,
  medicines: [],
  interactions: [],
  patients: [],
  hiddenLabels: [],
  nearMisses: [],
  engineContext: null,
  metadata: INITIAL_META,

  initializeDatasets: async () => {
    if (get().loading || get().initialized) return;
    set({ loading: true, error: null });

    try {
      let manifestMock = false;
      try {
        const manRes = await fetch(`${BASE_URL}data/manifest.json`);
        if (manRes.ok) {
          const man = (await manRes.json()) as { isMockData?: boolean };
          manifestMock = Boolean(man.isMockData);
        }
      } catch {
        // No manifest means organiser files may have been dropped directly in /public/data
      }

      const keys: DatasetKey[] = ['medicines', 'interactions', 'patients', 'hiddenLabels', 'nearMisses'];
      const results = {} as Record<DatasetKey, ValidationResult<unknown>>;
      const meta = { ...INITIAL_META };

      await Promise.all(
        keys.map(async (key) => {
          const override = await idbGetOverride(key);
          if (override) {
            const parsed = parseCsvText(override.csvText);
            const validated = validateByKey(key, parsed);
            if (!validated.error) {
              results[key] = validated;
              meta[key] = {
                key,
                fileName: override.fileName,
                rowCount: validated.rowCount,
                source: 'uploaded',
                isMockData: false,
                detectedColumns: validated.detectedColumns,
                warnings: validated.warnings,
                loadedAt: override.uploadedAt,
              };
              return;
            }
          }

          const res = await fetch(FILE_PATHS[key]);
          if (!res.ok) {
            throw new Error(`Could not load ${FILE_PATHS[key]} (HTTP ${res.status}).`);
          }
          const text = await res.text();
          const parsed = parseCsvText(text);
          const validated = validateByKey(key, parsed);
          if (validated.error) {
            throw new Error(`${DEFAULT_NAMES[key]}: ${validated.error}`);
          }
          results[key] = validated;
          meta[key] = {
            key,
            fileName: DEFAULT_NAMES[key],
            rowCount: validated.rowCount,
            source: 'public',
            isMockData: manifestMock,
            detectedColumns: validated.detectedColumns,
            warnings: validated.warnings,
            loadedAt: new Date().toISOString(),
          };
        })
      );

      const medicines = results.medicines.rows as Medicine[];
      const interactions = results.interactions.rows as InteractionRule[];
      const patients = results.patients.rows as PatientRecord[];
      const hiddenLabels = results.hiddenLabels.rows as HiddenLabel[];
      const nearMisses = results.nearMisses.rows as NearMissCase[];

      const anyMock = keys.some((k) => meta[k].isMockData);

      set({
        loading: false,
        initialized: true,
        error: null,
        isMockData: anyMock,
        medicines,
        interactions,
        patients,
        hiddenLabels,
        nearMisses,
        engineContext: createEngineContext(medicines, interactions),
        metadata: meta,
      });
    } catch (err) {
      set({
        loading: false,
        initialized: false,
        error: err instanceof Error ? err.message : 'Failed to load clinical datasets.',
      });
    }
  },

  uploadDatasetCsv: async (key, fileName, csvText) => {
    const rawRows = parseCsvText(csvText);
    const validated = validateByKey(key, rawRows);
    if (validated.error) {
      return { ok: false, error: validated.error };
    }

    const now = new Date().toISOString();
    await idbSetOverride(key, { fileName, csvText, uploadedAt: now });

    const state = get();
    const nextMeta = {
      ...state.metadata,
      [key]: {
        key,
        fileName,
        rowCount: validated.rowCount,
        source: 'uploaded' as const,
        isMockData: false,
        detectedColumns: validated.detectedColumns,
        warnings: validated.warnings,
        loadedAt: now,
      },
    };

    const nextMedicines = key === 'medicines' ? (validated.rows as Medicine[]) : state.medicines;
    const nextInteractions = key === 'interactions' ? (validated.rows as InteractionRule[]) : state.interactions;
    const nextPatients = key === 'patients' ? (validated.rows as PatientRecord[]) : state.patients;
    const nextHidden = key === 'hiddenLabels' ? (validated.rows as HiddenLabel[]) : state.hiddenLabels;
    const nextNearMisses = key === 'nearMisses' ? (validated.rows as NearMissCase[]) : state.nearMisses;

    const anyMock = (Object.keys(nextMeta) as DatasetKey[]).some((k) => nextMeta[k].isMockData);

    set({
      medicines: nextMedicines,
      interactions: nextInteractions,
      patients: nextPatients,
      hiddenLabels: nextHidden,
      nearMisses: nextNearMisses,
      engineContext: createEngineContext(nextMedicines, nextInteractions),
      metadata: nextMeta,
      isMockData: anyMock,
    });

    return {
      ok: true,
      rowCount: validated.rowCount,
      warnings: validated.warnings,
    };
  },

  resetToBundledDatasets: async () => {
    await idbClearOverrides();
    set({ initialized: false, loading: false });
    await get().initializeDatasets();
  },
}));
