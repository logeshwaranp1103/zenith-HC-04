import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ClipboardPaste,
  FlaskConical,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { ConfidenceBadge } from '@/components/ConfidenceBadge';
import { Badge, Button, Card, CardContent, CardHeader, Input, cn } from '@/components/ui';
import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD, matchMedicineList } from '@/engine/matcher';
import { parseMedicineListInput } from '@/engine/normalizer';
import { evaluateMatches } from '@/engine/safetyEngine';
import type { MedicineMatchResult, PatientInput, PregnancyStatus } from '@/engine/types';
import { useAuthStore } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';
import { useWorkflowStore } from '@/store/workflowStore';

const COMMON_DIAGNOSES = [
  'Atrial Fibrillation',
  'Active Peptic Ulcer',
  'Asthma',
  'Chronic Kidney Disease',
  'Heart Failure',
  'Hypertension',
  'Type 2 Diabetes',
  'Hyperlipidemia',
  'Osteoarthritis',
  'Rheumatoid Arthritis',
  'Ischemic Heart Disease',
  'COPD',
  'Active Bleeding',
  'Severe Hepatic Impairment',
  'Hyperkalemia',
  'Epilepsy',
  'Gout',
  'Depression',
];

interface WizardMedEntry {
  name: string;
  prescriber: string;
  hospital: string;
}

const STEPS = [
  { num: 1, label: 'Patient Details' },
  { num: 2, label: 'Medicine List' },
  { num: 3, label: 'Name-Matching Review' },
  { num: 4, label: 'Run Safety Check' },
];

