import { distance } from 'fastest-levenshtein';
import { normalizeMedicineName } from './normalizer';
import type { MatchCandidate, Medicine, MedicineMatchResult, MedicineSourceMeta } from './types';

export const AUTO_ACCEPT_CONFIDENCE_THRESHOLD = 85;

export interface MedicineIndex {
  medicines: Medicine[];
  exactGeneric: Map<string, Medicine>;
  exactBrand: Map<string, Medicine[]>;
  searchableTerms: Array<{
    normalizedTerm: string;
    rawTerm: string;
    via: 'generic' | 'brand';
    medicine: Medicine;
  }>;
}

export function buildMedicineIndex(medicines: Medicine[]): MedicineIndex {
  const exactGeneric = new Map<string, Medicine>();
  const exactBrand = new Map<string, Medicine[]>();
  const searchableTerms: MedicineIndex['searchableTerms'] = [];

  for (const med of medicines) {
    const normGen = normalizeMedicineName(med.genericName);
    if (normGen) {
      exactGeneric.set(normGen, med);
      searchableTerms.push({
        normalizedTerm: normGen,
        rawTerm: med.genericName,
        via: 'generic',
        medicine: med,
      });
    }

    for (const brand of med.commonBrands) {
      const normBrand = normalizeMedicineName(brand);
      if (!normBrand) continue;
      const existing = exactBrand.get(normBrand) || [];
      existing.push(med);
      exactBrand.set(normBrand, existing);
      searchableTerms.push({
        normalizedTerm: normBrand,
        rawTerm: brand,
        via: 'brand',
        medicine: med,
      });
    }
  }

  return { medicines, exactGeneric, exactBrand, searchableTerms };
}

/**
 * Computes a normalized Levenshtein + prefix/token similarity score in [0, 100].
 */
export function computeNameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 100;

  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;

  const editDist = distance(a, b);
  let score = ((maxLen - editDist) / maxLen) * 100;

  // Small prefix bonus when first 3+ chars align (helps realistic spelling mistakes like warfrin -> warfarin)
  if (a.length >= 3 && b.length >= 3 && a.slice(0, 3) === b.slice(0, 3)) {
    score = Math.min(96, score + 4);
  }

  // Guard short strings so random 3-4 letter inputs don't falsely hit high confidence
  if (Math.min(a.length, b.length) <= 4 && editDist >= 2) {
    score = Math.min(score, 65);
  }

  // Cap fuzzy scores below exact matches
  return Math.max(0, Math.min(96, Math.round(score)));
}

/**
 * Matches a single entered medicine string against the medicine index.
 * - Exact generic -> 100 (auto-accepted)
 * - Exact brand (unambiguous) -> 98 (auto-accepted)
 * - Fuzzy match >= 85 -> auto-accepted
 * - Below 85 -> Needs manual review with top 3 candidates, NEVER auto-accepted
 */
