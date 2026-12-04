import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { evaluateMatches, type EngineContext } from '@/engine/safetyEngine';
import type {
  AlertDecisionAction,
  MatchCandidate,
  Medicine,
  MedicineMatchResult,
  SafetyReport,
} from '@/engine/types';

export interface ManualReviewItem {
  id: string; // `${reportId}::${matchId}`
  reportId: string;
  matchId: string;
  patientLabel: string;
  originalInput: string;
  normalizedInput: string;
  confidence: number;
  candidates: MatchCandidate[];
  status: 'pending' | 'confirmed' | 'rejected';
  resolvedMedicineName?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface SharedAlertMetadata {
  sharedAt: string;
  sharedBy: string;
}

export type AuditActionType =
  | 'checked'
  | 'acknowledged'
  | 'dismissed'
  | 'flagged'
  | 'shared'
  | 'unshared'
  | 'manual_confirmed'
  | 'manual_rejected'
  | 'what_if_tested';

export interface AuditLogEntry {
  id: string;
  reportId: string;
  patientId: string;
  action: AuditActionType;
  actor: string;
  details: string;
  timestamp: string;
}

function makeAuditEntry(
  reportId: string,
  patientId: string,
  action: AuditActionType,
  actor: string,
  details: string
): AuditLogEntry {
  return {
    id: `AUD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    reportId,
    patientId,
    action,
    actor,
    details,
    timestamp: new Date().toISOString(),
  };
}

interface WorkflowState {
  reports: SafetyReport[];
  manualQueue: ManualReviewItem[];
  sharedAlertsByReport: Record<string, Record<string, SharedAlertMetadata>>;
  auditLogs: AuditLogEntry[];
  addReport: (report: SafetyReport) => void;
  getReportById: (id: string) => SafetyReport | undefined;
  decideAlert: (
    reportId: string,
    alertId: string,
    action: AlertDecisionAction,
    actorName: string,
    reason?: string
  ) => void;
  toggleShareWithPatient: (
    reportId: string,
    alertId: string,
    actorName: string
  ) => void;
  resolveManualReviewItem: (
    itemId: string,
    decision: 'confirmed' | 'rejected',
    selectedMedicine: Medicine | null,
    actorName: string,
    engineContext: EngineContext | null
  ) => void;
  logAuditEvent: (
    reportId: string,
    patientId: string,
    action: AuditActionType,
    actor: string,
    details: string
  ) => void;
  clearHistory: () => void;
}

export const useWorkflowStore = create<WorkflowState>()(
  persist(
    (set, get) => ({
      reports: [],
      manualQueue: [],
      sharedAlertsByReport: {},
      auditLogs: [],

      addReport: (report) => {
        const pendingMatches = report.matches.filter((m) => m.status === 'needs_manual_review');
        const newQueueItems: ManualReviewItem[] = pendingMatches.map((m) => ({
          id: `${report.id}::${m.id}`,
          reportId: report.id,
          matchId: m.id,
          patientLabel: report.patient.patientId || `Age ${report.patient.age ?? 'N/A'}`,
          originalInput: m.originalInput,
          normalizedInput: m.normalizedInput,
          confidence: m.confidence,
          candidates: m.candidates,
          status: 'pending',
          createdAt: report.createdAt,
        }));

        const audit = makeAuditEntry(
          report.id,
          report.patient.patientId || 'Ad-hoc',
          'checked',
          report.createdBy,
          `Ran safety check on ${report.coverage.checkedMedicinesCount}/${report.coverage.totalSubmittedMedicines} medicines (${report.alerts.length} alerts identified).`
        );

        set((state) => ({
          reports: [report, ...state.reports].slice(0, 100),
          manualQueue: [...newQueueItems, ...state.manualQueue],
          auditLogs: [audit, ...(state.auditLogs || [])].slice(0, 500),
        }));
      },

      getReportById: (id) => get().reports.find((r) => r.id === id),

      decideAlert: (reportId, alertId, action, actorName, reason) => {
        const rep = get().reports.find((r) => r.id === reportId);
        const alert = rep?.alerts.find((a) => a.id === alertId);
        const medsLabel = alert ? alert.medicinesInvolved.join(' + ') : alertId;
        const audit = makeAuditEntry(
          reportId,
          rep?.patient.patientId || 'Ad-hoc',
          action,
          actorName,
          `${action.toUpperCase()} alert for ${medsLabel}${reason ? ` (Reason: ${reason})` : ''}.`
        );

        set((state) => ({
          reports: state.reports.map((r) => {
            if (r.id !== reportId) return r;
            return {
              ...r,
              decisions: {
                ...r.decisions,
                [alertId]: {
                  alertId,
                  action,
                  reason,
                  decidedBy: actorName,
                  decidedAt: new Date().toISOString(),
                },
              },
            };
          }),
          auditLogs: [audit, ...(state.auditLogs || [])].slice(0, 500),
        }));
      },

      toggleShareWithPatient: (reportId, alertId, actorName) => {
        const rep = get().reports.find((r) => r.id === reportId);
        const alert = rep?.alerts.find((a) => a.id === alertId);
        const medsLabel = alert ? alert.medicinesInvolved.join(' + ') : alertId;
        const currentlyShared = Boolean((get().sharedAlertsByReport || {})[reportId]?.[alertId]);

        const audit = makeAuditEntry(
          reportId,
          rep?.patient.patientId || 'Ad-hoc',
          currentlyShared ? 'unshared' : 'shared',
          actorName,
          currentlyShared
            ? `Removed ${medsLabel} note from patient view.`
            : `Shared ${medsLabel} note with patient portal.`
        );

        set((state) => {
          const allShared = state.sharedAlertsByReport || {};
          const existingForReport = allShared[reportId] || {};
          const nextForReport = { ...existingForReport };
          if (nextForReport[alertId]) {
            delete nextForReport[alertId];
          } else {
            nextForReport[alertId] = {
              sharedAt: new Date().toISOString(),
              sharedBy: actorName,
            };
          }
          return {
            sharedAlertsByReport: {
              ...allShared,
              [reportId]: nextForReport,
            },
            auditLogs: [audit, ...(state.auditLogs || [])].slice(0, 500),
          };
        });
      },

      resolveManualReviewItem: (itemId, decision, selectedMedicine, actorName, engineContext) => {
        const now = new Date().toISOString();
        const targetItem = get().manualQueue.find((q) => q.id === itemId);
        if (!targetItem) return;

        const rep = get().reports.find((r) => r.id === targetItem.reportId);
        const audit = makeAuditEntry(
          targetItem.reportId,
          rep?.patient.patientId || targetItem.patientLabel,
          decision === 'confirmed' ? 'manual_confirmed' : 'manual_rejected',
          actorName,
          decision === 'confirmed' && selectedMedicine
            ? `Confirmed "${targetItem.originalInput}" as ${selectedMedicine.genericName} and re-evaluated report.`
            : `Rejected "${targetItem.originalInput}" and kept excluded from checks.`
        );

        set((state) => {
          const updatedQueue = state.manualQueue.map((q) => {
            if (q.id !== itemId) return q;
            return {
              ...q,
              status: decision,
              resolvedMedicineName: selectedMedicine?.genericName,
              resolvedBy: actorName,
              resolvedAt: now,
            };
          });

          const updatedReports = state.reports.map((r) => {
            if (r.id !== targetItem.reportId) return r;

            const updatedMatches: MedicineMatchResult[] = r.matches.map((m) => {
              if (m.id !== targetItem.matchId) return m;
              if (decision === 'confirmed' && selectedMedicine) {
                return {
                  ...m,
                  status: 'manual_confirmed',
                  confidence: 100,
                  matchedMedicine: selectedMedicine,
                  matchedVia: 'manual',
                  resolvedBy: actorName,
                  resolvedAt: now,
                };
              }
              return {
                ...m,
                status: 'manual_rejected',
                matchedMedicine: null,
                matchedVia: 'unmatched',
                resolvedBy: actorName,
                resolvedAt: now,
              };
            });

            if (!engineContext) {
              return { ...r, matches: updatedMatches };
            }

            const reevaluated = evaluateMatches(
              r.patient,
              updatedMatches,
              engineContext,
              r.createdBy,
              r.id
            );

            return {
              ...reevaluated,
              createdAt: r.createdAt,
              decisions: r.decisions,
            };
          });

          return {
            manualQueue: updatedQueue,
            reports: updatedReports,
            auditLogs: [audit, ...(state.auditLogs || [])].slice(0, 500),
          };
        });
      },

      logAuditEvent: (reportId, patientId, action, actor, details) => {
        const audit = makeAuditEntry(reportId, patientId, action, actor, details);
        set((state) => ({
          auditLogs: [audit, ...(state.auditLogs || [])].slice(0, 500),
        }));
      },

      clearHistory: () =>
        set({ reports: [], manualQueue: [], sharedAlertsByReport: {}, auditLogs: [] }),
    }),
    {
      name: 'medsafe_workflow_v1',
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<WorkflowState> | undefined) || {};
        return {
          ...currentState,
          ...persisted,
          reports: Array.isArray(persisted.reports) ? persisted.reports : currentState.reports,
          manualQueue: Array.isArray(persisted.manualQueue)
            ? persisted.manualQueue
            : currentState.manualQueue,
          sharedAlertsByReport:
            persisted.sharedAlertsByReport && typeof persisted.sharedAlertsByReport === 'object'
              ? persisted.sharedAlertsByReport
              : currentState.sharedAlertsByReport,
          auditLogs: Array.isArray(persisted.auditLogs)
            ? persisted.auditLogs
            : currentState.auditLogs,
        };
      },
    }
  )
);
