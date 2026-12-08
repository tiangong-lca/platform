import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import {
  parseAnnualSupplyVolumeText,
  sanitizeAnnualSupplyVolumeNumericInput,
} from '@/services/processes/annualSupplyOrProductionVolume';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === '[object Object]';

const isLangEntry = (value: unknown): value is Record<string, unknown> =>
  isPlainObject(value) &&
  Object.prototype.hasOwnProperty.call(value, '@xml:lang') &&
  Object.keys(value).every((key) => key === '@xml:lang' || key === '#text');

const hasMeaningfulLangText = (text: unknown): boolean => {
  if (typeof text === 'string') {
    const trimmed = text.trim();
    return trimmed !== '' && trimmed !== 'undefined';
  }
  return text !== undefined && text !== null;
};

const canonicalizeLangEntry = (
  entry: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  const lang = entry['@xml:lang'];
  const text = entry['#text'];
  if (typeof lang !== 'string' || !lang.trim() || !hasMeaningfulLangText(text)) {
    return undefined;
  }
  return {
    '#text': text,
    '@xml:lang': lang,
  };
};

const canonicalizeAnnualSupplyVolume = (value: unknown): string | undefined => {
  const candidates: unknown[] = [];
  if (typeof value === 'string' || typeof value === 'number') {
    candidates.push(value);
  } else if (Array.isArray(value)) {
    const english = value.find(
      (item) =>
        isPlainObject(item) &&
        typeof item['@xml:lang'] === 'string' &&
        item['@xml:lang'].trim().toLowerCase() === CANONICAL_CONTENT_LANGUAGE &&
        hasMeaningfulLangText(item['#text']),
    );
    if (english && isPlainObject(english)) candidates.push(english['#text']);
    for (const item of value) {
      if (isPlainObject(item) && hasMeaningfulLangText(item['#text'])) {
        candidates.push(item['#text']);
      } else if (typeof item === 'string' || typeof item === 'number') {
        candidates.push(item);
      }
    }
  } else if (isPlainObject(value) && hasMeaningfulLangText(value['#text'])) {
    candidates.push(value['#text']);
  }
  for (const candidate of candidates) {
    const raw = typeof candidate === 'number' ? String(candidate) : candidate;
    const { numericText } = parseAnnualSupplyVolumeText(raw);
    const sanitized = sanitizeAnnualSupplyVolumeNumericInput(numericText);
    if (sanitized) return sanitized;
  }
  return undefined;
};

const canonicalizeDraftValue = (value: unknown): unknown => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    return value.trim() === '' || value === 'undefined' ? undefined : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    if (value.some((item) => isLangEntry(item))) {
      const entries = value
        .filter((item): item is Record<string, unknown> => isLangEntry(item))
        .map(canonicalizeLangEntry)
        .filter((item): item is Record<string, unknown> => item !== undefined);
      if (entries.length === 0) return undefined;
      if (entries.length === 1) return entries[0];
      return entries;
    }
    const items = value.map(canonicalizeDraftValue).filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }
  if (isLangEntry(value)) {
    return canonicalizeLangEntry(value);
  }
  if (isPlainObject(value)) {
    const entries = Object.keys(value)
      .filter((key) => key !== 'common:timeStamp')
      .sort()
      .map(
        (key) =>
          [
            key,
            key === 'annualSupplyOrProductionVolume'
              ? canonicalizeAnnualSupplyVolume(value[key])
              : canonicalizeDraftValue(value[key]),
          ] as const,
      )
      .filter(([, nested]) => nested !== undefined);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return value;
};

// Canonicalize unordered draft payloads and drop empty auto-seeded language stubs
// so untouched forms match persisted datasets while preserving 0 and false.
export const serializeDraftSnapshot = (json: unknown): string =>
  JSON.stringify(canonicalizeDraftValue(json) ?? {});