export function NewCheckWizardPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const user = useAuthStore((s) => s.user);
  const { medicines, patients, engineContext } = useDatasetStore();
  const addReport = useWorkflowStore((s) => s.addReport);

  const [step, setStep] = useState(1);

  // Step 1 state
  const [patientId, setPatientId] = useState('');
  const [age, setAge] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [egfr, setEgfr] = useState('');
  const [pregnancyStatus, setPregnancyStatus] = useState<PregnancyStatus>('Not Pregnant');
  const [diagnoses, setDiagnoses] = useState<string[]>([]);
  const [diagSearch, setDiagSearch] = useState('');

  // Step 2 state
  const [medEntries, setMedEntries] = useState<WizardMedEntry[]>([]);
  const [medInput, setMedInput] = useState('');
  const [medPrescriber, setMedPrescriber] = useState('');
  const [medHospital, setMedHospital] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // Step 3 state
  const [matchResults, setMatchResults] = useState<MedicineMatchResult[]>([]);
  const [stepError, setStepError] = useState('');

  const loadSamplePatient = () => {
    setPatientId('PT-0001');
    setAge('72');
    setWeightKg('74');
    setEgfr('24');
    setPregnancyStatus('Not Pregnant');
    setDiagnoses(['Atrial Fibrillation', 'Active Peptic Ulcer', 'Type 2 Diabetes']);
    setMedEntries([
      { name: 'Warfrin 5mg', prescriber: 'Dr. Nair', hospital: 'Metro Cardio Clinic' },
      { name: 'Brufen 400mg', prescriber: 'Dr. Mehta', hospital: 'City Ortho Hospital' },
      { name: 'Aleve', prescriber: 'Dr. Kapoor', hospital: 'Urgent Care Center' },
      { name: 'Glucophage 500mg', prescriber: 'Dr. Rao', hospital: 'Endocrine Care' },
      { name: 'Zestril', prescriber: 'Dr. Nair', hospital: 'Metro Cardio Clinic' },
      { name: 'Xyzalith-99', prescriber: 'Dr. Verma', hospital: 'Private Clinic' },
    ]);
    setMatchResults([]);
    setStep(1);
    setStepError('');
  };

  // Handle ?sample=1 or ?patientId=...
  useEffect(() => {
    const sampleFlag = searchParams.get('sample');
    const pId = searchParams.get('patientId');

    if (sampleFlag === '1') {
      loadSamplePatient();
      return;
    }

    if (pId && patients.length > 0) {
      const found = patients.find((p) => p.patientId.toLowerCase() === pId.toLowerCase());
      if (found) {
        setPatientId(found.patientId);
        setAge(found.age !== null ? String(found.age) : '');
        setWeightKg(found.weightKg !== null ? String(found.weightKg) : '');
        setEgfr(found.egfr !== null ? String(found.egfr) : '');
        setPregnancyStatus(found.pregnancyStatus);
        setDiagnoses(found.diagnoses);
        const sampleHospitals = ['Metro Cardio Clinic', 'City General OPD', 'Urgent Care Center'];
        const sampleDocs = ['Dr. Nair', 'Dr. Mehta', 'Dr. Kapoor'];
        setMedEntries(
          found.medicines.map((m, idx) => ({
            name: m,
            prescriber: sampleDocs[idx % sampleDocs.length],
            hospital: sampleHospitals[idx % sampleHospitals.length],
          }))
        );
      }
    }
  }, [searchParams, patients]);

  // Diagnosis options merged with any loaded diagnoses
  const allDiagnosisOptions = useMemo(() => {
    const set = new Set(COMMON_DIAGNOSES);
    for (const d of diagnoses) set.add(d);
    const q = diagSearch.trim().toLowerCase();
    return Array.from(set).filter((d) => !q || d.toLowerCase().includes(q));
  }, [diagSearch, diagnoses]);

  // Autocomplete suggestions for Step 2
  const medSuggestions = useMemo(() => {
    const q = medInput.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{ label: string; sub: string; insert: string }> = [];
    for (const m of medicines) {
      if (m.genericName.toLowerCase().includes(q)) {
        hits.push({ label: m.genericName, sub: m.drugClass, insert: m.genericName });
      } else {
        const brand = m.commonBrands.find((b) => b.toLowerCase().includes(q));
        if (brand) {
          hits.push({
            label: `${brand} (${m.genericName})`,
            sub: m.drugClass,
            insert: brand,
          });
        }
      }
      if (hits.length >= 8) break;
    }
    return hits;
  }, [medInput, medicines]);

  const toggleDiagnosis = (diag: string) => {
    setDiagnoses((prev) =>
      prev.includes(diag) ? prev.filter((d) => d !== diag) : [...prev, diag]
    );
  };

  const handleAddCustomDiagnosis = () => {
    const clean = diagSearch.trim();
    if (!clean) return;
    if (!diagnoses.includes(clean)) {
      setDiagnoses((prev) => [...prev, clean]);
    }
    setDiagSearch('');
  };

  // Data completeness meter
  const completeness = useMemo(() => {
    let score = 0;
    const missing: string[] = [];
    if (egfr.trim()) score += 25;
    else missing.push('eGFR');
    if (pregnancyStatus !== 'Unknown') score += 15;
    else missing.push('Pregnancy status');
    if (diagnoses.length > 0) score += 20;
    else missing.push('Diagnoses');
    if (age.trim()) score += 10;
    else missing.push('Age');
    if (weightKg.trim()) score += 10;
    else missing.push('Weight');
    if (medEntries.length > 0) score += 20;
    else missing.push('Medicines');
    return { score, missing };
  }, [egfr, pregnancyStatus, diagnoses.length, age, weightKg, medEntries.length]);

  const handleAddMedicine = (value?: string) => {
    const clean = (value ?? medInput).trim();
    if (!clean) return;
    setMedEntries((prev) => [
      ...prev,
      {
        name: clean,
        prescriber: medPrescriber.trim(),
        hospital: medHospital.trim(),
      },
    ]);
    setMedInput('');
    setStepError('');
  };

  const handleImportPaste = () => {
    const parsed = parseMedicineListInput(pasteText);
    if (parsed.length === 0) return;
    setMedEntries((prev) => [
      ...prev,
      ...parsed.map((name) => ({
        name,
        prescriber: medPrescriber.trim(),
        hospital: medHospital.trim(),
      })),
    ]);
    setPasteText('');
    setPasteOpen(false);
    setStepError('');
  };

  const updateMedEntryField = (
    idx: number,
    field: 'prescriber' | 'hospital',
    val: string
  ) => {
    setMedEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const goToStep3 = () => {
    if (medEntries.length === 0) {
      setStepError('Please add at least one medicine before continuing.');
      return;
    }
    if (!engineContext) {
      setStepError('Medicine reference dataset is still loading.');
      return;
    }
    const matched = matchMedicineList(
      medEntries.map((m) => m.name),
      engineContext.medicineIndex,
      AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
      medEntries.map((m) => ({ prescriber: m.prescriber, hospital: m.hospital }))
    );
    setMatchResults(matched);
    setStepError('');
    setStep(3);
  };

  const handleRunSafetyCheck = () => {
    if (!engineContext) return;

    const patientInput: PatientInput = {
      patientId: patientId.trim() || undefined,
      age: age.trim() ? Number(age) : null,
      weightKg: weightKg.trim() ? Number(weightKg) : null,
      egfr: egfr.trim() ? Number(egfr) : null,
      pregnancyStatus,
      diagnoses,
      medicines: medEntries.map((m) => m.name),
      medicineSources: medEntries.map((m) => ({
        prescriber: m.prescriber.trim() || undefined,
        hospital: m.hospital.trim() || undefined,
      })),
    };

    const report = evaluateMatches(
      patientInput,
      matchResults,
      engineContext,
      user?.name || 'Clinician'
    );
    addReport(report);
    navigate(`/report/${report.id}`);
  };

  const acceptedMatches = matchResults.filter((m) => m.status === 'auto_accepted');
  const needsReviewMatches = matchResults.filter((m) => m.status === 'needs_manual_review');

  return (
    <div className="space-y-6">
      {/* Header + 10-second demo button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">New Safety Check</h1>
          <p className="mt-1 text-sm text-slate-600">
            Four-step clinical verification across patient context and complete medication list.
          </p>
        </div>
        <Button variant="outline" onClick={loadSamplePatient}>
          <FlaskConical className="h-4 w-4 text-medical-600" aria-hidden="true" />
          Load sample patient
        </Button>
      </div>

      {/* Stepper */}
      <nav aria-label="Wizard steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <div
              key={s.num}
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                isCurrent && 'border-medical-600 bg-medical-50 text-medical-800 font-semibold',
                isDone && 'border-emerald-200 bg-emerald-50 text-emerald-800',
                !isCurrent && !isDone && 'border-slate-200 bg-white text-slate-500'
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  isCurrent && 'bg-medical-600 text-white',
                  isDone && 'bg-emerald-600 text-white',
                  !isCurrent && !isDone && 'bg-slate-200 text-slate-600'
                )}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </div>
          );
        })}
      </nav>

      {/* Data Completeness Meter */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            Check completeness: <strong className="text-medical-700">{completeness.score}%</strong>
          </span>
          {completeness.missing.length > 0 ? (
            <span className="text-amber-800 font-medium">
              Missing: {completeness.missing.join(', ')}
            </span>
          ) : (
            <span className="text-emerald-700 font-semibold">
              All clinical context fields populated
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-valuenow={completeness.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Check completeness"
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              completeness.score >= 80
                ? 'bg-emerald-600'
                : completeness.score >= 50
                ? 'bg-medical-600'
                : 'bg-amber-500'
            )}
            style={{ width: `${completeness.score}%` }}
          />
        </div>
      </div>

      {/* Step 1: Patient Details */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-slate-900">Step 1: Patient Details</h2>
            <p className="text-xs text-slate-500">
              Enter clinical parameters used for renal dosing and diagnosis/pregnancy contraindications. Leave unknown labs blank—MedSafe will transparently note what was not checked.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <label htmlFor="pt-id" className="block text-xs font-semibold text-slate-700">
                  Patient Reference / ID (optional)
                </label>
                <Input
                  id="pt-id"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  placeholder="e.g., PT-0001"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pt-age" className="block text-xs font-semibold text-slate-700">
                  Age (years)
                </label>
                <Input
                  id="pt-age"
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g., 72"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pt-weight" className="block text-xs font-semibold text-slate-700">
                  Weight (kg)
                </label>
                <Input
                  id="pt-weight"
                  type="number"
                  min={1}
                  max={350}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g., 74"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pt-egfr" className="block text-xs font-semibold text-slate-700">
                  eGFR (mL/min/1.73m²)
                </label>
                <Input
                  id="pt-egfr"
                  type="number"
                  min={1}
                  max={180}
                  value={egfr}
                  onChange={(e) => setEgfr(e.target.value)}
                  placeholder="e.g., 24"
                />
              </div>
            </div>

            <div className="space-y-1.5 max-w-xs">
              <label htmlFor="pt-preg" className="block text-xs font-semibold text-slate-700">
                Pregnancy Status
              </label>
              <select
                id="pt-preg"
                value={pregnancyStatus}
                onChange={(e) => setPregnancyStatus(e.target.value as PregnancyStatus)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-medical-600 focus:outline-none focus:ring-2 focus:ring-medical-100"
              >
                <option value="Not Pregnant">Not Pregnant</option>
                <option value="Pregnant">Pregnant</option>
                <option value="Unknown">Unknown</option>
                <option value="Not Applicable">Not Applicable</option>
              </select>
            </div>

            {/* Searchable Multi-select Diagnoses */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="diag-search" className="block text-xs font-semibold text-slate-700">
                  Active Diagnoses & Conditions ({diagnoses.length} selected)
                </label>
              </div>

              {diagnoses.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {diagnoses.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1.5 rounded-full border border-medical-200 bg-medical-50 px-3 py-1 text-xs font-semibold text-medical-800"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => toggleDiagnosis(d)}
                        aria-label={`Remove diagnosis ${d}`}
                        className="rounded-full p-0.5 hover:bg-medical-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <Input
                    id="diag-search"
                    value={diagSearch}
                    onChange={(e) => setDiagSearch(e.target.value)}
                    placeholder="Filter diagnoses or type a custom condition..."
                    className="pl-9"
                  />
                </div>
                {diagSearch.trim() && !allDiagnosisOptions.some((d) => d.toLowerCase() === diagSearch.trim().toLowerCase()) && (
                  <Button variant="outline" onClick={handleAddCustomDiagnosis}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add "{diagSearch.trim()}"
                  </Button>
                )}
              </div>

              <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 md:grid-cols-3">
                {allDiagnosisOptions.map((diag) => {
                  const selected = diagnoses.includes(diag);
                  return (
                    <button
                      key={diag}
                      type="button"
                      onClick={() => toggleDiagnosis(diag)}
                      className={cn(
                        'flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                        selected
                          ? 'border-medical-600 bg-medical-50 text-medical-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      )}
                    >
                      <span className="truncate">{diag}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-medical-700" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button onClick={() => setStep(2)}>
                Next: Medicine List
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Medicine List */}
      {step === 2 && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Step 2: Complete Medicine List</h2>
              <p className="text-xs text-slate-500">
                Add generic or brand names across all prescribers. Spelling variations and dose suffixes are allowed.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setPasteOpen((v) => !v)}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              {pasteOpen ? 'Close Paste Box' : 'Paste List'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            {pasteOpen && (
              <div className="space-y-2.5 rounded-xl border border-medical-200 bg-medical-50/50 p-4">
                <label htmlFor="paste-meds" className="block text-xs font-semibold text-slate-800">
                  Paste medicines (one per line, or comma/semicolon separated)
                </label>
                <textarea
                  id="paste-meds"
                  rows={4}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'Warfrin 5mg\nBrufen 400mg\nGlucophage\nZestril'}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-medical-600 focus:outline-none focus:ring-2 focus:ring-medical-100"
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setPasteOpen(false)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleImportPaste}>
                    Add Parsed Medicines
                  </Button>
                </div>
              </div>
            )}

            {/* Autocomplete add bar + optional prescriber/hospital */}
            <div className="relative space-y-2.5">
              <label htmlFor="med-autocomplete" className="block text-xs font-semibold text-slate-700">
                Add medicine (with optional prescriber and hospital)
              </label>
              <div className="grid gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5 relative">
                  <Input
                    id="med-autocomplete"
                    value={medInput}
                    onChange={(e) => setMedInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMedicine();
                      }
                    }}
                    placeholder="e.g., Warfarin, Brufen 400mg..."
                  />
                  {medSuggestions.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
                      {medSuggestions.map((s) => (
                        <button
                          key={`${s.insert}-${s.label}`}
                          type="button"
                          onClick={() => handleAddMedicine(s.insert)}
                          className="flex w-full items-center justify-between px-3.5 py-2 text-left text-sm hover:bg-medical-50"
                        >
                          <span className="font-medium text-slate-900">{s.label}</span>
                          <span className="text-xs text-slate-500">{s.sub}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-3">
                  <Input
                    value={medPrescriber}
                    onChange={(e) => setMedPrescriber(e.target.value)}
                    placeholder="Prescribed by (e.g. Dr. Mehta)"
                    aria-label="Prescribed by"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    value={medHospital}
                    onChange={(e) => setMedHospital(e.target.value)}
                    placeholder="Hospital / Clinic"
                    aria-label="Hospital or clinic"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Button onClick={() => handleAddMedicine()} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Add</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Entered medicine list */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Entered Medicines ({medEntries.length})
              </p>
              {medEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No medicines added yet. Use the search bar above, paste a list, or click "Load sample patient".
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {medEntries.map((entry, idx) => (
                    <div
                      key={`${entry.name}-${idx}`}
                      className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0 sm:w-56">
                        <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {entry.name}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[140px]">
                          <Stethoscope
                            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <Input
                            value={entry.prescriber}
                            onChange={(e) => updateMedEntryField(idx, 'prescriber', e.target.value)}
                            placeholder="Prescribed by"
                            aria-label={`Prescribed by for ${entry.name}`}
                            className="h-8 pl-8 text-xs"
                          />
                        </div>
                        <div className="relative flex-1 min-w-[140px]">
                          <Building2
                            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <Input
                            value={entry.hospital}
                            onChange={(e) => updateMedEntryField(idx, 'hospital', e.target.value)}
                            placeholder="Hospital / Clinic"
                            aria-label={`Hospital for ${entry.name}`}
                            className="h-8 pl-8 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setMedEntries((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          aria-label={`Remove ${entry.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {stepError && (
              <p role="alert" className="text-xs font-semibold text-red-700">
                {stepError}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
              <Button onClick={goToStep3}>
                Next: Review Name Matching
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Name-Matching Review */}
      {step === 3 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-slate-900">
              Step 3: Name-Matching Review
            </h2>
            <p className="text-xs text-slate-500">
              High-confidence matches (≥ 85%) are auto-accepted. Low-confidence entries are flagged "Needs manual review" and will NEVER be used as confirmed safety findings.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {needsReviewMatches.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {needsReviewMatches.length}{' '}
                    {needsReviewMatches.length === 1 ? 'medicine requires' : 'medicines require'} manual review
                  </p>
                  <p className="mt-0.5">
                    Uncertain entries are excluded from automated checks and automatically added to the Manual Review Queue so MedSafe never guesses.
                  </p>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Entered Name</th>
                    <th className="px-4 py-3">Prescribed By / Hospital</th>
                    <th className="px-4 py-3">Matched Generic</th>
                    <th className="px-4 py-3">Match Method</th>
                    <th className="px-4 py-3">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {matchResults.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {m.originalInput}
                        <span className="block font-mono text-[11px] text-slate-400">
                          {m.normalizedInput || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {m.prescriber || m.hospital ? (
                          <span>
                            {m.prescriber || 'Unspecified'}
                            {m.hospital ? ` · ${m.hospital}` : ''}
                          </span>
                        ) : (
                          'Not recorded'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {m.matchedMedicine ? (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {m.matchedMedicine.genericName}
                            </span>
                            <span className="block text-xs text-slate-500">
                              {m.matchedMedicine.drugClass}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-amber-800">
                            Not matched (queued for review)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">
                        {m.matchedVia.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3">
                        <ConfidenceBadge confidence={m.confidence} status={m.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Medicine List
              </Button>
              <Button onClick={() => setStep(4)}>
                Next: Confirm & Run Check
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Run Check */}
      {step === 4 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-slate-900">Step 4: Ready to Run Safety Check</h2>
            <p className="text-xs text-slate-500">
              Confirm the patient summary and matched medication scope below.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Patient Summary
                </p>
                <p>
                  <strong>ID:</strong> {patientId || 'Ad-hoc check'}
                </p>
                <p>
                  <strong>Age / Weight:</strong> {age || 'Not provided'} yrs · {weightKg || 'Not provided'} kg
                </p>
                <p>
                  <strong>eGFR:</strong> {egfr ? `${egfr} mL/min/1.73m²` : 'Not provided (renal check skipped)'}
                </p>
                <p>
                  <strong>Pregnancy Status:</strong> {pregnancyStatus}
                </p>
                <p>
                  <strong>Diagnoses:</strong> {diagnoses.length > 0 ? diagnoses.join(', ') : 'None entered'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Medication Verification Scope
                </p>
                <div className="flex items-center gap-2 text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>{acceptedMatches.length}</strong> medicines matched and ready to check
                  </span>
                </div>
                {needsReviewMatches.length > 0 && (
                  <div className="flex items-center gap-2 text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>{needsReviewMatches.length}</strong> unmatched medicines will NOT be checked and will go to Manual Review Queue
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {acceptedMatches.map((m) => (
                    <Badge key={m.id} className="bg-white border border-slate-200 text-slate-800">
                      {m.matchedMedicine?.genericName}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(3)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Name Matching
              </Button>
              <Button size="lg" onClick={handleRunSafetyCheck}>
                Run Safety Check
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
