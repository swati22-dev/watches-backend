import { ENGRAVING_DEFAULT_CHARSET } from '../catalog.constants.js';
import type { Engraving } from '../catalog.types.js';

export interface EngravingRequest {
  location: string;
  font?: string;
  text: string;
}

export interface AcceptedEngraving {
  location: string;
  font: string;
  text: string;
}

export type EngravingReason =
  | 'UNKNOWN_LOCATION'
  | 'DUPLICATE_LOCATION'
  | 'FONT_NOT_ALLOWED'
  | 'TEXT_TOO_LONG'
  | 'CHARSET';

export interface EngravingProblem {
  location: string;
  reason: EngravingReason;
  message: string;
  [key: string]: unknown;
}

/**
 * S7 rules. Text is trimmed; empty text means no engraving at that location. A missing font gets the location's
 * default. Length counts characters as a person sees them (graphemes), not bytes. Every problem is reported, not just the first.
 */
export function checkEngravings(
  rules: Engraving | null,
  requests: readonly EngravingRequest[],
): { accepted: AcceptedEngraving[]; problems: EngravingProblem[] } {
  const accepted: AcceptedEngraving[] = [];
  const problems: EngravingProblem[] = [];
  const seen = new Set<string>();

  for (const r of requests) {
    const text = r.text.trim();
    if (!text) continue;
    const loc = rules?.locations.find((l) => l.code === r.location);
    if (!loc) {
      problems.push({
        location: r.location,
        reason: 'UNKNOWN_LOCATION',
        message: rules
          ? `${r.location} is not an engraving location of this watch`
          : 'This watch cannot be engraved',
      });
      continue;
    }
    if (seen.has(loc.code)) {
      problems.push({
        location: loc.code,
        reason: 'DUPLICATE_LOCATION',
        message: `${loc.label} is given more than once`,
      });
      continue;
    }
    seen.add(loc.code);
    const font = r.font ?? loc.defaultFont;
    const before = problems.length;
    if (!loc.fonts.includes(font))
      problems.push({
        location: loc.code,
        reason: 'FONT_NOT_ALLOWED',
        message: `${font} is not offered on ${loc.label}`,
        allowed: loc.fonts,
      });
    const length = [...new Intl.Segmenter().segment(text)].length;
    if (length > loc.maxChars)
      problems.push({
        location: loc.code,
        reason: 'TEXT_TOO_LONG',
        message: `${loc.label} takes at most ${loc.maxChars} characters (got ${length})`,
        maxChars: loc.maxChars,
      });
    if (!new RegExp(loc.charset ?? ENGRAVING_DEFAULT_CHARSET, 'u').test(text))
      problems.push({
        location: loc.code,
        reason: 'CHARSET',
        message: loc.charset
          ? `${loc.label} has characters that cannot be engraved`
          : `${loc.label} allows letters, digits, spaces and . , & ' - only`,
      });
    if (problems.length === before)
      accepted.push({ location: loc.code, font, text });
  }
  return { accepted, problems };
}
