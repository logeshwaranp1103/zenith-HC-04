import { beforeEach, describe, expect, it } from 'vitest';
import { createEngineContext, runSafetyCheck } from '@/engine/safetyEngine';
import type { InteractionRule, Medicine } from '@/engine/types';
import { DEMO_USERS, getHomePathForRole, useAuthStore } from '../authStore';
import { useWorkflowStore } from '../workflowStore';

const TEST_MEDS: Medicine[] = [
  {
    id: 'MED-1',
    genericName: 'Warfarin',
    drugClass: 'Anticoagulant',
    therapeuticPurpose: 'Thromboembolism prophylaxis',
    commonBrands: ['Coumadin'],
    renalAdjustmentFlag: false,
    renalEgfrThreshold: null,
    pregnancyCategory: 'X',
    contraindicatedDiagnoses: [],
    warningDiagnoses: [],
  },
  {
    id: 'MED-2',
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
    id: 'MED-3',
    genericName: 'Aspirin',
    drugClass: 'Antiplatelet',
    therapeuticPurpose: 'Cardiovascular prophylaxis',
    commonBrands: ['Ecosprin'],
    renalAdjustmentFlag: false,
    renalEgfrThreshold: null,
    pregnancyCategory: 'D',
    contraindicatedDiagnoses: [],
    warningDiagnoses: [],
  },
];

const TEST_INTERACTIONS: InteractionRule[] = [
  {
    medicineA: 'Warfarin',
    medicineB: 'Ibuprofen',
    severity: 'Critical',
    mechanism: 'Platelet inhibition and GI mucosal injury',
    clinicalEffect: 'Severe bleeding risk',
    recommendedAction: 'Avoid NSAIDs with warfarin',
  },
  {
    medicineA: 'Warfarin',
    medicineB: 'Aspirin',
    severity: 'Critical',
    mechanism: 'Dual anticoagulant and antiplatelet effect',
    clinicalEffect: 'Major hemorrhage risk',
    recommendedAction: 'Avoid unless strongly indicated',
  },
];

describe('Two-role authentication & Doctor-to-Patient data flow', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    useWorkflowStore.getState().clearHistory();
  });

  it('exposes only Doctor and Patient demo accounts with Demo@1234', () => {
    expect(DEMO_USERS).toHaveLength(2);
    expect(DEMO_USERS.map((u) => u.role)).toEqual(['doctor', 'patient']);
    expect(DEMO_USERS.every((u) => u.password === 'Demo@1234')).toBe(true);
  });

  it('authenticates doctor@medsafe.demo and rejects removed admin/pharmacist logins', () => {
    const docLogin = useAuthStore.getState().login('doctor@medsafe.demo', 'Demo@1234');
    expect(docLogin.ok).toBe(true);
    expect(docLogin.user?.role).toBe('doctor');
    expect(getHomePathForRole('doctor')).toBe('/dashboard');

    expect(useAuthStore.getState().login('admin@medsafe.demo', 'Demo@1234').ok).toBe(false);
    expect(useAuthStore.getState().login('pharmacist@medsafe.demo', 'Demo@1234').ok).toBe(false);
  });

  it('authenticates patient@medsafe.demo linked to PT-0001 and routes to /my-medicines', () => {
    const patLogin = useAuthStore.getState().login('patient@medsafe.demo', 'Demo@1234');
    expect(patLogin.ok).toBe(true);
    expect(patLogin.user?.role).toBe('patient');
    expect(patLogin.user?.linkedPatientId).toBe('PT-0001');
    expect(patLogin.user?.name).toBe('Arjun Kumar');
    expect(getHomePathForRole('patient')).toBe('/my-medicines');
  });

  it('flows data end-to-end from Doctor check -> Manual Review -> Share -> Patient PT-0001', () => {
    const ctx = createEngineContext(TEST_MEDS, TEST_INTERACTIONS);

    // 1. Doctor runs check for PT-0001 with an unknown token
    const report = runSafetyCheck(
      {
        patientId: 'PT-0001',
        age: 72,
        weightKg: 74,
        egfr: 24,
        pregnancyStatus: 'Not Pregnant',
        diagnoses: ['Active Peptic Ulcer'],
        medicines: ['Warfrin 5mg', 'Brufen 400mg', 'Xyzalith-99'],
      },
      ctx,
      'Dr. Priya Nair'
    );
    useWorkflowStore.getState().addReport(report);

    // Also add another patient's report to verify isolation
    const otherReport = runSafetyCheck(
      {
        patientId: 'PT-0002',
        age: 50,
        weightKg: 70,
        egfr: 80,
        pregnancyStatus: 'Not Pregnant',
        diagnoses: [],
        medicines: ['Warfarin', 'Ibuprofen'],
      },
      ctx,
      'Dr. Priya Nair'
    );
    useWorkflowStore.getState().addReport(otherReport);

    // 2. Doctor resolves Xyzalith-99 in Manual Review Queue -> Aspirin
    const pending = useWorkflowStore
      .getState()
      .manualQueue.find((q) => q.reportId === report.id && q.originalInput === 'Xyzalith-99');
    expect(pending).toBeDefined();

    useWorkflowStore
      .getState()
      .resolveManualReviewItem(pending!.id, 'confirmed', TEST_MEDS[2], 'Dr. Priya Nair', ctx);

    const updatedReport = useWorkflowStore.getState().getReportById(report.id)!;
    expect(updatedReport.matches.some((m) => m.status === 'manual_confirmed' && m.matchedMedicine?.genericName === 'Aspirin')).toBe(true);
    expect(updatedReport.alerts.some((a) => a.medicinesInvolved.includes('Aspirin'))).toBe(true);

    // 3. Doctor shares only the Warfarin + Ibuprofen alert (not Warfarin + Aspirin) and shares PT-0002's alert
    const sharedTarget = updatedReport.alerts.find(
      (a) => a.issueType === 'Drug Interaction' && a.medicinesInvolved.includes('Ibuprofen')
    )!;
    useWorkflowStore.getState().toggleShareWithPatient(report.id, sharedTarget.id, 'Dr. Priya Nair');
    useWorkflowStore.getState().toggleShareWithPatient(otherReport.id, otherReport.alerts[0].id, 'Dr. Priya Nair');

    // 4. Patient PT-0001 reads their medicines and shared notes
    const state = useWorkflowStore.getState();
    const pt0001Reports = state.reports.filter((r) => r.patient.patientId === 'PT-0001');
    const pt0001SharedAlerts = pt0001Reports.flatMap((r) =>
      r.alerts.filter((a) => Boolean(state.sharedAlertsByReport[r.id]?.[a.id]))
    );

    expect(pt0001SharedAlerts).toHaveLength(1);
    expect(pt0001SharedAlerts[0].id).toBe(sharedTarget.id);
    expect(state.auditLogs.some((l) => l.action === 'checked')).toBe(true);
    expect(state.auditLogs.some((l) => l.action === 'manual_confirmed')).toBe(true);
    expect(state.auditLogs.some((l) => l.action === 'shared')).toBe(true);
  });
});
