/**
 * Deterministic mock CSV dataset generator for MedSafe – Second Pair of Eyes.
 * Generates /public/data/{medicines,interactions,patients,hidden_labels,near_misses}.csv
 * and /public/data/manifest.json whenever organiser datasets are absent.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/data');

// Mulberry32 deterministic PRNG
function createRng(seed = 20260412) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = createRng(4042026);
const randInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

function csvEscape(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h] ?? '')).join(','));
  }
  return lines.join('\n') + '\n';
}

// Core clinically grounded anchor medicines
const ANCHOR_MEDICINES = [
  // Anticoagulants & Antiplatelets
  ['Warfarin', 'Anticoagulant', 'Thromboembolism prophylaxis', 'Coumadin;Jantoven', 'false', '', 'X', 'Active Bleeding;Severe Thrombocytopenia;Pregnancy', 'Fall Risk'],
  ['Apixaban', 'Anticoagulant', 'Thromboembolism prophylaxis', 'Eliquis', 'true', '25', 'D', 'Active Bleeding', 'Chronic Kidney Disease'],
  ['Rivaroxaban', 'Anticoagulant', 'Thromboembolism prophylaxis', 'Xarelto', 'true', '30', 'D', 'Active Bleeding;Severe Hepatic Impairment', 'Chronic Kidney Disease'],
  ['Dabigatran', 'Anticoagulant', 'Thromboembolism prophylaxis', 'Pradaxa', 'true', '30', 'C', 'Active Bleeding;Mechanical Heart Valve', 'Chronic Kidney Disease'],
  ['Enoxaparin', 'Anticoagulant', 'Thromboembolism prophylaxis', 'Lovenox', 'true', '30', 'B', 'Active Bleeding;Heparin-Induced Thrombocytopenia', 'Chronic Kidney Disease'],
  ['Aspirin', 'Antiplatelet', 'Cardiovascular prophylaxis', 'Ecosprin;Bayer Aspirin;Disprin', 'true', '10', 'D', 'Active Peptic Ulcer;Bleeding Disorder;Aspirin-Sensitive Asthma', 'Asthma;Gastritis'],
  ['Clopidogrel', 'Antiplatelet', 'Cardiovascular prophylaxis', 'Plavix;Clopilet', 'false', '', 'B', 'Active Bleeding;Active Peptic Ulcer', ''],
  ['Ticagrelor', 'Antiplatelet', 'Cardiovascular prophylaxis', 'Brilinta', 'false', '', 'C', 'Active Bleeding;Intracranial Hemorrhage History', 'Bradycardia'],
  ['Prasugrel', 'Antiplatelet', 'Cardiovascular prophylaxis', 'Effient', 'false', '', 'B', 'Active Bleeding;Prior Stroke or TIA', ''],

  // NSAIDs & Analgesics
  ['Ibuprofen', 'NSAID', 'Pain and inflammation relief', 'Brufen;Advil;Motrin', 'true', '30', 'D', 'Active Peptic Ulcer;Severe Heart Failure;Chronic Kidney Disease', 'Hypertension;Asthma'],
  ['Naproxen', 'NSAID', 'Pain and inflammation relief', 'Aleve;Naprosyn', 'true', '30', 'D', 'Active Peptic Ulcer;Severe Heart Failure;Chronic Kidney Disease', 'Hypertension'],
  ['Diclofenac', 'NSAID', 'Pain and inflammation relief', 'Voltaren;Voveran', 'true', '30', 'D', 'Active Peptic Ulcer;Severe Heart Failure;Ischemic Heart Disease', 'Chronic Kidney Disease;Hypertension'],
  ['Ketorolac', 'NSAID', 'Acute pain relief', 'Toradol', 'true', '30', 'D', 'Active Peptic Ulcer;Chronic Kidney Disease;Active Bleeding', ''],
  ['Celecoxib', 'NSAID', 'Pain and inflammation relief', 'Celebrex', 'true', '30', 'D', 'Ischemic Heart Disease;Severe Heart Failure', 'Chronic Kidney Disease'],
  ['Meloxicam', 'NSAID', 'Pain and inflammation relief', 'Mobic', 'true', '30', 'D', 'Active Peptic Ulcer;Severe Heart Failure', 'Chronic Kidney Disease'],
  ['Paracetamol', 'Analgesic', 'Pain and fever relief', 'Tylenol;Panadol;Crocin;Dolo', 'false', '', 'B', 'Severe Hepatic Impairment', 'Chronic Alcohol Use'],
  ['Tramadol', 'Opioid Analgesic', 'Moderate to severe pain relief', 'Ultram;Tramal', 'true', '30', 'C', 'Severe Respiratory Depression;Epilepsy', 'Chronic Kidney Disease'],
  ['Morphine', 'Opioid Analgesic', 'Severe pain relief', 'MS Contin;Oramorph', 'true', '', 'C', 'Severe Respiratory Depression;Paralytic Ileus', 'COPD'],
  ['Codeine', 'Opioid Analgesic', 'Pain and cough relief', 'Tylenol-3;Codamol', 'true', '30', 'C', 'Severe Respiratory Depression', ''],
  ['Oxycodone', 'Opioid Analgesic', 'Severe pain relief', 'OxyContin;Percocet', 'true', '', 'B', 'Severe Respiratory Depression', 'COPD'],

  // Antidiabetics
  ['Metformin', 'Biguanide', 'Glycemic control in type 2 diabetes', 'Glucophage;Glycomet', 'true', '30', 'B', 'Severe Renal Impairment;Metabolic Acidosis', 'Chronic Kidney Disease;Heart Failure'],
  ['Glimepiride', 'Sulfonylurea', 'Glycemic control in type 2 diabetes', 'Amaryl', 'true', '', 'C', 'Type 1 Diabetes;Diabetic Ketoacidosis', 'Chronic Kidney Disease'],
  ['Gliclazide', 'Sulfonylurea', 'Glycemic control in type 2 diabetes', 'Diamicron', 'true', '30', 'C', 'Type 1 Diabetes;Severe Hepatic Impairment', ''],
  ['Glipizide', 'Sulfonylurea', 'Glycemic control in type 2 diabetes', 'Glucotrol', 'false', '', 'C', 'Diabetic Ketoacidosis', ''],
  ['Sitagliptin', 'DPP-4 Inhibitor', 'Glycemic control in type 2 diabetes', 'Januvia', 'true', '45', 'B', 'History of Pancreatitis', 'Chronic Kidney Disease'],
  ['Empagliflozin', 'SGLT2 Inhibitor', 'Glycemic control and heart failure', 'Jardiance', 'true', '20', 'C', 'Type 1 Diabetes;Diabetic Ketoacidosis', 'Recurrent UTI'],
  ['Dapagliflozin', 'SGLT2 Inhibitor', 'Glycemic control and heart failure', 'Farxiga;Forxiga', 'true', '25', 'C', 'Type 1 Diabetes;Diabetic Ketoacidosis', 'Recurrent UTI'],
  ['Insulin Glargine', 'Basal Insulin', 'Glycemic control', 'Lantus;Basaglar', 'true', '', 'C', 'Hypoglycemia', ''],
  ['Pioglitazone', 'Thiazolidinedione', 'Glycemic control in type 2 diabetes', 'Actos', 'false', '', 'C', 'Severe Heart Failure;Bladder Cancer', 'Osteoporosis'],

  // Cardiovascular: ACEi, ARBs, Beta Blockers, CCBs, Diuretics, Statins
  ['Lisinopril', 'ACE Inhibitor', 'Blood pressure and heart failure control', 'Zestril;Prinivil', 'true', '30', 'D', 'History of Angioedema;Bilateral Renal Artery Stenosis;Pregnancy', 'Hyperkalemia;Chronic Kidney Disease'],
  ['Enalapril', 'ACE Inhibitor', 'Blood pressure and heart failure control', 'Vasotec;Envas', 'true', '30', 'D', 'History of Angioedema;Pregnancy', 'Hyperkalemia;Chronic Kidney Disease'],
  ['Ramipril', 'ACE Inhibitor', 'Blood pressure and heart failure control', 'Altace;Cardace', 'true', '30', 'D', 'History of Angioedema;Pregnancy', 'Hyperkalemia'],
  ['Losartan', 'ARB', 'Blood pressure and renal protection', 'Cozaar;Losacar', 'false', '', 'D', 'Pregnancy;Bilateral Renal Artery Stenosis', 'Hyperkalemia'],
  ['Valsartan', 'ARB', 'Blood pressure and heart failure control', 'Diovan', 'false', '', 'D', 'Pregnancy', 'Hyperkalemia'],
  ['Telmisartan', 'ARB', 'Blood pressure control', 'Micardis;Telma', 'false', '', 'D', 'Pregnancy;Biliary Obstruction', 'Hyperkalemia'],
  ['Amlodipine', 'Calcium Channel Blocker', 'Blood pressure and angina control', 'Norvasc;Amlong', 'false', '', 'C', 'Severe Hypotension;Cardiogenic Shock', 'Heart Failure'],
  ['Nifedipine', 'Calcium Channel Blocker', 'Blood pressure and angina control', 'Adalat;Procardia', 'false', '', 'C', 'Severe Aortic Stenosis;Cardiogenic Shock', ''],
  ['Diltiazem', 'Calcium Channel Blocker', 'Rate and blood pressure control', 'Cardizem;Dilzem', 'false', '', 'C', 'Second- or Third-Degree AV Block;Sick Sinus Syndrome', 'Heart Failure;Bradycardia'],
  ['Verapamil', 'Calcium Channel Blocker', 'Rate and blood pressure control', 'Calan;Isoptin', 'false', '', 'C', 'Severe Heart Failure;Second- or Third-Degree AV Block', 'Bradycardia'],
  ['Metoprolol', 'Beta Blocker', 'Blood pressure and rate control', 'Lopressor;Toprol;Betaloc', 'false', '', 'C', 'Severe Bradycardia;Cardiogenic Shock;Second- or Third-Degree AV Block', 'Asthma;COPD'],
  ['Propranolol', 'Beta Blocker', 'Blood pressure, tremor, and migraine prophylaxis', 'Inderal', 'false', '', 'C', 'Asthma;Severe Bradycardia;Cardiogenic Shock', 'COPD;Diabetes'],
  ['Carvedilol', 'Beta Blocker', 'Heart failure and blood pressure control', 'Coreg;Carca', 'false', '', 'C', 'Asthma;Decompensated Heart Failure;Severe Bradycardia', 'COPD'],
  ['Atenolol', 'Beta Blocker', 'Blood pressure and angina control', 'Tenormin;Aten', 'true', '35', 'D', 'Severe Bradycardia;Cardiogenic Shock', 'Asthma;Chronic Kidney Disease'],
  ['Bisoprolol', 'Beta Blocker', 'Heart failure and blood pressure control', 'Zebeta;Concor', 'true', '20', 'C', 'Severe Bradycardia;Cardiogenic Shock', 'Asthma'],
  ['Furosemide', 'Loop Diuretic', 'Fluid overload and edema management', 'Lasix;Frusenex', 'false', '', 'C', 'Anuria;Severe Hypokalemia', 'Gout;Hypotension'],
  ['Torsemide', 'Loop Diuretic', 'Fluid overload and edema management', 'Demadex;Dytor', 'false', '', 'B', 'Anuria', 'Gout'],
  ['Hydrochlorothiazide', 'Thiazide Diuretic', 'Blood pressure and mild edema control', 'Microzide;Aquazide', 'true', '30', 'B', 'Anuria;Sulfonamide Allergy', 'Gout;Hyponatremia'],
  ['Spironolactone', 'Potassium-Sparing Diuretic', 'Heart failure and resistant hypertension', 'Aldactone', 'true', '30', 'D', 'Hyperkalemia;Addison Disease;Anuria', 'Chronic Kidney Disease'],
  ['Atorvastatin', 'Statin', 'Lipid lowering and cardiovascular risk reduction', 'Lipitor;Atorva', 'false', '', 'X', 'Active Liver Disease;Pregnancy', ''],
  ['Rosuvastatin', 'Statin', 'Lipid lowering and cardiovascular risk reduction', 'Crestor;Rosuvas', 'true', '30', 'X', 'Active Liver Disease;Pregnancy', 'Chronic Kidney Disease'],
  ['Simvastatin', 'Statin', 'Lipid lowering and cardiovascular risk reduction', 'Zocor;Simcard', 'true', '30', 'X', 'Active Liver Disease;Pregnancy', ''],
  ['Digoxin', 'Cardiac Glycoside', 'Heart failure and atrial fibrillation rate control', 'Lanoxin', 'true', '50', 'C', 'Ventricular Fibrillation;Hypertrophic Cardiomyopathy', 'Chronic Kidney Disease;Hypokalemia;Bradycardia'],
  ['Amiodarone', 'Antiarrhythmic', 'Ventricular and atrial arrhythmia control', 'Cordarone;Pacerone', 'false', '', 'D', 'Severe Sinus Node Dysfunction;Iodine Hypersensitivity;Pregnancy', 'Thyroid Disease;Pulmonary Fibrosis'],
  ['Nitroglycerin', 'Nitrate', 'Angina relief', 'Nitrostat;Nitrolingual', 'false', '', 'C', 'Severe Anemia;Increased Intracranial Pressure', 'Hypotension'],
  ['Isosorbide Mononitrate', 'Nitrate', 'Angina prophylaxis', 'Imdur;Monotrate', 'false', '', 'C', 'Severe Hypotension', ''],

  // Antimicrobials
  ['Amoxicillin', 'Penicillin Antibiotic', 'Bacterial infection treatment', 'Amoxil;Mox', 'true', '30', 'B', 'Penicillin Allergy', ''],
  ['Amoxicillin-Clavulanate', 'Penicillin Antibiotic', 'Broad-spectrum bacterial infection treatment', 'Augmentin;Moxikind-CV', 'true', '30', 'B', 'Penicillin Allergy;Prior Cholestatic Jaundice', ''],
  ['Azithromycin', 'Macrolide Antibiotic', 'Bacterial infection treatment', 'Zithromax;Azithral', 'false', '', 'B', 'QT Prolongation History;Cholestatic Jaundice', 'Myasthenia Gravis'],
  ['Clarithromycin', 'Macrolide Antibiotic', 'Bacterial infection treatment', 'Biaxin;Claribid', 'true', '30', 'C', 'QT Prolongation History;Severe Hepatic Impairment', 'Chronic Kidney Disease'],
  ['Ciprofloxacin', 'Fluoroquinolone', 'Bacterial infection treatment', 'Cipro;Ciplox', 'true', '30', 'C', 'Myasthenia Gravis;Tendonitis History', 'Epilepsy;QT Prolongation History'],
  ['Levofloxacin', 'Fluoroquinolone', 'Bacterial infection treatment', 'Levaquin;Levomac', 'true', '50', 'C', 'Myasthenia Gravis;Tendonitis History', 'Epilepsy'],
  ['Trimethoprim-Sulfamethoxazole', 'Sulfonamide Antibiotic', 'Bacterial and PCP infection treatment', 'Bactrim;Septra;Cotrimoxazole', 'true', '30', 'D', 'Severe Renal Impairment;Folate Deficiency Anemia;Pregnancy', 'Hyperkalemia;G6PD Deficiency'],
  ['Fluconazole', 'Azole Antifungal', 'Fungal infection treatment', 'Diflucan;Forcan', 'true', '50', 'D', 'QT Prolongation History', 'Liver Disease'],
  ['Metronidazole', 'Nitroimidazole', 'Anaerobic and protozoal infection treatment', 'Flagyl;Metrogyl', 'false', '', 'B', 'First Trimester Pregnancy', 'Severe Hepatic Impairment'],
  ['Doxycycline', 'Tetracycline Antibiotic', 'Bacterial infection treatment', 'Vibramycin;Doxy-1', 'false', '', 'D', 'Pregnancy;Children Under 8', 'Esophagitis'],
  ['Nitrofurantoin', 'Urinary Anti-infective', 'Urinary tract infection treatment', 'Macrobid;Furadantin', 'true', '30', 'B', 'Severe Renal Impairment;G6PD Deficiency', ''],
  ['Vancomycin', 'Glycopeptide Antibiotic', 'Serious gram-positive infection treatment', 'Vancocin', 'true', '60', 'C', 'Hearing Loss Risk', 'Chronic Kidney Disease'],

  // GI, CNS, Endocrine, Respiratory, Rheumatology
  ['Omeprazole', 'Proton Pump Inhibitor', 'Gastric acid suppression', 'Prilosec;Omez', 'false', '', 'C', '', 'Osteoporosis'],
  ['Pantoprazole', 'Proton Pump Inhibitor', 'Gastric acid suppression', 'Protonix;Pan-40', 'false', '', 'B', '', ''],
  ['Esomeprazole', 'Proton Pump Inhibitor', 'Gastric acid suppression', 'Nexium;Nexpro', 'false', '', 'C', '', ''],
  ['Sertraline', 'SSRI', 'Depression and anxiety management', 'Zoloft;Sertima', 'false', '', 'C', 'Concurrent MAOI Use', 'Bleeding Disorder;Hyponatremia'],
  ['Fluoxetine', 'SSRI', 'Depression and anxiety management', 'Prozac;Fludac', 'false', '', 'C', 'Concurrent MAOI Use', 'Bleeding Disorder'],
  ['Escitalopram', 'SSRI', 'Depression and anxiety management', 'Lexapro;Nexito', 'false', '', 'C', 'QT Prolongation History;Concurrent MAOI Use', 'Hyponatremia'],
  ['Citalopram', 'SSRI', 'Depression and anxiety management', 'Celexa', 'false', '', 'C', 'QT Prolongation History', ''],
  ['Venlafaxine', 'SNRI', 'Depression and neuropathic pain management', 'Effexor;Venlor', 'true', '30', 'C', 'Uncontrolled Hypertension', 'Glaucoma'],
  ['Duloxetine', 'SNRI', 'Depression and neuropathic pain management', 'Cymbalta;Duzela', 'true', '30', 'C', 'Severe Renal Impairment;Uncontrolled Narrow-Angle Glaucoma', 'Liver Disease'],
  ['Amitriptyline', 'Tricyclic Antidepressant', 'Neuropathic pain and depression management', 'Elavil;Tryptomer', 'false', '', 'C', 'Recent Myocardial Infarction;Narrow-Angle Glaucoma', 'Benign Prostatic Hyperplasia;QT Prolongation History'],
  ['Alprazolam', 'Benzodiazepine', 'Acute anxiety management', 'Xanax;Alprax', 'false', '', 'D', 'Myasthenia Gravis;Severe Respiratory Depression;Narrow-Angle Glaucoma', 'Fall Risk'],
  ['Lorazepam', 'Benzodiazepine', 'Anxiety and seizure management', 'Ativan;Lopez', 'false', '', 'D', 'Myasthenia Gravis;Severe Respiratory Depression', 'Fall Risk'],
  ['Diazepam', 'Benzodiazepine', 'Anxiety, muscle spasm, and seizure management', 'Valium', 'false', '', 'D', 'Myasthenia Gravis;Severe Respiratory Depression;Sleep Apnea', 'Fall Risk'],
  ['Zolpidem', 'Z-Drug Hypnotic', 'Short-term insomnia management', 'Ambien;Zolfresh', 'false', '', 'C', 'Severe Hepatic Impairment;Sleep Apnea', 'Fall Risk'],
  ['Lithium', 'Mood Stabilizer', 'Bipolar disorder maintenance', 'Lithobid;Licab', 'true', '45', 'D', 'Severe Renal Impairment;Severe Dehydration;Pregnancy', 'Hyponatremia;Hypothyroidism'],
  ['Valproate', 'Antiepileptic', 'Seizure and bipolar disorder management', 'Depakote;Valparin;Sodium Valproate', 'false', '', 'X', 'Pregnancy;Severe Hepatic Impairment;Urea Cycle Disorders', ''],
  ['Carbamazepine', 'Antiepileptic', 'Seizure and trigeminal neuralgia management', 'Tegretol;Zen', 'false', '', 'D', 'Bone Marrow Depression;AV Block', 'Hyponatremia;Pregnancy'],
  ['Phenytoin', 'Antiepileptic', 'Seizure prophylaxis and control', 'Dilantin;Eptoin', 'false', '', 'D', 'Sinus Bradycardia;AV Block', 'Pregnancy;Liver Disease'],
  ['Gabapentin', 'Gabapentinoid', 'Neuropathic pain and seizure adjunct', 'Neurontin;Gabapin', 'true', '60', 'C', '', 'COPD;Chronic Kidney Disease'],
  ['Pregabalin', 'Gabapentinoid', 'Neuropathic pain and fibromyalgia management', 'Lyrica;Pregaba', 'true', '60', 'C', '', 'Heart Failure;Chronic Kidney Disease'],
  ['Levothyroxine', 'Thyroid Hormone', 'Hypothyroidism replacement', 'Synthroid;Thyronorm;Eltroxin', 'false', '', 'A', 'Uncorrected Adrenal Insufficiency;Thyrotoxicosis', 'Ischemic Heart Disease'],
  ['Methotrexate', 'DMARD', 'Rheumatoid arthritis and psoriasis management', 'Trexall;Folitrax', 'true', '30', 'X', 'Pregnancy;Severe Hepatic Impairment;Severe Renal Impairment;Immunodeficiency', ''],
  ['Allopurinol', 'Xanthine Oxidase Inhibitor', 'Gout and hyperuricemia prophylaxis', 'Zyloprim;Zyloric', 'true', '60', 'C', 'HLA-B*5801 Positive', 'Chronic Kidney Disease'],
  ['Colchicine', 'Anti-gout Agent', 'Acute gout flare treatment', 'Colcrys;Zycolchin', 'true', '30', 'C', 'Severe Renal Impairment;Severe Hepatic Impairment', ''],
  ['Prednisone', 'Corticosteroid', 'Anti-inflammatory and immunosuppression', 'Deltasone;Wysolone', 'false', '', 'C', 'Systemic Fungal Infection', 'Diabetes;Hypertension;Active Peptic Ulcer;Osteoporosis'],
  ['Albuterol', 'Short-Acting Beta Agonist', 'Acute bronchospasm relief', 'Ventolin;Asthalin;Salbutamol', 'false', '', 'C', '', 'Tachyarrhythmia'],
  ['Tiotropium', 'Long-Acting Anticholinergic', 'COPD and asthma maintenance', 'Spiriva;Tiova', 'true', '60', 'C', 'Narrow-Angle Glaucoma', 'Benign Prostatic Hyperplasia'],
  ['Montelukast', 'Leukotriene Modifier', 'Asthma and allergic rhinitis control', 'Singulair;Montair', 'false', '', 'B', '', ''],
  ['Isotretinoin', 'Retinoid', 'Severe nodular acne treatment', 'Accutane;Sotret', 'false', '', 'X', 'Pregnancy', 'Liver Disease;Hyperlipidemia'],
  ['Sildenafil', 'PDE5 Inhibitor', 'Erectile dysfunction and pulmonary hypertension', 'Viagra;Revatio', 'true', '30', 'B', 'Concurrent Nitrate Therapy;Severe Hypotension', ''],
  ['Tamsulosin', 'Alpha-1 Blocker', 'Benign prostatic hyperplasia symptom relief', 'Flomax;Urimax', 'false', '', 'B', 'Orthostatic Hypotension History', ''],
  ['Potassium Chloride', 'Electrolyte Supplement', 'Hypokalemia prevention and treatment', 'Klor-Con;Potklor', 'true', '30', 'C', 'Hyperkalemia;Severe Renal Impairment', ''],
];

// Expand to 500 medicines deterministically across clinical classes
const EXPANSION_CLASSES = [
  { cls: 'ACE Inhibitor', purpose: 'Blood pressure and heart failure control', renal: 'true', thresh: '30', preg: 'D', contra: 'History of Angioedema;Pregnancy', warn: 'Hyperkalemia' },
  { cls: 'ARB', purpose: 'Blood pressure and renal protection', renal: 'false', thresh: '', preg: 'D', contra: 'Pregnancy', warn: 'Hyperkalemia' },
  { cls: 'Beta Blocker', purpose: 'Blood pressure and rate control', renal: 'false', thresh: '', preg: 'C', contra: 'Severe Bradycardia;Asthma', warn: 'COPD' },
  { cls: 'Calcium Channel Blocker', purpose: 'Blood pressure and angina control', renal: 'false', thresh: '', preg: 'C', contra: 'Severe Hypotension', warn: '' },
  { cls: 'Statin', purpose: 'Lipid lowering and cardiovascular risk reduction', renal: 'true', thresh: '30', preg: 'X', contra: 'Active Liver Disease;Pregnancy', warn: '' },
  { cls: 'NSAID', purpose: 'Pain and inflammation relief', renal: 'true', thresh: '30', preg: 'D', contra: 'Active Peptic Ulcer;Chronic Kidney Disease', warn: 'Hypertension' },
  { cls: 'Proton Pump Inhibitor', purpose: 'Gastric acid suppression', renal: 'false', thresh: '', preg: 'B', contra: '', warn: 'Osteoporosis' },
  { cls: 'SSRI', purpose: 'Depression and anxiety management', renal: 'false', thresh: '', preg: 'C', contra: 'Concurrent MAOI Use', warn: 'Bleeding Disorder' },
  { cls: 'Fluoroquinolone', purpose: 'Bacterial infection treatment', renal: 'true', thresh: '45', preg: 'C', contra: 'Myasthenia Gravis', warn: 'Epilepsy' },
  { cls: 'Cephalosporin Antibiotic', purpose: 'Bacterial infection treatment', renal: 'true', thresh: '30', preg: 'B', contra: 'Cephalosporin Allergy', warn: '' },
  { cls: 'Macrolide Antibiotic', purpose: 'Bacterial infection treatment', renal: 'true', thresh: '', preg: 'B', contra: 'QT Prolongation History', warn: '' },
  { cls: 'Sulfonylurea', purpose: 'Glycemic control in type 2 diabetes', renal: 'true', thresh: '30', preg: 'C', contra: 'Diabetic Ketoacidosis', warn: 'Chronic Kidney Disease' },
  { cls: 'DPP-4 Inhibitor', purpose: 'Glycemic control in type 2 diabetes', renal: 'true', thresh: '45', preg: 'B', contra: 'History of Pancreatitis', warn: '' },
  { cls: 'SGLT2 Inhibitor', purpose: 'Glycemic control and heart failure', renal: 'true', thresh: '25', preg: 'C', contra: 'Type 1 Diabetes', warn: 'Recurrent UTI' },
  { cls: 'Benzodiazepine', purpose: 'Anxiety and sleep management', renal: 'false', thresh: '', preg: 'D', contra: 'Severe Respiratory Depression', warn: 'Fall Risk' },
  { cls: 'Antipsychotic', purpose: 'Psychotic and mood disorder management', renal: 'false', thresh: '', preg: 'C', contra: 'QT Prolongation History', warn: 'Diabetes' },
  { cls: 'Antihistamine', purpose: 'Allergic symptom relief', renal: 'true', thresh: '30', preg: 'B', contra: '', warn: 'Glaucoma' },
  { cls: 'Corticosteroid', purpose: 'Anti-inflammatory and immunosuppression', renal: 'false', thresh: '', preg: 'C', contra: 'Systemic Fungal Infection', warn: 'Diabetes;Hypertension' },
  { cls: 'Antiepileptic', purpose: 'Seizure prophylaxis and control', renal: 'true', thresh: '', preg: 'D', contra: 'Pregnancy', warn: '' },
  { cls: 'Antiviral', purpose: 'Viral infection treatment', renal: 'true', thresh: '50', preg: 'B', contra: '', warn: 'Chronic Kidney Disease' },
];

const REAL_EXTRA_NAMES = [
  'Benazepril', 'Captopril', 'Fosinopril', 'Perindopril', 'Quinapril', 'Trandolapril',
  'Candesartan', 'Irbesartan', 'Olmesartan', 'Azilsartan', 'Eprosartan',
  'Nebivolol', 'Labetalol', 'Nadolol', 'Sotalol', 'Pindolol', 'Esmolol',
  'Felodipine', 'Nicardipine', 'Isradipine', 'Lercanidipine', 'Cilnidipine',
  'Pravastatin', 'Fluvastatin', 'Lovastatin', 'Pitavastatin',
  'Indomethacin', 'Piroxicam', 'Etodolac', 'Ketoprofen', 'Aceclofenac', 'Dexketoprofen', 'Sulindac', 'Nabumetone', 'Lornoxicam',
  'Lansoprazole', 'Rabeprazole', 'Dexlansoprazole',
  'Paroxetine', 'Fluvoxamine', 'Vortioxetine', 'Vilazodone',
  'Moxifloxacin', 'Ofloxacin', 'Norfloxacin', 'Gemifloxacin', 'Delafloxacin',
  'Cefalexin', 'Cefuroxime', 'Ceftriaxone', 'Cefixime', 'Cefpodoxime', 'Cefdinir', 'Cefepime', 'Cefazolin', 'Cefotaxime', 'Ceftazidime',
  'Erythromycin', 'Roxithromycin', 'Fidaxomicin',
  'Glibenclamide', 'Glyburide', 'Tolbutamide',
  'Linagliptin', 'Saxagliptin', 'Vildagliptin', 'Alogliptin', 'Teneligliptin',
  'Canagliflozin', 'Ertugliflozin',
  'Clonazepam', 'Temazepam', 'Oxazepam', 'Midazolam', 'Chlordiazepoxide', 'Triazolam',
  'Risperidone', 'Olanzapine', 'Quetiapine', 'Aripiprazole', 'Haloperidol', 'Clozapine', 'Ziprasidone', 'Paliperidone', 'Lurasidone',
  'Cetirizine', 'Levocetirizine', 'Loratadine', 'Desloratadine', 'Fexofenadine', 'Diphenhydramine', 'Hydroxyzine', 'Chlorpheniramine',
  'Prednisolone', 'Methylprednisolone', 'Dexamethasone', 'Hydrocortisone', 'Budesonide', 'Fluticasone', 'Betamethasone', 'Triamcinolone',
  'Levetiracetam', 'Lamotrigine', 'Topiramate', 'Oxcarbazepine', 'Lacosamide', 'Zonisamide', 'Phenobarbital',
  'Acyclovir', 'Valacyclovir', 'Oseltamivir', 'Entecavir', 'Tenofovir', 'Famciclovir',
];

const SUFFIX_STEMS = ['pril', 'sartan', 'olol', 'dipine', 'statin', 'coxib', 'prazole', 'etine', 'floxacin', 'cefa', 'mycin', 'gliptin', 'gliflozin', 'zepam', 'pine', 'tadine', 'sone', 'tam', 'vir'];
const PREFIX_ROOTS = [
  'Alba', 'Bera', 'Cora', 'Dura', 'Elva', 'Fena', 'Gala', 'Hema', 'Iva', 'Jova',
  'Kela', 'Luma', 'Mira', 'Nova', 'Orla', 'Pava', 'Quin', 'Riva', 'Sola', 'Tala',
  'Urva', 'Vela', 'Wera', 'Xena', 'Yara', 'Zora', 'Brio', 'Ceta', 'Dexo', 'Epi',
  'Fluo', 'Geno', 'Hylo', 'Iso', 'Keto', 'Levo', 'Mono', 'Nora', 'Oxy', 'Pento',
  'Ramo', 'Spiro', 'Tri', 'Val', 'Zeno',
];

function buildMedicines() {
  const rows = [];
  const usedNames = new Set();

  let idCounter = 1;
  const addRow = (generic, cls, purpose, brands, renal, thresh, preg, contra, warn) => {
    const key = generic.toLowerCase();
    if (usedNames.has(key)) return;
    usedNames.add(key);
    rows.push({
      medicine_id: `MED-${String(idCounter++).padStart(4, '0')}`,
      generic_name: generic,
      drug_class: cls,
      therapeutic_purpose: purpose,
      common_brands: brands,
      renal_adjustment_flag: renal,
      renal_egfr_threshold: thresh,
      pregnancy_category: preg,
      contraindicated_diagnoses: contra,
      warning_diagnoses: warn,
    });
  };

  for (const item of ANCHOR_MEDICINES) {
    addRow(...item);
  }

  // Add real extra names mapped to matching classes by suffix/index
  for (let i = 0; i < REAL_EXTRA_NAMES.length; i++) {
    const name = REAL_EXTRA_NAMES[i];
    let clsObj = EXPANSION_CLASSES[i % EXPANSION_CLASSES.length];
    const lower = name.toLowerCase();
    if (lower.endsWith('pril')) clsObj = EXPANSION_CLASSES[0];
    else if (lower.endsWith('sartan')) clsObj = EXPANSION_CLASSES[1];
    else if (lower.endsWith('olol')) clsObj = EXPANSION_CLASSES[2];
    else if (lower.endsWith('dipine')) clsObj = EXPANSION_CLASSES[3];
    else if (lower.endsWith('statin')) clsObj = EXPANSION_CLASSES[4];
    else if (lower.endsWith('prazole')) clsObj = EXPANSION_CLASSES[6];
    else if (lower.endsWith('floxacin')) clsObj = EXPANSION_CLASSES[8];
    else if (lower.startsWith('cef')) clsObj = EXPANSION_CLASSES[9];
    else if (lower.endsWith('mycin')) clsObj = EXPANSION_CLASSES[10];
    else if (lower.endsWith('gliptin')) clsObj = EXPANSION_CLASSES[12];
    else if (lower.endsWith('gliflozin')) clsObj = EXPANSION_CLASSES[13];
    else if (lower.endsWith('pam') || lower.endsWith('lam')) clsObj = EXPANSION_CLASSES[14];
    else if (lower.endsWith('sone') || lower.endsWith('olone') || lower.endsWith('nide')) clsObj = EXPANSION_CLASSES[17];
    else if (lower.endsWith('vir')) clsObj = EXPANSION_CLASSES[19];

    const brandA = `${name.slice(0, 4)}care`;
    const brandB = `${name.slice(0, 5)}ex`;
    addRow(name, clsObj.cls, clsObj.purpose, `${brandA};${brandB}`, clsObj.renal, clsObj.thresh, clsObj.preg, clsObj.contra, clsObj.warn);
  }

  // Fill remaining up to 500 medicines deterministically
  let idx = 0;
  while (rows.length < 500) {
    const cIdx = idx % EXPANSION_CLASSES.length;
    const clsObj = EXPANSION_CLASSES[cIdx];
    const prefix = PREFIX_ROOTS[idx % PREFIX_ROOTS.length];
    const stem = SUFFIX_STEMS[cIdx % SUFFIX_STEMS.length];
    const suffixNum = Math.floor(idx / PREFIX_ROOTS.length);
    const name = suffixNum === 0 ? `${prefix}${stem}` : `${prefix}${stem}-${suffixNum + 1}`;
    const brand = `${prefix}med`;
    addRow(name, clsObj.cls, clsObj.purpose, brand, clsObj.renal, clsObj.thresh, clsObj.preg, clsObj.contra, clsObj.warn);
    idx++;
  }

  return rows;
}

const ANCHOR_INTERACTIONS = [
  ['Warfarin', 'Aspirin', 'Critical', 'Additive anticoagulant and antiplatelet effect', 'Markedly increased risk of gastrointestinal and intracranial hemorrhage', 'Avoid combination unless strongly indicated; monitor INR closely and add gastroprotection'],
  ['Warfarin', 'Ibuprofen', 'Critical', 'Platelet inhibition, GI mucosal injury, and CYP2C9 displacement', 'Severe gastrointestinal bleeding risk and elevated INR', 'Avoid NSAIDs with warfarin; consider paracetamol or topical analgesia'],
  ['Warfarin', 'Naproxen', 'Critical', 'Platelet inhibition and GI mucosal injury', 'Severe gastrointestinal bleeding risk', 'Avoid concurrent NSAID therapy; monitor INR if unavoidable'],
  ['Warfarin', 'Diclofenac', 'Critical', 'Platelet inhibition and GI mucosal irritation', 'High risk of major gastrointestinal bleeding', 'Avoid concurrent NSAID therapy'],
  ['Warfarin', 'Fluconazole', 'Critical', 'Strong CYP2C9 inhibition reducing warfarin clearance', 'Marked INR elevation and life-threatening bleeding', 'Avoid or reduce warfarin dose empirically and check INR within 48-72 hours'],
  ['Warfarin', 'Clarithromycin', 'High', 'CYP3A4 inhibition and gut flora vitamin K reduction', 'Elevated INR and bleeding risk', 'Monitor INR closely or choose an alternative antibiotic'],
  ['Warfarin', 'Trimethoprim-Sulfamethoxazole', 'Critical', 'CYP2C9 inhibition and protein binding displacement', 'Rapid INR spike and major bleeding', 'Avoid combination; select alternative urinary/respiratory antibiotic'],
  ['Warfarin', 'Metronidazole', 'High', 'CYP2C9 inhibition of S-warfarin metabolism', 'Substantial INR elevation and hemorrhage risk', 'Monitor INR frequently and adjust warfarin dose proactively'],
  ['Warfarin', 'Amiodarone', 'Critical', 'CYP2C9 and CYP3A4 inhibition', 'Prolonged INR elevation for weeks', 'Reduce warfarin dose by 30-50% and monitor INR weekly'],
  ['Warfarin', 'Ciprofloxacin', 'High', 'CYP1A2 inhibition and altered vitamin K synthesis', 'Elevated INR and bleeding risk', 'Monitor INR closely during and after antibiotic course'],
  ['Warfarin', 'Sertraline', 'Moderate', 'Serotonin-mediated platelet dysfunction and mild CYP inhibition', 'Increased mucosal bleeding risk', 'Monitor for bruising or GI bleeding'],
  ['Apixaban', 'Aspirin', 'High', 'Dual anticoagulant and antiplatelet effect', 'Increased major bleeding risk', 'Review dual antithrombotic indication; discontinue aspirin if not required'],
  ['Apixaban', 'Ibuprofen', 'High', 'Concurrent anticoagulation and NSAID-induced GI toxicity', 'Increased risk of gastrointestinal hemorrhage', 'Avoid systemic NSAIDs; use alternative analgesia'],
  ['Rivaroxaban', 'Ibuprofen', 'High', 'Concurrent anticoagulation and NSAID platelet/GI effects', 'Increased risk of major bleeding', 'Avoid systemic NSAIDs'],
  ['Rivaroxaban', 'Clarithromycin', 'High', 'Combined P-gp and strong CYP3A4 inhibition', 'Increased rivaroxaban exposure and bleeding risk', 'Avoid combination or select alternative macrolide'],
  ['Methotrexate', 'Trimethoprim-Sulfamethoxazole', 'Critical', 'Additive folate antagonism and reduced renal tubular secretion', 'Severe pancytopenia and bone marrow suppression', 'Contraindicated combination; use alternative antibiotic'],
  ['Methotrexate', 'Ibuprofen', 'Critical', 'Reduced renal clearance of methotrexate via prostaglandin inhibition', 'Methotrexate toxicity, mucositis, and myelosuppression', 'Avoid NSAIDs with high-dose or chronic methotrexate'],
  ['Methotrexate', 'Naproxen', 'Critical', 'Reduced renal clearance of methotrexate', 'Bone marrow suppression and nephrotoxicity', 'Avoid concurrent NSAID'],
  ['Methotrexate', 'Amoxicillin', 'High', 'Competitive inhibition of renal tubular secretion', 'Increased serum methotrexate toxicity', 'Monitor closely or use alternative antibiotic'],
  ['Lisinopril', 'Spironolactone', 'High', 'Dual RAAS inhibition reducing potassium excretion', 'Life-threatening hyperkalemia and renal dysfunction', 'Monitor serum potassium and creatinine within 1 week of co-administration'],
  ['Lisinopril', 'Potassium Chloride', 'High', 'Reduced aldosterone-mediated potassium excretion with exogenous potassium', 'Severe hyperkalemia and cardiac arrhythmia', 'Avoid routine potassium supplementation unless hypokalemia is documented'],
  ['Lisinopril', 'Ibuprofen', 'High', 'Afferent arteriolar constriction plus efferent dilation', 'Acute kidney injury and blunted antihypertensive efficacy', 'Avoid chronic NSAIDs; monitor renal function and blood pressure'],
  ['Enalapril', 'Spironolactone', 'High', 'Additive potassium retention', 'Hyperkalemia and renal impairment', 'Monitor electrolytes and renal function closely'],
  ['Losartan', 'Spironolactone', 'High', 'Dual RAAS blockade causing potassium retention', 'Hyperkalemia', 'Monitor serum potassium regularly'],
  ['Losartan', 'Lisinopril', 'Critical', 'Dual renin-angiotensin system blockade', 'Hypotension, hyperkalemia, and acute renal failure', 'Avoid dual ACE inhibitor + ARB therapy'],
  ['Valsartan', 'Enalapril', 'Critical', 'Dual renin-angiotensin system blockade', 'Acute kidney injury, hyperkalemia, and syncope', 'Discontinue one RAAS agent'],
  ['Simvastatin', 'Clarithromycin', 'Critical', 'Strong CYP3A4 inhibition increasing statin levels', 'Rhabdomyolysis and acute kidney injury', 'Contraindicated; temporarily suspend simvastatin or switch antibiotic'],
  ['Simvastatin', 'Amlodipine', 'Moderate', 'CYP3A4 inhibition increasing simvastatin exposure', 'Increased risk of myopathy', 'Limit simvastatin dose to 20 mg daily or switch statin'],
  ['Simvastatin', 'Amiodarone', 'High', 'CYP3A4 inhibition raising statin plasma levels', 'Myopathy and rhabdomyolysis', 'Cap simvastatin at 20 mg/day or switch to rosuvastatin/pravastatin'],
  ['Atorvastatin', 'Clarithromycin', 'High', 'CYP3A4 inhibition increasing atorvastatin concentration', 'Myopathy and elevated transaminases', 'Use lowest atorvastatin dose or switch to azithromycin'],
  ['Sildenafil', 'Nitroglycerin', 'Critical', 'Synergistic cGMP-mediated vasodilation', 'Profound, potentially fatal hypotension', 'Strictly contraindicated within 24-48 hours'],
  ['Sildenafil', 'Isosorbide Mononitrate', 'Critical', 'Synergistic nitric oxide pathway vasodilation', 'Severe hypotension and cardiovascular collapse', 'Strictly contraindicated'],
  ['Fluoxetine', 'Tramadol', 'High', 'Serotonin reuptake inhibition plus CYP2D6 blockade', 'Serotonin syndrome and reduced tramadol analgesia', 'Avoid combination; choose non-serotonergic analgesic'],
  ['Sertraline', 'Tramadol', 'High', 'Additive serotonergic activity and lowered seizure threshold', 'Serotonin syndrome and seizures', 'Avoid or monitor closely for agitation, clonus, and fever'],
  ['Venlafaxine', 'Tramadol', 'High', 'Additive serotonergic stimulation', 'Serotonin syndrome and seizure risk', 'Use non-serotonergic pain relief'],
  ['Clopidogrel', 'Omeprazole', 'Moderate', 'CYP2C19 inhibition reducing clopidogrel bioactivation', 'Reduced antiplatelet efficacy and recurrent cardiovascular events', 'Prefer pantoprazole if gastroprotection is required'],
  ['Clopidogrel', 'Esomeprazole', 'Moderate', 'CYP2C19 inhibition', 'Reduced active clopidogrel metabolite', 'Switch PPI to pantoprazole'],
  ['Digoxin', 'Amiodarone', 'High', 'P-gp inhibition reducing renal and non-renal digoxin clearance', 'Digoxin toxicity (nausea, visual halos, arrhythmias)', 'Halve digoxin dose and monitor serum levels'],
  ['Digoxin', 'Verapamil', 'High', 'P-gp inhibition and additive AV nodal blockade', 'Digoxin toxicity and severe bradycardia', 'Reduce digoxin dose and monitor heart rate'],
  ['Digoxin', 'Furosemide', 'Moderate', 'Loop diuretic-induced hypokalemia sensitizing myocardium', 'Increased risk of digoxin toxicity and arrhythmia', 'Monitor serum potassium and correct hypokalemia'],
  ['Lithium', 'Ibuprofen', 'High', 'Prostaglandin-mediated decrease in renal lithium clearance', 'Lithium toxicity (tremor, ataxia, confusion)', 'Avoid NSAIDs; monitor lithium levels closely if started'],
  ['Lithium', 'Furosemide', 'High', 'Sodium depletion increasing proximal tubular lithium reabsorption', 'Lithium toxicity', 'Monitor serum lithium and hydration status'],
  ['Lithium', 'Hydrochlorothiazide', 'High', 'Thiazide-induced sodium loss raising lithium levels', 'Severe lithium toxicity', 'Avoid or reduce lithium dose with frequent monitoring'],
  ['Lithium', 'Lisinopril', 'High', 'Decreased GFR and increased tubular lithium reabsorption', 'Lithium toxicity', 'Monitor lithium concentration within 5-7 days'],
  ['Metoprolol', 'Verapamil', 'Critical', 'Additive negative chronotropic and dromotropic effects', 'Severe bradycardia, AV block, and cardiogenic shock', 'Avoid non-dihydropyridine CCB with beta blocker'],
  ['Metoprolol', 'Diltiazem', 'High', 'Additive AV nodal depression', 'Bradycardia and heart block', 'Monitor ECG and heart rate closely'],
  ['Alprazolam', 'Morphine', 'Critical', 'Synergistic central nervous system and respiratory depression', 'Profound sedation, respiratory depression, and overdose death', 'Avoid concurrent opioid and benzodiazepine whenever possible'],
  ['Lorazepam', 'Tramadol', 'High', 'Additive CNS and respiratory depression', 'Sedation, falls, and respiratory compromise', 'Minimize dose/duration and counsel patient on sedation'],
  ['Diazepam', 'Oxycodone', 'Critical', 'Additive CNS and respiratory depression', 'Fatal respiratory depression', 'Avoid concomitant opioid and benzodiazepine'],
  ['Ciprofloxacin', 'Metformin', 'Moderate', 'Altered hepatic glucose metabolism and insulin release', 'Dysglycemia (hypoglycemia or hyperglycemia)', 'Monitor blood glucose closely during therapy'],
  ['Azithromycin', 'Escitalopram', 'High', 'Additive QTc interval prolongation', 'Torsades de pointes ventricular arrhythmia', 'Avoid in high-risk cardiac patients or obtain baseline ECG'],
  ['Azithromycin', 'Amiodarone', 'High', 'Additive QTc interval prolongation', 'Torsades de pointes risk', 'Monitor ECG or choose non-QT-prolonging antibiotic'],
  ['Ciprofloxacin', 'Amiodarone', 'High', 'Additive QTc interval prolongation', 'Serious ventricular arrhythmias', 'Avoid combination if alternative antibiotic exists'],
  ['Allopurinol', 'Amoxicillin', 'Low', 'Immune-mediated hypersensitivity interaction', 'Increased incidence of maculopapular skin rash', 'Inform patient to report rash; discontinue if severe'],
  ['Levothyroxine', 'Omeprazole', 'Low', 'Elevated gastric pH reducing levothyroxine absorption', 'Reduced thyroid hormone absorption and elevated TSH', 'Separate dosing and monitor TSH after initiating PPI'],
  ['Aspirin', 'Ibuprofen', 'Moderate', 'Competitive COX-1 binding site interference', 'Attenuated cardioprotective antiplatelet effect and additive GI toxicity', 'Avoid routine NSAID use; space immediate-release aspirin if needed'],
];

function buildInteractions(medicines) {
  const byKey = new Map();
  const byClass = new Map();
  for (const m of medicines) {
    byClass.set(m.drug_class, [...(byClass.get(m.drug_class) || []), m.generic_name]);
  }

  const addPair = (a, b, severity, mechanism, effect, action) => {
    if (a === b) return;
    const [first, second] = a < b ? [a, b] : [b, a];
    const key = `${first}|||${second}`;
    if (byKey.has(key)) return;
    byKey.set(key, {
      medicine_a: first,
      medicine_b: second,
      severity,
      mechanism,
      clinical_effect: effect,
      recommended_action: action,
    });
  };

  for (const row of ANCHOR_INTERACTIONS) {
    addPair(...row);
  }

  // Class-level expansion rules to reach ~2,000 realistic pairs
  const CLASS_RULES = [
    ['Anticoagulant', 'NSAID', 'Critical', 'Additive bleeding risk via platelet inhibition and GI mucosal damage', 'Increased risk of major gastrointestinal bleeding', 'Avoid systemic NSAIDs during anticoagulation'],
    ['Anticoagulant', 'Antiplatelet', 'High', 'Dual antithrombotic pathway inhibition', 'Substantially increased bleeding risk', 'Confirm documented indication for dual therapy and monitor for bleeding'],
    ['ACE Inhibitor', 'Potassium-Sparing Diuretic', 'High', 'Combined aldosterone suppression and potassium retention', 'Hyperkalemia and renal function decline', 'Monitor serum potassium and creatinine'],
    ['ARB', 'Potassium-Sparing Diuretic', 'High', 'Combined RAAS blockade and potassium sparing', 'Hyperkalemia', 'Monitor serum potassium closely'],
    ['ACE Inhibitor', 'ARB', 'Critical', 'Dual RAAS blockade', 'Hypotension, hyperkalemia, and acute kidney injury', 'Avoid combined ACE inhibitor and ARB therapy'],
    ['ACE Inhibitor', 'NSAID', 'High', 'Impaired renal autoregulation', 'Acute kidney injury and reduced antihypertensive control', 'Monitor creatinine and avoid chronic NSAID use'],
    ['ARB', 'NSAID', 'High', 'Impaired renal autoregulation', 'Acute kidney injury and blunted blood pressure control', 'Monitor renal function and avoid chronic NSAIDs'],
    ['Beta Blocker', 'Calcium Channel Blocker', 'Moderate', 'Additive blood pressure and cardiac conduction lowering', 'Hypotension or bradycardia depending on CCB subclass', 'Monitor blood pressure and heart rate'],
    ['Opioid Analgesic', 'Benzodiazepine', 'Critical', 'Additive CNS and respiratory depression', 'Severe sedation and respiratory depression', 'Avoid concurrent use unless no alternative exists'],
    ['SSRI', 'NSAID', 'Moderate', 'Impaired platelet serotonin uptake plus GI mucosal injury', 'Elevated upper gastrointestinal bleeding risk', 'Consider gastroprotection with a PPI if co-prescribed'],
    ['SSRI', 'Opioid Analgesic', 'High', 'Additive serotonergic stimulation', 'Serotonin syndrome risk', 'Monitor for neuromuscular hyperactivity or choose non-serotonergic option'],
    ['Statin', 'Macrolide Antibiotic', 'High', 'CYP3A4-mediated inhibition of statin clearance', 'Myopathy and rhabdomyolysis risk', 'Temporarily hold susceptible statin or select azithromycin'],
    ['Fluoroquinolone', 'Sulfonylurea', 'Moderate', 'Additive insulin release modulation', 'Increased risk of hypoglycemia', 'Increase blood glucose monitoring during antibiotic course'],
    ['Sulfonylurea', 'Beta Blocker', 'Moderate', 'Beta-adrenergic blockade masking autonomic hypoglycemia symptoms', 'Masked tachycardia during hypoglycemia', 'Counsel patient to monitor fingerstick glucose'],
    ['Proton Pump Inhibitor', 'Antifungal', 'Low', 'Elevated gastric pH altering drug absorption', 'Modest change in bioavailability', 'Monitor clinical response'],
    ['Thiazide Diuretic', 'Corticosteroid', 'Moderate', 'Additive renal potassium wasting', 'Hypokalemia', 'Monitor serum potassium'],
    ['Loop Diuretic', 'Corticosteroid', 'Moderate', 'Additive renal potassium wasting', 'Hypokalemia', 'Monitor serum potassium'],
    ['Antihistamine', 'Benzodiazepine', 'Low', 'Additive mild CNS sedation', 'Drowsiness and impaired psychomotor alertness', 'Advise caution with driving or operating machinery'],
    ['DPP-4 Inhibitor', 'ACE Inhibitor', 'Low', 'Combined substance P accumulation', 'Slightly increased risk of angioedema', 'Monitor for facial or lip swelling'],
  ];

  for (const [cA, cB, sev, mech, eff, act] of CLASS_RULES) {
    const listA = byClass.get(cA) || [];
    const listB = byClass.get(cB) || [];
    for (const a of listA) {
      for (const b of listB) {
        if (byKey.size >= 2000) break;
        addPair(a, b, sev, mech, eff, act);
      }
      if (byKey.size >= 2000) break;
    }
    if (byKey.size >= 2000) break;
  }

  // Fill any remainder up to 2000 with realistic low/moderate metabolic/absorption interactions
  const extraPairs = [
    ['Antipsychotic', 'Fluoroquinolone', 'High', 'Additive QTc interval prolongation', 'Increased risk of ventricular arrhythmia', 'Check baseline ECG and electrolytes'],
    ['Antipsychotic', 'Macrolide Antibiotic', 'High', 'Additive QTc prolongation', 'Torsades de pointes risk', 'Avoid if baseline QTc is prolonged'],
    ['Antiepileptic', 'Calcium Channel Blocker', 'Moderate', 'CYP3A4 enzyme induction', 'Reduced calcium channel blocker efficacy', 'Monitor blood pressure control'],
    ['Antiepileptic', 'Statin', 'Low', 'Hepatic enzyme induction', 'Possible reduction in statin lipid-lowering effect', 'Monitor lipid panel at routine follow-up'],
    ['SGLT2 Inhibitor', 'Loop Diuretic', 'Moderate', 'Additive osmotic and natriuretic diuresis', 'Volume depletion and orthostatic hypotension', 'Assess hydration and consider diuretic dose reduction'],
  ];

  for (const [cA, cB, sev, mech, eff, act] of extraPairs) {
    const listA = byClass.get(cA) || [];
    const listB = byClass.get(cB) || [];
    for (const a of listA) {
      for (const b of listB) {
        if (byKey.size >= 2000) break;
        addPair(a, b, sev, mech, eff, act);
      }
      if (byKey.size >= 2000) break;
    }
    if (byKey.size >= 2000) break;
  }

  return Array.from(byKey.values());
}

function corruptDrugName(name, mode) {
  if (mode === 'exact') return name;
  if (mode === 'case_space') return `  ${name.toLowerCase()}  `;
  if (mode === 'dose_suffix') return `${name} ${pick(['10mg', '20 mg', '40mg', '500mg'])}`;
  if (mode === 'typo' && name.length >= 6) {
    // Delete or swap one interior character so Levenshtein distance is 1-2 (high-confidence fuzzy match)
    const idx = Math.floor(name.length / 2);
    if (rng() < 0.5) {
      return name.slice(0, idx) + name.slice(idx + 1);
    }
    return name.slice(0, idx) + name[idx + 1] + name[idx] + name.slice(idx + 2);
  }
  return name;
}

const NEAR_MISS_TEMPLATES = [
  {
    title: 'Warfarin + NSAID via brand/typo across prescribers',
    category: 'Interaction',
    age: 72, weight: 74, egfr: 58, preg: 'Not Pregnant',
    diagnoses: ['Atrial Fibrillation', 'Osteoarthritis'],
    canonicalMeds: ['Warfarin', 'Ibuprofen', 'Atorvastatin'],
    enteredMeds: ['Warfrin 5mg', 'Brufen 400mg', 'Lipitor'],
    notes: 'Orthopedics prescribed Brufen while cardiology manages Warfarin.',
  },
  {
    title: 'Methotrexate + Bactrim severe folate toxicity',
    category: 'Interaction',
    age: 64, weight: 68, egfr: 52, preg: 'Not Pregnant',
    diagnoses: ['Rheumatoid Arthritis', 'Urinary Tract Infection'],
    canonicalMeds: ['Methotrexate', 'Trimethoprim-Sulfamethoxazole', 'Omeprazole'],
    enteredMeds: ['Folitrax', 'Bactrim', 'Omez'],
    notes: 'Urgent care prescribed Bactrim without seeing rheumatology Methotrexate.',
  },
  {
    title: 'Metformin in severe renal impairment (eGFR 24)',
    category: 'Renal Dose',
    age: 76, weight: 82, egfr: 24, preg: 'Not Pregnant',
    diagnoses: ['Type 2 Diabetes', 'Chronic Kidney Disease'],
    canonicalMeds: ['Metformin', 'Lisinopril', 'Atorvastatin'],
    enteredMeds: ['Glucophage 500mg', 'Zestril', 'Atorvastin'],
    notes: 'eGFR dropped below 30 cutoff; Metformin carries lactic acidosis risk.',
  },
  {
    title: 'Dual RAAS blockade + hyperkalemia risk',
    category: 'Duplicate Therapy',
    age: 69, weight: 79, egfr: 44, preg: 'Not Pregnant',
    diagnoses: ['Hypertension', 'Heart Failure'],
    canonicalMeds: ['Lisinopril', 'Losartan', 'Spironolactone'],
    enteredMeds: ['Lisinopril', 'Cozaar', 'Aldactone'],
    notes: 'Hospital discharge added ARB without stopping outpatient ACE inhibitor.',
  },
  {
    title: 'Teratogenic ACE inhibitor + Statin in pregnancy',
    category: 'Contraindication',
    age: 31, weight: 64, egfr: 98, preg: 'Pregnant',
    diagnoses: ['Hypertension', 'Hyperlipidemia'],
    canonicalMeds: ['Enalapril', 'Atorvastatin', 'Paracetamol'],
    enteredMeds: ['Enalpril', 'Lipitor', 'Tylenol'],
    notes: 'Category D ACEi and Category X statin active during pregnancy.',
  },
  {
    title: 'Non-selective beta blocker in asthma',
    category: 'Contraindication',
    age: 42, weight: 70, egfr: 92, preg: 'Not Pregnant',
    diagnoses: ['Asthma', 'Essential Tremor'],
    canonicalMeds: ['Propranolol', 'Albuterol', 'Montelukast'],
    enteredMeds: ['Inderal', 'Ventolin', 'Singulair'],
    notes: 'Propranolol can precipitate severe bronchospasm in asthma.',
  },
  {
    title: 'Nitrate + PDE5 inhibitor severe hypotension',
    category: 'Interaction',
    age: 67, weight: 85, egfr: 66, preg: 'Not Pregnant',
    diagnoses: ['Ischemic Heart Disease'],
    canonicalMeds: ['Isosorbide Mononitrate', 'Sildenafil', 'Aspirin'],
    enteredMeds: ['Imdur', 'Viagra', 'Ecosprin'],
    notes: 'Life-threatening hypotension risk from concurrent nitrate and sildenafil.',
  },
  {
    title: 'Opioid + Benzodiazepine respiratory depression',
    category: 'Interaction',
    age: 59, weight: 73, egfr: 74, preg: 'Not Pregnant',
    diagnoses: ['Chronic Back Pain', 'Generalized Anxiety'],
    canonicalMeds: ['Oxycodone', 'Diazepam', 'Sertraline'],
    enteredMeds: ['OxyContin', 'Valium', 'Zoloft'],
    notes: 'Co-prescribed opioid and benzodiazepine by separate clinics.',
  },
  {
    title: 'Simvastatin + Clarithromycin rhabdomyolysis risk',
    category: 'Interaction',
    age: 70, weight: 78, egfr: 62, preg: 'Not Pregnant',
    diagnoses: ['Hyperlipidemia', 'Community-Acquired Pneumonia'],
    canonicalMeds: ['Simvastatin', 'Clarithromycin', 'Amlodipine'],
    enteredMeds: ['Zocor', 'Biaxin', 'Norvasc'],
    notes: 'Strong CYP3A4 inhibitor dramatically raises simvastatin concentration.',
  },
  {
    title: 'Duplicate NSAIDs + active peptic ulcer',
    category: 'Multi-Risk',
    age: 61, weight: 76, egfr: 48, preg: 'Not Pregnant',
    diagnoses: ['Active Peptic Ulcer', 'Osteoarthritis'],
    canonicalMeds: ['Diclofenac', 'Naproxen', 'Omeprazole'],
    enteredMeds: ['Voltaren', 'Aleve', 'Prilosec'],
    notes: 'Two overlapping NSAIDs taken simultaneously despite active peptic ulcer.',
  },
];

// Ground truth evaluation helper matching the exact dataset rules
function computeExpectedIssues(patient, medMap, interactionMap) {
  const issues = [];
  const meds = patient.canonicalMeds.map((n) => medMap.get(n)).filter(Boolean);

  // 1. Interactions
  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const a = meds[i].generic_name;
      const b = meds[j].generic_name;
      const key = a < b ? `${a}|||${b}` : `${b}|||${a}`;
      const inter = interactionMap.get(key);
      if (inter) {
        issues.push({
          issue_type: 'Drug Interaction',
          severity: inter.severity,
          medicines_involved: `${inter.medicine_a};${inter.medicine_b}`,
          description: inter.clinical_effect,
        });
      }
    }
  }

  // 2. Duplicate / overlapping therapy
  const byClass = new Map();
  for (const m of meds) {
    byClass.set(m.drug_class, [...(byClass.get(m.drug_class) || []), m.generic_name]);
  }
  for (const [cls, names] of byClass.entries()) {
    if (names.length > 1) {
      issues.push({
        issue_type: 'Duplicate Therapy',
        severity: 'High',
        medicines_involved: names.join(';'),
        description: `Multiple medicines in class ${cls}`,
      });
    }
  }

  // 3. Renal dose concerns
  for (const m of meds) {
    if (m.renal_adjustment_flag === 'true') {
      const thresh = m.renal_egfr_threshold ? Number(m.renal_egfr_threshold) : null;
      if (thresh !== null && patient.egfr < thresh) {
        issues.push({
          issue_type: 'Renal Dose Concern',
          severity: patient.egfr < 30 ? 'Critical' : 'High',
          medicines_involved: m.generic_name,
          description: `eGFR ${patient.egfr} below dataset threshold ${thresh}`,
        });
      } else if (thresh === null && patient.egfr < 60) {
        issues.push({
          issue_type: 'Renal Dose Concern',
          severity: 'Moderate',
          medicines_involved: m.generic_name,
          description: `eGFR ${patient.egfr} reduced; renal dose review needed`,
        });
      }
    }
  }

  // 4. Contraindications
  const diagSet = new Set(patient.diagnoses.map((d) => d.toLowerCase()));
  for (const m of meds) {
    if (patient.preg === 'Pregnant' && (m.pregnancy_category === 'X' || m.pregnancy_category === 'D')) {
      issues.push({
        issue_type: 'Contraindication',
        severity: m.pregnancy_category === 'X' ? 'Critical' : 'High',
        medicines_involved: m.generic_name,
        description: `Pregnancy Category ${m.pregnancy_category}`,
      });
    }
    const contras = m.contraindicated_diagnoses ? m.contraindicated_diagnoses.split(';').filter(Boolean) : [];
    for (const c of contras) {
      if (diagSet.has(c.toLowerCase())) {
        issues.push({
          issue_type: 'Contraindication',
          severity: 'Critical',
          medicines_involved: m.generic_name,
          description: `Contraindicated in ${c}`,
        });
      }
    }
  }

  return issues;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const medicines = buildMedicines();
  const interactions = buildInteractions(medicines);

  const medMap = new Map(medicines.map((m) => [m.generic_name, m]));
  const interactionMap = new Map(interactions.map((i) => [`${i.medicine_a}|||${i.medicine_b}`, i]));

  const anchorNames = ANCHOR_MEDICINES.map((m) => m[0]);
  const commonDiagnoses = [
    'Hypertension', 'Type 2 Diabetes', 'Hyperlipidemia', 'Atrial Fibrillation',
    'Osteoarthritis', 'Asthma', 'Chronic Kidney Disease', 'Heart Failure',
    'Active Peptic Ulcer', 'GERD', 'Depression', 'Gout', 'Hypothyroidism',
    'Ischemic Heart Disease', 'COPD',
  ];

  const patients = [];
  const hiddenLabels = [];
  const nearMisses = [];

  // 1. Seed 300 hard near-miss cases (PT-0001 .. PT-0300)
  for (let i = 0; i < 300; i++) {
    const tpl = NEAR_MISS_TEMPLATES[i % NEAR_MISS_TEMPLATES.length];
    const patientId = `PT-${String(i + 1).padStart(4, '0')}`;
    const egfrJitter = Math.max(12, Math.min(115, tpl.egfr + randInt(-3, 3)));
    const ageJitter = Math.max(20, Math.min(92, tpl.age + randInt(-3, 3)));

    // Use brand/typo variation on entered meds
    const entered = tpl.enteredMeds.map((em) => {
      if (rng() < 0.25 && !em.includes(' ')) return em.toLowerCase();
      return em;
    });

    const pObj = {
      patient_id: patientId,
      age: ageJitter,
      weight_kg: tpl.weight + randInt(-4, 4),
      egfr: egfrJitter,
      pregnancy_status: tpl.preg,
      diagnoses: tpl.diagnoses.join(';'),
      medicines: entered.join(';'),
      is_near_miss: 'true',
      canonicalMeds: tpl.canonicalMeds,
      preg: tpl.preg,
    };

    patients.push(pObj);

    const expected = computeExpectedIssues(
      { egfr: egfrJitter, preg: tpl.preg, diagnoses: tpl.diagnoses, canonicalMeds: tpl.canonicalMeds },
      medMap,
      interactionMap
    );

    for (const iss of expected) {
      hiddenLabels.push({
        patient_id: patientId,
        ...iss,
      });
    }

    const topExpected = expected.find((e) => e.severity === 'Critical' || e.severity === 'High') || expected[0];
    nearMisses.push({
      patient_id: patientId,
      case_title: tpl.title,
      category: tpl.category,
      notes: tpl.notes,
      expected_issue_type: topExpected ? topExpected.issue_type : 'Drug Interaction',
      expected_severity: topExpected ? topExpected.severity : 'High',
      expected_medicines: topExpected ? topExpected.medicines_involved : tpl.canonicalMeds.slice(0, 2).join(';'),
    });
  }

  // 2. Generate remaining 4,700 synthetic patients (PT-0301 .. PT-5000)
  for (let i = 300; i < 5000; i++) {
    const patientId = `PT-${String(i + 1).padStart(4, '0')}`;
    const age = randInt(19, 89);
    const weight = randInt(48, 112);
    const egfr = rng() < 0.16 ? randInt(18, 55) : randInt(60, 115);
    const preg = age >= 18 && age <= 45 && rng() < 0.08 ? 'Pregnant' : 'Not Pregnant';

    const diagCount = randInt(1, 3);
    const diagSet = new Set();
    while (diagSet.size < diagCount) {
      diagSet.add(pick(commonDiagnoses));
    }
    if (egfr < 50) diagSet.add('Chronic Kidney Disease');
    const diagnoses = Array.from(diagSet);

    const medCount = randInt(2, 6);
    const canonicalSet = new Set();
    while (canonicalSet.size < medCount) {
      canonicalSet.add(pick(anchorNames));
    }
    const canonicalMeds = Array.from(canonicalSet);

    // Apply realistic spelling variations / brands / occasional unmatchable token (~3%)
    const enteredMeds = canonicalMeds.map((name) => {
      const m = medMap.get(name);
      const r = rng();
      if (r < 0.18 && m?.common_brands) {
        return pick(m.common_brands.split(';'));
      }
      if (r < 0.30) {
        return corruptDrugName(name, 'typo');
      }
      if (r < 0.42) {
        return corruptDrugName(name, 'dose_suffix');
      }
      if (r < 0.52) {
        return corruptDrugName(name, 'case_space');
      }
      return name;
    });

    // ~3% of patients include an ambiguous/unrecognized medicine name
    if (rng() < 0.03) {
      enteredMeds.push(pick(['UnkTab-X9', 'MysteryCap', 'ZzzMed42']));
    }

    patients.push({
      patient_id: patientId,
      age,
      weight_kg: weight,
      egfr,
      pregnancy_status: preg,
      diagnoses: diagnoses.join(';'),
      medicines: enteredMeds.join(';'),
      is_near_miss: 'false',
    });

    const expected = computeExpectedIssues(
      { egfr, preg, diagnoses, canonicalMeds },
      medMap,
      interactionMap
    );
    for (const iss of expected) {
      hiddenLabels.push({
        patient_id: patientId,
        ...iss,
      });
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'medicines.csv'),
    toCsv(
      ['medicine_id', 'generic_name', 'drug_class', 'therapeutic_purpose', 'common_brands', 'renal_adjustment_flag', 'renal_egfr_threshold', 'pregnancy_category', 'contraindicated_diagnoses', 'warning_diagnoses'],
      medicines
    )
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'interactions.csv'),
    toCsv(
      ['medicine_a', 'medicine_b', 'severity', 'mechanism', 'clinical_effect', 'recommended_action'],
      interactions
    )
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'patients.csv'),
    toCsv(
      ['patient_id', 'age', 'weight_kg', 'egfr', 'pregnancy_status', 'diagnoses', 'medicines', 'is_near_miss'],
      patients
    )
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'hidden_labels.csv'),
    toCsv(
      ['patient_id', 'issue_type', 'severity', 'medicines_involved', 'description'],
      hiddenLabels
    )
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'near_misses.csv'),
    toCsv(
      ['patient_id', 'case_title', 'category', 'notes', 'expected_issue_type', 'expected_severity', 'expected_medicines'],
      nearMisses
    )
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify(
      {
        isMockData: true,
        generatedAt: new Date().toISOString(),
        note: 'Generated realistic mock datasets because organiser CSV files were not present in /public/data.',
        counts: {
          medicines: medicines.length,
          interactions: interactions.length,
          patients: patients.length,
          hidden_labels: hiddenLabels.length,
          near_misses: nearMisses.length,
        },
      },
      null,
      2
    ) + '\n'
  );

  console.log('Generated mock datasets:', {
    medicines: medicines.length,
    interactions: interactions.length,
    patients: patients.length,
    hidden_labels: hiddenLabels.length,
    near_misses: nearMisses.length,
  });
}

main();
