/**
 * Pure Gateway-only HTTP API client factory for Organizer Copilot generations.
 *
 * Implements endpoints from API Contract §6, §9, §15.4 and Plan §8.2.
 * Call sites pass the shared axios instance from '@/lib/axios'; this module
 * avoids '@/' imports so it runs under both Vite and node --test.
 */

import { mapAiError } from './aiErrors.js';
import { VN_TIMEZONE } from '../../lib/vnTime.js';

export const COPILOT_BRIEF_MIN_CHARS = 1;
export const COPILOT_BRIEF_MAX_CHARS = 8000;

export const COPILOT_GENERATION_TYPES = Object.freeze([
  'EVENT_DRAFT',
  'DESCRIPTION',
  'SCHEDULE',
  'TIMELINE',
  'CHECKLIST',
  'BANNER',
  'MARKETING_EMAIL',
  'MARKETING_SOCIAL',
  'ANNOUNCEMENT',
]);

export const COPILOT_ALLOWED_LOCALES = Object.freeze(['vi-VN', 'en-US']);

export const COPILOT_CONSTRAINT_ALLOWLIST = Object.freeze({
  EVENT_DRAFT: Object.freeze([
    'audience',
    'maxAttendees',
    'startDate',
    'endDate',
    'venue',
    'address',
    'city',
    'eventFormat',
    'tone',
    'existingContent',
  ]),
  DESCRIPTION: Object.freeze([
    'audience',
    'eventFormat',
    'tone',
    'existingContent',
  ]),
  SCHEDULE: Object.freeze([
    'startDate',
    'endDate',
    'eventFormat',
    'maxItems',
    'existingContent',
  ]),
  TIMELINE: Object.freeze([
    'startDate',
    'endDate',
    'maxItems',
    'existingContent',
  ]),
  CHECKLIST: Object.freeze([
    'startDate',
    'eventFormat',
    'maxAttendees',
    'maxItems',
    'existingContent',
  ]),
  BANNER: Object.freeze([
    'audience',
    'eventFormat',
    'city',
    'tone',
    'existingContent',
  ]),
  MARKETING_EMAIL: Object.freeze(['audience', 'tone', 'existingContent']),
  MARKETING_SOCIAL: Object.freeze(['audience', 'tone', 'existingContent']),
  ANNOUNCEMENT: Object.freeze(['audience', 'tone', 'existingContent']),
});

const COPILOT_TYPE_SET = new Set(COPILOT_GENERATION_TYPES);
const COPILOT_LOCALE_SET = new Set(COPILOT_ALLOWED_LOCALES);
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
const COPILOT_IMAGE_PATH_PATTERN =
  /^(?:\/api\/v1)?(\/ai\/organizer\/generations\/[A-Za-z0-9-]+\/images\/[A-Za-z0-9-]+)$/;

export function isValidIdempotencyKey(key) {
  return typeof key === 'string' && IDEMPOTENCY_KEY_PATTERN.test(key);
}

export function newIdempotencyKey(prefix = 'copilot') {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const safePrefix = String(prefix).replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 16);
  return safePrefix ? `${safePrefix}-${id}` : id;
}

export function isHttpAbortError(error) {
  if (!error || typeof error !== 'object') return false;
  return (
    error.isAbort === true ||
    error.name === 'AbortError' ||
    error.name === 'CanceledError' ||
    error.code === 'ERR_CANCELED'
  );
}

export function createAiError(rawError) {
  const mapped = mapAiError(rawError);
  const error = new Error(mapped.message);
  error.name = 'AiApiError';
  Object.assign(error, mapped);
  return error;
}

function throwInputInvalid(field, reason) {
  throw createAiError({
    code: 'AI_INPUT_INVALID',
    status: 422,
    details: [{ field, reason }],
  });
}

function requireIdempotencyKey(key) {
  if (!isValidIdempotencyKey(key)) {
    throwInputInvalid('idempotencyKey', 'INVALID_IDEMPOTENCY_KEY');
  }
  return key;
}

