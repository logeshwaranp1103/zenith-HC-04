import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import { Button } from './ui';

interface TourStep {
  title: string;
  route: string;
  targetLabel: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: '1. Multi-Prescriber Problem & Dashboard',
    route: '/dashboard',
    targetLabel: 'Dashboard Overview',
    description:
      'Patients collect prescriptions from different doctors and hospitals over time. Search PT-0001 or click "Load sample patient" to see how fragmented prescriptions converge into one check.',
  },
  {
    title: '2. Prescriber Tracking & Completeness Meter',
    route: '/check/new?sample=1',
    targetLabel: '4-Step Wizard (Steps 1–2)',
    description:
      'Enter patient parameters (watching the live Data Completeness bar prompt for missing eGFR, weight, or pregnancy status) and record "Prescribed by" + "Hospital" on each medicine.',
  },
  {
    title: '3. Evidence Trail & What-If Simulator',
    route: '/dashboard',
    targetLabel: 'Prioritised Safety Report',
    description:
      'Every alert displays "Why this alert?" with the exact CSV row used (zero invented rules), highlights cross-prescriber conflicts, and lets you simulate stopping/replacing a medicine before vs. after.',
  },
  {
    title: '4. Confidence Threshold Trade-Off & Missed Cases',
    route: '/evaluation',
    targetLabel: 'Evaluation Dashboard',
    description:
      'Adjust the confidence slider (default 85%) in the Web Worker benchmark over 5,000 patients to inspect matching accuracy vs. manual-review volume, the 2×2 confusion matrix, and missed near-miss cases.',
  },
  {
    title: '5. Selective Sharing with Patient Portal',
    route: '/review-queue',
    targetLabel: 'Manual Review & Patient Handoff',
    description:
      'Resolve uncertain matches in the Manual Review Queue, click "Share with patient" on selected alerts, then sign in as patient@medsafe.demo (Demo@1234) to see plain-language notes and Tamil/Hindi translation.',
  },
];

export function DemoTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const navigate = useNavigate();

  if (!open) return null;

  const step = TOUR_STEPS[idx];

  const handleGoToStep = (nextIdx: number) => {
    setIdx(nextIdx);
    navigate(TOUR_STEPS[nextIdx].route);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick guide"
      className="no-print fixed bottom-5 right-5 z-50 w-[calc(100%-2.5rem)] max-w-md rounded-2xl border border-medical-300 bg-white p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-medical-700">
              Quick Guide · Step {idx + 1} of {TOUR_STEPS.length}
            </p>
            <h2 className="text-sm font-bold text-slate-900">{step.title}</h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick guide"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 border border-slate-100">
        <p className="mb-1 font-semibold text-slate-900">Focus: {step.targetLabel}</p>
        <p>{step.description}</p>
      </div>

      <div className="mt-3 flex gap-1">
        {TOUR_STEPS.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleGoToStep(i)}
            aria-label={`Jump to step ${i + 1}`}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i === idx ? 'bg-medical-600' : 'bg-slate-200 hover:bg-slate-300'
            }`}
          />
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={idx === 0}
          onClick={() => handleGoToStep(idx - 1)}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate(step.route)}
        >
          Open Page
        </Button>

        {idx < TOUR_STEPS.length - 1 ? (
          <Button size="sm" onClick={() => handleGoToStep(idx + 1)}>
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        )}
      </div>
    </div>
  );
}
