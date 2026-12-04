/**
 * Pure string normalization utilities for medicine names, brands, and diagnoses.
 */

const DOSAGE_SUFFIX_REGEX =
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ug|g|kg|ml|l|iu|units?|%|meq|mmol)\b(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|hr|h|day))?/gi;

const FORM_WORDS_REGEX =
  /\b(?:tab(?:let)?s?|cap(?:sule)?s?|syrup|susp(?:ension)?|inj(?:ection)?|cream|ointment|gel|drops?|sr|xr|er|cr|dr|od|bd|tds|bid|tid|qd|prn)\b/gi;

/**
 * Normalizes a medicine name:
 * - lowercases
 * - strips common dosage/formulation suffixes (e.g., "500mg", "tablet")
 * - replaces hyphens/slashes/punctuation with spaces
 * - collapses repeated whitespace
 */
export function normalizeMedicineName(raw: string): string {
  if (!raw) return '';
  let text = raw.toLowerCase().trim();
  // Remove parenthetical notes like "(generic)" or "(500mg)"
  text = text.replace(/\([^)]*\)/g, ' ');
  // Remove dosage expressions
  text = text.replace(DOSAGE_SUFFIX_REGEX, ' ');
  // Remove dosage form words
  text = text.replace(FORM_WORDS_REGEX, ' ');
  // Replace non-alphanumeric separators with space, keeping hyphenated drug stems readable
  text = text.replace(/[^a-z0-9]+/g, ' ');
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * Normalizes a general clinical term (e.g., diagnosis or class name).
 */
export function normalizeClinicalTerm(raw: string): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Splits a multi-value cell (semicolon, pipe, or comma separated).
 */
export function splitMultiValue(raw: unknown): string[] {
  if (raw === null || raw === undefined) return [];
  const str = String(raw).trim();
  if (!str) return [];
  return str
    .split(/[;|,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parses pasted multi-line or comma/semicolon-separated medicine list input.
 */
export function parseMedicineListInput(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\r\n,;]+/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim())
    .filter(Boolean);
}
