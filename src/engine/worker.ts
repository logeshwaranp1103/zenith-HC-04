/// <reference lib="webworker" />
import { evaluateDataset } from './evaluator';
import { AUTO_ACCEPT_CONFIDENCE_THRESHOLD } from './matcher';
import type {
  EvaluationMetrics,
  HiddenLabel,
  InteractionRule,
  Medicine,
  NearMissCase,
  PatientRecord,
} from './types';

export interface WorkerRequest {
  type: 'run_evaluation';
  payload: {
    patients: PatientRecord[];
    hiddenLabels: HiddenLabel[];
    nearMisses: NearMissCase[];
    medicines: Medicine[];
    interactions: InteractionRule[];
    confidenceThreshold?: number;
  };
}

export type WorkerResponse =
  | { type: 'progress'; processed: number; total: number }
  | { type: 'result'; metrics: EvaluationMetrics }
  | { type: 'error'; message: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type !== 'run_evaluation') return;

  try {
    const {
      patients,
      hiddenLabels,
      nearMisses,
      medicines,
      interactions,
      confidenceThreshold = AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
    } = msg.payload;
    const metrics = evaluateDataset(
      patients,
      hiddenLabels,
      nearMisses,
      medicines,
      interactions,
      (processed, total) => {
        self.postMessage({ type: 'progress', processed, total } satisfies WorkerResponse);
      },
      confidenceThreshold
    );
    self.postMessage({ type: 'result', metrics } satisfies WorkerResponse);
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'Unknown worker error',
    } satisfies WorkerResponse);
  }
};
