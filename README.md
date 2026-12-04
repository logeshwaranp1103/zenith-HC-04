# MedSafe – Second Pair of Eyes

**MedSafe – Second Pair of Eyes** is a frontend-only clinical medication safety review prototype built for **Hackathon HC-04**. When patients collect prescriptions from multiple doctors over time, no single clinician sees the complete medicine list. MedSafe screens the full list in the browser for four clinical risks without any backend or server database:

1. **Drug Interactions** — pairwise lookup against `interactions.csv`
2. **Duplicate / Overlapping Therapy** — shared `drug_class`, duplicate active ingredients, or overlapping `therapeutic_purpose` from `medicines.csv`
3. **Renal Dose Concerns** — strictly uses dataset `renal_adjustment_flag` and `renal_egfr_threshold` (never invents cutoffs; flags threshold-free renal drugs for manual dose review when eGFR is reduced)
4. **Contraindications** — patient diagnoses and pregnancy status vs. dataset contraindications and pregnancy categories

> **Clinical Disclaimer:** This application is designed only to support clinical review. A qualified clinician must make the final decision. It does not replace professional medical judgement.

---

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (typically `http://localhost:5173`).

### Other Scripts
- `npm test` — Run Vitest unit tests for name normalization, fuzzy matching, all four safety checks, and 5,000-patient evaluation
- `npm run build` — Type-check with `tsc -b` and build production bundle with Vite
- `npm run generate:data` — Deterministically regenerate mock CSV files in `/public/data/`

---

## Demo Accounts (Client-Side Prototype Auth)

| Role | Email | Password | Profile | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Doctor** | `doctor@medsafe.demo` | `Demo@1234` | Dr. Priya Nair, Attending Physician | Run safety checks, review/acknowledge/dismiss/flag alerts, share alerts with patient, resolve Manual Review Queue, inspect Evaluation Dashboard |
| **Patient** | `patient@medsafe.demo` | `Demo@1234` | Arjun Kumar (linked to `PT-0001`) | Read-only **My Medicines** list and **Notes from my doctor** (only alerts explicitly shared by the doctor) |

*(Use the **Doctor / Patient** role switch and **Use this account** cards on the Login page for one-click autofill.)*

---

## 3-Minute Demo Script

1. **Login as Doctor (`0:00 – 0:25`)**
   - On `/login`, inspect the split-screen clinical design and click **Use this account** on the **Doctor** card (`doctor@medsafe.demo` / `Demo@1234`), then click **Sign in**.
   - On `/dashboard`, show the severity summary cards, equal-height **Patient Search** and **Recent Safety Checks** cards, and the 5-step **How MedSafe works** strip.

2. **Load Patient `PT-0001` or Sample Patient (`0:25 – 0:50`)**
   - In **Patient Search**, type `PT-0001` (Arjun Kumar's near-miss record) and click **Load in Wizard** (or click **Load sample patient** for a multi-risk preset).
   - Step 1 shows patient age, eGFR, pregnancy status, and diagnoses; Step 2 shows medicines across prescribers (`Warfrin 5mg`, `Brufen 400mg`, `Lipitor`).

3. **Name-Matching Review (`0:50 – 1:15`)**
   - Click **Next: Review Name Matching**.
   - Show how brand names and minor typos match cleanly (`>= 85%` auto-accepted), while low-confidence entries are held in **Needs manual review** and never guessed.

4. **Prioritised Safety Report & Sharing with Patient (`1:15 – 2:05`)**
   - Click **Next: Confirm & Run Check** → **Run Safety Check**.
   - Review the **Coverage Summary** (what was and was not checked) and alerts ordered **Critical → High → Moderate → Low**.
   - Click **Acknowledge** and **Share with patient** on a key alert (e.g., `Warfarin + Ibuprofen`), and optionally click **Export PDF**.
   - Open **Manual Review Queue** if an unmatched item is pending and resolve it directly as Doctor.

5. **Evaluation Dashboard & Patient View (`2:05 – 3:00`)**
   - Open **Evaluation** in the sidebar and click **Run 5,000-Patient Evaluation** to run the Web Worker benchmark across all 5,000 patients and 300 near-misses.
   - Sign out, switch to **Patient** on `/login`, click **Use this account** (`patient@medsafe.demo` / `Demo@1234`), and sign in.
   - Show the safety banner (*"Do not stop or change any medicine without speaking to your doctor."*), the read-only **My Medicines** list for `PT-0001`, and **Notes from my doctor** displaying only the alert(s) the doctor chose to share in plain language.

---

## Folder Structure

```text
/public/data/       # CSV datasets (medicines, interactions, patients, hidden_labels, near_misses)
/scripts/           # Deterministic mock CSV generator
/src/engine/        # Pure TypeScript matching, safety checks, evaluator, Web Worker, Vitest tests
/src/store/         # Zustand stores (auth, dataset loading, localStorage workflow & shared notes)
/src/components/    # Accessible clinical UI primitives, AlertCard, badges, PDF export, AppLayout
/src/pages/         # Doctor pages (Dashboard, Wizard, Report, Review Queue, Evaluation) + Patient pages (My Medicines, Notes from my doctor) + Login
/docs/              # Architecture & future backend integration notes
```

---

## Adding a Backend Later

Because all clinical matching and rule evaluation live in pure TypeScript under `/src/engine` with clean store boundaries in `/src/store`, a backend can be introduced incrementally without rewriting the UI:
- Replace `authStore` hard-coded accounts with OIDC / SMART on FHIR or hospital SSO + patient portal tokens.
- Replace `datasetStore` CSV fetching with a versioned Pharmacology Rule API (e.g., PostgreSQL + RxNorm / SNOMED CT terminology service).
- Replace `workflowStore` `localStorage` persistence with REST/GraphQL endpoints storing signed clinician audit logs and patient-shared care notes.