function defaultTimezone() {
  return VN_TIMEZONE;
}

/**
 * Validates and builds the exact Contract §6 CreateGeneration request body.
 * Rejects invalid types, out-of-range briefs, and disallowed constraint fields
 * without issuing an HTTP request.
 */
export function buildCreateGenerationBody(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throwInputInvalid('body', 'INVALID_OBJECT');
  }

  const { type, brief, locale, timezone, eventId, constraints, formRevision } = input;

  if (typeof type !== 'string' || !COPILOT_TYPE_SET.has(type)) {
    throwInputInvalid('type', 'UNSUPPORTED_GENERATION_TYPE');
  }

  if (
    typeof brief !== 'string' ||
    brief.trim().length < COPILOT_BRIEF_MIN_CHARS ||
    brief.length > COPILOT_BRIEF_MAX_CHARS
  ) {
    throwInputInvalid('brief', 'LENGTH_OUT_OF_RANGE');
  }

  const resolvedLocale = locale === undefined || locale === null ? 'vi-VN' : locale;
  if (typeof resolvedLocale !== 'string' || !COPILOT_LOCALE_SET.has(resolvedLocale)) {
    throwInputInvalid('locale', 'UNSUPPORTED_LOCALE');
  }

  const resolvedTimezone =
    timezone === undefined || timezone === null ? defaultTimezone() : timezone;
  if (
    typeof resolvedTimezone !== 'string' ||
    resolvedTimezone.trim().length < 1 ||
    resolvedTimezone.length > 64
  ) {
    throwInputInvalid('timezone', 'INVALID_TIMEZONE');
  }

  const body = {
    type,
    brief,
    locale: resolvedLocale,
    timezone: resolvedTimezone.trim(),
  };

  if (type === 'BANNER') {
    for (const key of ['backgroundId', 'improveFrom']) {
      if (input[key] == null) continue;
      if (typeof input[key] !== 'string' ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input[key])) {
        throwInputInvalid(key, 'INVALID_UUID');
      }
      body[key] = input[key];
    }
  }

  if (eventId !== undefined && eventId !== null) {
    if (typeof eventId !== 'string' || eventId.trim().length < 1) {
      throwInputInvalid('eventId', 'INVALID_EVENT_ID');
    }
    body.eventId = eventId.trim();
  }

  if (constraints !== undefined && constraints !== null) {
    if (typeof constraints !== 'object' || Array.isArray(constraints)) {
      throwInputInvalid('constraints', 'INVALID_CONSTRAINTS_OBJECT');
    }
    const allowed = new Set(COPILOT_CONSTRAINT_ALLOWLIST[type]);
    const sanitizedConstraints = {};
    for (const [key, value] of Object.entries(constraints)) {
      if (!allowed.has(key)) {
        throwInputInvalid(`constraints.${key}`, 'UNKNOWN_CONSTRAINT_FIELD');
      }
      if (value === undefined) continue;
      if (key === 'maxItems') {
        if (!Number.isInteger(value) || value < 1 || value > 30) {
          throwInputInvalid('constraints.maxItems', 'OUT_OF_RANGE');
        }
      }
      if (key === 'maxAttendees') {
        if (!Number.isInteger(value) || value < 1) {
          throwInputInvalid('constraints.maxAttendees', 'OUT_OF_RANGE');
        }
      }
      sanitizedConstraints[key] = value;
    }
    body.constraints = sanitizedConstraints;
  }

  if (formRevision !== undefined && formRevision !== null) {
    if (!Number.isInteger(formRevision) || formRevision < 0) {
      throwInputInvalid('formRevision', 'INVALID_FORM_REVISION');
    }
    body.formRevision = formRevision;
  }

  return body;
}

function normalizeImageUrl(url) {
  if (typeof url !== 'string' || !url.trim()) {
    throwInputInvalid('url', 'IMAGE_URL_REQUIRED');
  }
  const trimmed = url.trim();
  const match = COPILOT_IMAGE_PATH_PATTERN.exec(trimmed);
  if (!match) {
    throwInputInvalid('url', 'INVALID_IMAGE_URL');
  }
  return match[1];
}

