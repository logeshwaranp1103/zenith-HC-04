# MedSafe Architecture & Backend Migration Notes

## 1. Pure Engine Isolation (`/src/engine`)
All domain logic has zero React or browser DOM dependencies:
- `normalizer.ts`: deterministic string normalization (case, punctuation, trailing dosage/form stripping) and multi-line list parsing.
- `csvAdapter.ts`: header-tolerant adapter supporting varied organiser CSV column aliases.
- `matcher.ts`: 3-stage pipeline (`exact generic` → `exact brand` → `fastest-levenshtein` fuzzy match). Entries scoring `< 85` are strictly held as `needs_manual_review` with top 3 candidates and are excluded from automated safety checks.
- `checks.ts`: isolated pure functions for Interactions, Duplicate Therapy, Renal Dose Concerns, and Contraindications.
- `safetyEngine.ts`: orchestrates checks, sorts `Critical > High > Moderate > Low`, computes transparent coverage/non-coverage notes, and enforces the exact empty-state phrasing (`"No issue was identified in the information checked."`).
- `evaluator.ts` & `worker.ts`: runs batch evaluation across 5,000 patients in a dedicated ES module Web Worker with batched progress reporting.

## 2. Client-Side Persistence (`/src/store`)
- **Session (`localStorage`)**: `medsafe_auth_session_v1`
- **Workflow & Audit Decisions (`localStorage`)**: `medsafe_workflow_v1`
- **Uploaded CSV Overrides (`IndexedDB`)**: `medsafe_datasets_v1`

## 3. Production Backend Integration Path
1. **Authentication & RBAC**: Swap `authStore` with OAuth2/OIDC (SMART on FHIR) and enforce clinician role claims server-side.
2. **EHR Integration**: Pre-populate Step 1 & Step 2 via FHIR `Patient`, `Condition`, `Observation` (eGFR), and `MedicationRequest` / `MedicationStatement` resources.
3. **Immutable Audit Log**: Persist alert acknowledgements, dismissal reasons, and pharmacist queue resolutions to an append-only backend audit log with clinician signatures.
4. **Terminology & Formulary Sync**: Serve versioned drug monographs and interaction pairs from a centrally curated clinical database while keeping `/src/engine` as a shared validation library.
