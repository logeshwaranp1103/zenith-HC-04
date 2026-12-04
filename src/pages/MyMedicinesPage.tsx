import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Globe, HelpCircle, Pill, XCircle } from 'lucide-react';
import { PATIENT_COPY } from '@/components/patientI18n';
import { Badge, Card, CardContent, CardHeader, Skeleton, cn } from '@/components/ui';
import { matchMedicineList } from '@/engine/matcher';
import { useAuthStore, type PatientLanguage } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';
import { useWorkflowStore } from '@/store/workflowStore';

export function MyMedicinesPage() {
  const { user, patientLanguage, setPatientLanguage } = useAuthStore();
  const { patients, engineContext, loading } = useDatasetStore();
  const reports = useWorkflowStore((s) => s.reports);

  const t = PATIENT_COPY[patientLanguage || 'en'];

  const patientRecord = useMemo(() => {
    if (!user?.linkedPatientId) return null;
    return (
      patients.find(
        (p) => p.patientId.toLowerCase() === user.linkedPatientId!.toLowerCase()
      ) || null
    );
  }, [patients, user?.linkedPatientId]);

  const latestDoctorReport = useMemo(() => {
    if (!user?.linkedPatientId) return null;
    const pid = user.linkedPatientId.toLowerCase();
    return (
      reports.find((r) => (r.patient.patientId || '').toLowerCase() === pid) || null
    );
  }, [reports, user?.linkedPatientId]);

  const matchedMedicines = useMemo(() => {
    if (latestDoctorReport) {
      return latestDoctorReport.matches;
    }
    if (!patientRecord || !engineContext) return [];
    return matchMedicineList(patientRecord.medicines, engineContext.medicineIndex);
  }, [latestDoctorReport, patientRecord, engineContext]);

  return (
    <div className="space-y-6">
      {/* Patient Safety Banner */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm font-medium text-amber-950"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        <p>{t.safetyBanner}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.myMedsTitle}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {t.myMedsSubtitle} <strong className="text-slate-900">{user?.name}</strong> (
            <span className="font-mono font-semibold">{user?.linkedPatientId}</span>).
          </p>
        </div>

        {/* Language Toggle */}
        <div
          role="group"
          aria-label="Select language"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm self-start"
        >
          <Globe className="ml-2 mr-1 h-4 w-4 text-slate-500" aria-hidden="true" />
          {(['en', 'ta', 'hi'] as PatientLanguage[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setPatientLanguage(lang)}
              aria-pressed={(patientLanguage || 'en') === lang}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                (patientLanguage || 'en') === lang
                  ? 'bg-medical-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              {PATIENT_COPY[lang].langLabel}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !patientRecord && !latestDoctorReport ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-600">
            Your patient record could not be located in the loaded dataset.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.currentListTitle} ({matchedMedicines.length})
              </h2>
              <p className="text-xs text-slate-500">
                {latestDoctorReport
                  ? `${latestDoctorReport.createdBy} · ${new Date(
                      latestDoctorReport.createdAt
                    ).toLocaleDateString()}`
                  : 'PT-0001'}
              </p>
            </div>
            <Badge className="bg-slate-100 text-slate-700">{t.readOnlyBadge}</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {matchedMedicines.map((item) => {
              const confirmed =
                (item.status === 'auto_accepted' || item.status === 'manual_confirmed') &&
                item.matchedMedicine;
              const rejected = item.status === 'manual_rejected';
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-50 text-medical-700">
                      <Pill className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {confirmed ? item.matchedMedicine!.genericName : item.originalInput}
                      </p>
                      {confirmed &&
                        item.originalInput.toLowerCase() !==
                          item.matchedMedicine!.genericName.toLowerCase() && (
                          <p className="text-xs text-slate-500">
                            {t.prescribedAs}: {item.originalInput}
                          </p>
                        )}
                      {confirmed && item.matchedMedicine!.therapeuticPurpose && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          {t.commonPurpose}: {item.matchedMedicine!.therapeuticPurpose}
                        </p>
                      )}
                    </div>
                  </div>

                  {confirmed ? (
                    <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 sm:self-center">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.status === 'manual_confirmed' ? t.confirmedByDocBadge : t.matchedBadge}
                    </span>
                  ) : rejected ? (
                    <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 sm:self-center">
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.excludedByDocBadge}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 sm:self-center">
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.verifyingBadge}
                    </span>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