function wrapRequestError(error) {
  if (isHttpAbortError(error)) {
    const abortError = new Error('Request aborted');
    abortError.name = 'AbortError';
    abortError.code = error.code || 'ERR_CANCELED';
    abortError.isAbort = true;
    throw abortError;
  }
  throw createAiError(error);
}

export function createAiCopilotApi(httpClient, { aiEnabled = true } = {}) {
  if (!httpClient || typeof httpClient.get !== 'function' || typeof httpClient.post !== 'function') {
    throw new Error('httpClient with get() and post() methods is required to createAiCopilotApi');
  }

  const isEnabled = aiEnabled === true;

  function assertAiEnabled() {
    if (!isEnabled) {
      throw createAiError({
        code: 'AI_DISABLED',
        status: 503,
      });
    }
  }

  return {
    async previewBrief(brief, timezone) {
      assertAiEnabled();
      const body = buildCreateGenerationBody({ type: 'EVENT_DRAFT', brief, locale: 'vi-VN', timezone });
      try {
        const response = await httpClient.post('/ai/organizer/generations/preview', body);
        return response.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async createGeneration(input, idempotencyKey) {
      assertAiEnabled();
      const body = buildCreateGenerationBody(input);
      const key = requireIdempotencyKey(idempotencyKey);

      try {
        const response = await httpClient.post('/ai/organizer/generations', body, {
          headers: { 'Idempotency-Key': key },
        });
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    /** Today's per-organizer Copilot usage: {day, resetAt, text:{used,limit,remaining}, banner:{…}}. */
    async getCopilotQuota() {
      try {
        const response = await httpClient.get('/ai/organizer/generations/quota');
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async getGeneration(id, config) {
      if (typeof id !== 'string' || !id.trim()) {
        throwInputInvalid('id', 'GENERATION_ID_REQUIRED');
      }

      try {
        const url = `/ai/organizer/generations/${encodeURIComponent(id.trim())}`;
        const response = await (config ? httpClient.get(url, config) : httpClient.get(url));
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async cancelGeneration(id, expectedVersion, key) {
      assertAiEnabled();
      if (typeof id !== 'string' || !id.trim()) {
        throwInputInvalid('id', 'GENERATION_ID_REQUIRED');
      }
      if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
        throwInputInvalid('expectedVersion', 'INVALID_EXPECTED_VERSION');
      }
      const idempotencyKey = requireIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/organizer/generations/${encodeURIComponent(id.trim())}/cancel`,
          { expectedVersion },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        );
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async retryGeneration(id, expectedVersion, key) {
      assertAiEnabled();
      if (typeof id !== 'string' || !id.trim()) {
        throwInputInvalid('id', 'GENERATION_ID_REQUIRED');
      }
      if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
        throwInputInvalid('expectedVersion', 'INVALID_EXPECTED_VERSION');
      }
      const idempotencyKey = requireIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/organizer/generations/${encodeURIComponent(id.trim())}/retry`,
          { expectedVersion },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        );
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async uploadBackground(file) {
      assertAiEnabled();
      try {
        const response = await httpClient.put('/ai/organizer/generations/backgrounds', file, {
          headers: { 'Content-Type': file.type }, timeout: 60000,
        });
        return response.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },

    async getBackground(id) {
      assertAiEnabled();
      const url = '/ai/organizer/generations/backgrounds/' + encodeURIComponent(id);
      return (await httpClient.get(url, { responseType: 'blob' })).data;
    },

    async fetchGenerationImage(url) {
      const normalizedUrl = normalizeImageUrl(url);
      try {
        const response = await httpClient.get(normalizedUrl, { responseType: 'blob' });
        return response?.data;
      } catch (error) {
        wrapRequestError(error);
      }
    },
  };
}

export default createAiCopilotApi;
