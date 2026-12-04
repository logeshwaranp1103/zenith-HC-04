import { useMemo } from 'react';
import {
  AlertTriangle,
  Download,
  FileHeart,
  Globe,
  MessageSquareHeart,
  Pill,
} from 'lucide-react';
import {
  localizedPlainSummary,
  localizedTopic,
  PATIENT_COPY,
} from '@/components/patientI18n';
import { exportPatientSummaryPdf } from '@/components/pdfExport';
import { Badge, Button, Card, CardContent, CardHeader, cn } from '@/components/ui';
import type { SafetyAlert } from '@/engine/types';
import { useAuthStore, type PatientLanguage } from '@/store/authStore';
import { useWorkflowStore } from '@/store/workflowStore';

export function DoctorNotesPage() {
  const { user, patientLanguage, setPatientLanguage } = useAuthStore();
  const { reports, sharedAlertsByReport } = useWorkflowStore();

  const lang = patientLanguage || 'en';
  const t = PATIENT_COPY[lang];

  const sharedEntries = useMemo(() => {
    const pid = user?.linkedPatientId?.toLowerCase();
    if (!pid) return [];

    const items: Array<{
      reportId: string;
      sharedAt: string;
      sharedBy: string;
      alert: SafetyAlert;
    }> = [];

    const allShared = sharedAlertsByReport || {};
    for (const rep of reports) {
      if ((rep.patient.patientId || '').toLowerCase() !== pid) continue;
      const sharedMap = allShared[rep.id] || {};
      for (const alert of rep.alerts) {
        const meta = sharedMap[alert.id];
        if (meta) {
          items.push({
            reportId: rep.id,
            sharedAt: meta.sharedAt,
            sharedBy: meta.sharedBy,
            alert,
          });
        }
      }
    }

    return items.sort(
      (a, b) => new Date(b.sharedAt).getTime() - new Date(a.sharedAt).getTime()
    );
  }, [reports, sharedAlertsByReport, user?.linkedPatientId]);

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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.notesTitle}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {t.notesSubtitle} ({user?.linkedPatientId}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language Toggle */}
          <div
            role="group"
            aria-label="Select language"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
          >
            <Globe className="ml-2 mr-1 h-4 w-4 text-slate-500" aria-hidden="true" />
            {(['en', 'ta', 'hi'] as PatientLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setPatientLanguage(code)}
                aria-pressed={lang === code}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                  lang === code
                    ? 'bg-medical-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                {PATIENT_COPY[code].langLabel}
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportPatientSummaryPdf(
                user?.name || 'Patient',
                user?.linkedPatientId || 'PT-0001',
                sharedEntries
              )
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t.downloadPdf}
          </Button>
        </div>
      </div>

      {sharedEntries.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2.5">
            <FileHeart className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">{t.noNotesTitle}</h2>
            <p className="mx-auto max-w-md text-xs text-slate-600 leading-relaxed">
              {t.noNotesBody}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="space-y-4">
            {sharedEntries.map(({ reportId, sharedAt, sharedBy, alert }) => (
              <Card key={`${reportId}-${alert.id}`} className="border-l-4 border-l-medical-600">
                <CardHeader className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                  <div className="flex items-center gap-2">
                    <MessageSquareHeart className="h-4 w-4 text-medical-600" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      {localizedTopic(alert.issueType, lang)}
                    </h2>
                  </div>
                  <Badge className="bg-medical-50 text-medical-800 border border-medical-200">
                    {t.sharedBy} {sharedBy} · {new Date(sharedAt).toLocaleDateString()}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Pill className="h-4 w-4 text-medical-600 shrink-0" aria-hidden="true" />
                    <span>
                      {t.medicinesDiscussed}: {alert.medicinesInvolved.join(' & ')}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700">
                    {localizedPlainSummary(alert, lang)}
                  </p>

                  <div className="rounded-lg border border-medical-100 bg-medical-50/60 p-3 text-xs text-slate-800">
                    <span className="font-semibold text-medical-800">{t.whatToDiscuss}: </span>
                    {alert.suggestedAction}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
