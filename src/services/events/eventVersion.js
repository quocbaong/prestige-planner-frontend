/**
 * Pure helpers for optimistic concurrency (expectedVersion) on Event updates.
 *
 * References:
 * - Decision 21e
 * - API Contract §1 (VERSION_CONFLICT), §10
 * - Business Spec §9 step 3, §17 (stale form revision)
 */

export const VERSION_CONFLICT_MESSAGE = 'Sự kiện đã được sửa ở nơi khác, tải lại';

const STRING_FIELDS = Object.freeze([
  'title',
  'description',
  'shortDesc',
  'category',
  'venue',
  'address',
  'city',
  'bannerUrl',
  'thumbnailUrl',
  'timezone',
]);

const DATE_FIELDS = Object.freeze(['startDate', 'endDate', 'registrationDeadline']);

const NUMBER_FIELDS = Object.freeze(['latitude', 'longitude']);

function normalizeString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeIsoDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const ms = Date.parse(value.trim());
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

function normalizeInteger(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

function normalizeNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeFieldValue(key, value) {
  if (STRING_FIELDS.includes(key)) {
    return normalizeString(value);
  }
  if (DATE_FIELDS.includes(key)) {
    return normalizeIsoDate(value);
  }
  if (key === 'maxAttendees') {
    return normalizeInteger(value);
  }
  if (NUMBER_FIELDS.includes(key)) {
    return normalizeNumber(value);
  }
  if (key === 'tags') {
    return Array.isArray(value) ? value : null;
  }
  if (key === 'onlineConfig') {
    return value && typeof value === 'object' ? value : null;
  }
  return value === undefined ? null : value;
}

function valuesEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => item === b[idx]);
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Builds a PUT /organizer/events/{id} payload from controlled form state and version.
 * Always includes `expectedVersion` when a valid non-negative integer version is supplied.
 * When `options.baseline` is provided, only changed fields are included alongside `expectedVersion`.
 * When `options.clearableFields` includes a string field whose value is empty, `""` is sent
 * (if `baseline` is provided, only when the baseline value was non-empty).
 */
export function buildUpdatePayload(form = {}, version, options = {}) {
  const safeForm = form && typeof form === 'object' ? form : {};
  const baseline =
    options?.baseline && typeof options.baseline === 'object' ? options.baseline : null;
  const clearableFields = new Set(
    Array.isArray(options?.clearableFields) ? options.clearableFields : []
  );
  const payload = {};

  const candidateKeys = [
    ...STRING_FIELDS,
    ...DATE_FIELDS,
    'maxAttendees',
    ...NUMBER_FIELDS,
    'tags',
    'onlineConfig',
  ];

  for (const key of candidateKeys) {
    if (!Object.prototype.hasOwnProperty.call(safeForm, key)) continue;
    const normalized = normalizeFieldValue(key, safeForm[key]);
    if (normalized === null) {
      if (clearableFields.has(key) && typeof safeForm[key] === 'string') {
        if (baseline) {
          const baseNormalized = normalizeFieldValue(key, baseline[key]);
          if (baseNormalized !== null) {
            payload[key] = '';
          }
        } else {
          payload[key] = '';
        }
      }
      continue;
    }

    if (baseline) {
      const baseNormalized = normalizeFieldValue(key, baseline[key]);
      if (valuesEqual(normalized, baseNormalized)) {
        continue;
      }
    }

    payload[key] = normalized;
  }

  const parsedVersion = normalizeInteger(version);
  if (parsedVersion !== null && parsedVersion >= 0) {
    payload.expectedVersion = parsedVersion;
  }

  return payload;
}

/**
 * Detects whether an HTTP/API error represents a 409 VERSION_CONFLICT.
 */
export function isVersionConflict(err) {
  if (!err || typeof err !== 'object') return false;

  const status = err.response?.status ?? err.status ?? err.httpStatus ?? null;
  const code =
    err.response?.data?.code ??
    err.response?.data?.error ??
    err.data?.code ??
    err.code ??
    null;

  if (code === 'VERSION_CONFLICT') {
    return status === null || status === 409;
  }

  if (status === 409) {
    return !code;
  }

  return false;
}
