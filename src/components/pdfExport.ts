import { jsPDF } from 'jspdf';
import { MANDATORY_DISCLAIMER } from '@/engine/safetyEngine';
import type { SafetyReport } from '@/engine/types';

export function exportSafetyReportPdf(report: SafetyReport): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 56) {
      doc.addPage();
      y = 48;
    }
  };

  const addWrappedText = (text: string, fontSize: number, bold = false, color: [number, number, number] = [15, 23, 42]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(fontSize + 5);
      doc.text(line, margin, y);
      y += fontSize + 4;
    }
  };

  // Header
  addWrappedText('MedSafe – Second Pair of Eyes: Medication Safety Report', 15, true, [11, 95, 165]);
  addWrappedText(
    `Report ID: ${report.id}   |   Generated: ${new Date(report.createdAt).toLocaleString()}   |   Clinician: ${report.createdBy}`,
    9,
    false,
    [71, 85, 105]
  );
  y += 8;

  // Patient Summary
  addWrappedText('Patient Profile', 12, true);
  addWrappedText(
    `Patient ID: ${report.patient.patientId || 'Ad-hoc check'}   |   Age: ${report.patient.age ?? 'Not provided'}   |   Weight: ${report.patient.weightKg ?? 'Not provided'} kg   |   eGFR: ${report.patient.egfr ?? 'Not provided'} mL/min/1.73m²   |   Pregnancy: ${report.patient.pregnancyStatus}`,
    10
  );
  addWrappedText(
    `Diagnoses: ${report.patient.diagnoses.length > 0 ? report.patient.diagnoses.join(', ') : 'None entered'}`,
    10
  );
  y += 8;

  // Coverage Summary
  addWrappedText('Scope Checked & Limitations', 12, true);
  addWrappedText(
    `Checked medicines (${report.coverage.checkedMedicinesCount}/${report.coverage.totalSubmittedMedicines}): ${report.coverage.checkedMedicines.join(', ') || 'None'}`,
    10
  );
  for (const note of report.coverage.notCheckedNotes) {
    addWrappedText(`• Not checked / Limitation: ${note}`, 9.5, false, [146, 64, 14]);
  }
  y += 8;

  // Alerts
  addWrappedText(`Prioritised Findings (${report.alerts.length})`, 12, true);
  if (report.emptyMessage) {
    addWrappedText(report.emptyMessage, 10.5, true, [15, 23, 42]);
  } else {
    for (const alert of report.alerts) {
      ensureSpace(85);
      addWrappedText(
        `[${alert.severity.toUpperCase()}] ${alert.issueType}: ${alert.medicinesInvolved.join(' + ')} (Match: ${alert.matchingConfidence}%, Finding: ${alert.findingConfidence})`,
        10.5,
        true,
        alert.severity === 'Critical' ? [185, 28, 28] : [15, 23, 42]
      );
      addWrappedText(`Reason: ${alert.explanation}`, 9.5);
      addWrappedText(`Suggested action: ${alert.suggestedAction}`, 9.5);
      addWrappedText(`Limitations: ${alert.limitations}`, 9, false, [71, 85, 105]);
      const decision = report.decisions[alert.id];
      if (decision) {
        addWrappedText(
          `Clinician decision: ${decision.action.toUpperCase()} by ${decision.decidedBy}${decision.reason ? ` (${decision.reason})` : ''}`,
          9,
          true,
          [11, 95, 165]
        );
      }
      y += 6;
    }
  }

  // Mandatory disclaimer at bottom
  ensureSpace(48);
  y += 12;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  addWrappedText(`CLINICAL DISCLAIMER: ${MANDATORY_DISCLAIMER}`, 9, true, [51, 65, 85]);

  doc.save(`MedSafe-Report-${report.id}.pdf`);
}

export function exportPatientSummaryPdf(
  patientName: string,
  patientId: string,
  sharedNotes: Array<{ sharedAt: string; sharedBy: string; alert: SafetyReport['alerts'][number] }>
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const addLine = (
    text: string,
    fontSize: number,
    bold = false,
    color: [number, number, number] = [15, 23, 42]
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      if (y > doc.internal.pageSize.getHeight() - 56) {
        doc.addPage();
        y = 48;
      }
      doc.text(line, margin, y);
      y += fontSize + 4;
    }
  };

  addLine('MedSafe – Patient Medication Summary Handout', 16, true, [11, 95, 165]);
  addLine(
    `Patient: ${patientName} (${patientId})   |   Printed: ${new Date().toLocaleDateString()}`,
    10,
    false,
    [71, 85, 105]
  );
  y += 10;

  addLine(
    'IMPORTANT: Do not stop or change any medicine without speaking to your doctor.',
    10.5,
    true,
    [146, 64, 14]
  );
  y += 10;

  addLine(`Shared Notes From Your Doctor (${sharedNotes.length})`, 12, true);
  if (sharedNotes.length === 0) {
    addLine('No shared notes have been added yet.', 10);
  } else {
    for (const item of sharedNotes) {
      addLine(
        `• Medicines: ${item.alert.medicinesInvolved.join(' & ')} (${item.alert.issueType})`,
        10.5,
        true
      );
      addLine(`  Note: ${item.alert.explanation}`, 9.5);
      addLine(`  What to discuss: ${item.alert.suggestedAction}`, 9.5, false, [11, 95, 165]);
      y += 4;
    }
  }

  y += 16;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  addLine(`CLINICAL DISCLAIMER: ${MANDATORY_DISCLAIMER}`, 8.5, true, [71, 85, 105]);

  doc.save(`MedSafe-Patient-Summary-${patientId}.pdf`);
}