export function matchMedicineName(
  rawInput: string,
  index: MedicineIndex,
  itemId?: string,
  confidenceThreshold = AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
  sourceMeta?: MedicineSourceMeta
): MedicineMatchResult {
  const id = itemId || `match-${Math.random().toString(36).slice(2, 9)}`;
  const normalizedInput = normalizeMedicineName(rawInput);
  const prescriber = sourceMeta?.prescriber?.trim() || undefined;
  const hospital = sourceMeta?.hospital?.trim() || undefined;

  if (!normalizedInput) {
    return {
      id,
      originalInput: rawInput,
      normalizedInput: '',
      status: 'needs_manual_review',
      confidence: 0,
      matchedMedicine: null,
      matchedVia: 'unmatched',
      candidates: [],
      prescriber,
      hospital,
    };
  }

  // 1. Exact generic match
  const exactGen = index.exactGeneric.get(normalizedInput);
  if (exactGen && 100 >= confidenceThreshold) {
    return {
      id,
      originalInput: rawInput,
      normalizedInput,
      status: 'auto_accepted',
      confidence: 100,
      matchedMedicine: exactGen,
      matchedVia: 'generic',
      candidates: [
        {
          medicine: exactGen,
          matchedVia: 'generic',
          matchedTerm: exactGen.genericName,
          confidence: 100,
        },
      ],
      prescriber,
      hospital,
    };
  }

  // 2. Exact brand-to-generic mapping
  const brandHits = index.exactBrand.get(normalizedInput);
  if (brandHits && brandHits.length === 1 && 98 >= confidenceThreshold) {
    const hit = brandHits[0];
    return {
      id,
      originalInput: rawInput,
      normalizedInput,
      status: 'auto_accepted',
      confidence: 98,
      matchedMedicine: hit,
      matchedVia: 'brand',
      candidates: [
        {
          medicine: hit,
          matchedVia: 'brand',
          matchedTerm: rawInput.trim(),
          confidence: 98,
        },
      ],
      prescriber,
      hospital,
    };
  }

  // 3. Fuzzy match across generics and brands, deduplicating by medicine id (keep highest score per medicine)
  const bestByMedicine = new Map<string, MatchCandidate>();

  for (const term of index.searchableTerms) {
    // Fast length-difference prune when input is long enough
    if (Math.abs(term.normalizedTerm.length - normalizedInput.length) > Math.max(4, Math.floor(normalizedInput.length * 0.55))) {
      continue;
    }

    const score = computeNameSimilarity(normalizedInput, term.normalizedTerm);
    if (score < 45) continue;

    const existing = bestByMedicine.get(term.medicine.id);
    if (!existing || score > existing.confidence) {
      bestByMedicine.set(term.medicine.id, {
        medicine: term.medicine,
        matchedVia: term.via,
        matchedTerm: term.rawTerm,
        confidence: score,
      });
    }
  }

  const topCandidates = Array.from(bestByMedicine.values())
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);

  const best = topCandidates[0];

  // If ambiguous brand hit (>1 generic shares exact brand), keep top candidates for manual review
  if (brandHits && brandHits.length > 1) {
    const ambiguousCandidates: MatchCandidate[] = brandHits.slice(0, 3).map((m) => ({
      medicine: m,
      matchedVia: 'brand',
      matchedTerm: rawInput.trim(),
      confidence: 75,
    }));
    return {
      id,
      originalInput: rawInput,
      normalizedInput,
      status: 'needs_manual_review',
      confidence: 75,
      matchedMedicine: null,
      matchedVia: 'unmatched',
      candidates: ambiguousCandidates,
      prescriber,
      hospital,
    };
  }

  if (best && best.confidence >= confidenceThreshold) {
    return {
      id,
      originalInput: rawInput,
      normalizedInput,
      status: 'auto_accepted',
      confidence: best.confidence,
      matchedMedicine: best.medicine,
      matchedVia: best.matchedVia === 'brand' ? 'fuzzy_brand' : 'fuzzy_generic',
      candidates: topCandidates,
      prescriber,
      hospital,
    };
  }

  return {
    id,
    originalInput: rawInput,
    normalizedInput,
    status: 'needs_manual_review',
    confidence: best ? best.confidence : 0,
    matchedMedicine: null,
    matchedVia: 'unmatched',
    candidates: topCandidates,
    prescriber,
    hospital,
  };
}

export function matchMedicineList(
  inputs: string[],
  index: MedicineIndex,
  confidenceThreshold = AUTO_ACCEPT_CONFIDENCE_THRESHOLD,
  sources?: MedicineSourceMeta[]
): MedicineMatchResult[] {
  return inputs
    .map((raw, idx) => ({ raw: raw.trim(), source: sources?.[idx] }))
    .filter((item) => Boolean(item.raw))
    .map((item, i) =>
      matchMedicineName(
        item.raw,
        index,
        `med-${i + 1}-${normalizeMedicineName(item.raw) || 'raw'}`,
        confidenceThreshold,
        item.source
      )
    );
}
