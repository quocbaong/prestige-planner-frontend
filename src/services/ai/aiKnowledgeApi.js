/**
 * Pure Gateway-only HTTP API client factory for AI Knowledge & Citations.
 *
 * Implements endpoints from AI_SERVICE_API_CONTRACT.md (§1, §4, §5, P0 DocumentSummary),
 * ai-knowledge.openapi.json, AI_SERVICE_FE_IMPLEMENTATION_PLAN.md (§8.1, §8.3, §20.2),
 * and AI_SERVICE_BUSINESS_SPEC.md (§17).
 *
 * No '@/' imports so this module works under both Vite and node --test.
 */

import { isValidIdempotencyKey, newIdempotencyKey } from './aiChatApi.js';
import { mapAiError } from './aiErrors.js';

export const KNOWLEDGE_SOURCE_TYPES = Object.freeze([
  'PLATFORM_FAQ',
  'EVENT_FAQ',
  'EVENT_POLICY',
  'EVENT_CONTENT',
]);

export const KNOWLEDGE_SCOPES = Object.freeze([
  'PLATFORM_PUBLIC',
  'EVENT_PUBLIC',
  'EVENT_OWNER_ONLY',
]);

export const KNOWLEDGE_LOCALES = Object.freeze(['vi-VN', 'en-US']);
export const KNOWLEDGE_REVIEW_DECISIONS = Object.freeze(['APPROVE', 'REJECT']);
export const AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE = 'AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE';

const SOURCE_TYPE_SET = new Set(KNOWLEDGE_SOURCE_TYPES);
const SCOPE_SET = new Set(KNOWLEDGE_SCOPES);
const LOCALE_SET = new Set(KNOWLEDGE_LOCALES);
const DECISION_SET = new Set(KNOWLEDGE_REVIEW_DECISIONS);

const CREATE_DOC_FIELDS = new Set([
  'title',
  'sourceType',
  'scope',
  'eventId',
  'text',
  'locale',
  'effectiveFrom',
  'effectiveTo',
]);

const LIST_DOCS_FIELDS = new Set(['scope', 'eventId', 'status', 'cursor', 'limit']);
const GET_DOC_FIELDS = new Set(['documentVersion']);
const CREATE_VERSION_FIELDS = new Set([
  'expectedVersion',
  'title',
  'text',
  'locale',
  'effectiveFrom',
  'effectiveTo',
]);
const EXPECTED_VERSION_FIELDS = new Set(['expectedVersion']);
const REVIEW_FIELDS = new Set(['expectedVersion', 'decision', 'reason']);
const WITHDRAW_FIELDS = new Set(['expectedVersion', 'reason']);
const REINDEX_FIELDS = new Set(['documentVersion', 'expectedVersion']);

function extractRawCode(rawError) {
  if (!rawError || typeof rawError !== 'object') {
    return null;
  }
  return (
    rawError.apiError?.code ||
    rawError.apiError?.errorCode ||
    rawError.response?.data?.code ||
    rawError.response?.data?.errorCode ||
    rawError.errorCode ||
    rawError.code ||
    null
  );
}

function extractDetails(rawError) {
  if (!rawError || typeof rawError !== 'object') {
    return [];
  }
  if (Array.isArray(rawError.apiError?.details)) return rawError.apiError.details;
  if (Array.isArray(rawError.response?.data?.details)) return rawError.response.data.details;
  if (Array.isArray(rawError.details)) return rawError.details;
  return [];
}

function extractStatus(rawError) {
  if (!rawError || typeof rawError !== 'object') {
    return null;
  }
  const raw =
    rawError.apiError?.status ||
    rawError.response?.status ||
    rawError.status ||
    rawError.httpStatus ||
    null;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

export function createKnowledgeError(rawError) {
  const rawCode = extractRawCode(rawError);
  if (rawCode === AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE) {
    const userMessage =
      'Chức năng tài liệu riêng tư (EVENT_OWNER_ONLY) tạm thời không khả dụng do khóa mã hóa chưa sẵn sàng.';
    const error = new Error(userMessage);
    error.name = 'AiApiError';
    Object.assign(error, {
      code: AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE,
      httpStatus: extractStatus(rawError) ?? 503,
      uxState: 'disabled',
      userMessageKey: 'ai.error.knowledge_encryption_unavailable',
      userMessage,
      message: userMessage,
      keepDraft: true,
      autoRetry: false,
      action: 'disable',
      retryAfter: null,
      details: extractDetails(rawError),
    });
    return error;
  }

  const mapped = mapAiError(rawError);
  const error = new Error(mapped.message);
  error.name = 'AiApiError';
  Object.assign(error, mapped);
  return error;
}

function throwValidationError(field, reason) {
  throw createKnowledgeError({
    code: 'AI_INPUT_INVALID',
    status: 422,
    details: [{ field, reason }],
  });
}

function assertPlainObject(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throwValidationError(field, `${field} must be an object`);
  }
}

function rejectUnknownFields(obj, allowedFields) {
  for (const key of Object.keys(obj)) {
    if (!allowedFields.has(key)) {
      throwValidationError(key, `Unknown field '${key}' is not allowed`);
    }
  }
}

function assertNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throwValidationError(field, `${field} must be a non-empty string`);
  }
}

function assertPositiveInt(value, field) {
  if (!Number.isInteger(value) || value < 1) {
    throwValidationError(field, `${field} must be an integer >= 1`);
  }
}

function assertBoundedString(value, field, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    throwValidationError(field, `${field} must be a string with length between ${min} and ${max}`);
  }
}

function assertEffectiveWindow(effectiveFrom, effectiveTo) {
  let fromMs = null;
  let toMs = null;

  if (effectiveFrom !== undefined && effectiveFrom !== null) {
    if (typeof effectiveFrom !== 'string' || effectiveFrom.trim().length === 0) {
      throwValidationError('effectiveFrom', 'effectiveFrom must be a valid ISO date-time string');
    }
    fromMs = Date.parse(effectiveFrom);
    if (Number.isNaN(fromMs)) {
      throwValidationError('effectiveFrom', 'effectiveFrom must be a valid ISO date-time string');
    }
  }

  if (effectiveTo !== undefined && effectiveTo !== null) {
    if (typeof effectiveTo !== 'string' || effectiveTo.trim().length === 0) {
      throwValidationError('effectiveTo', 'effectiveTo must be a valid ISO date-time string');
    }
    toMs = Date.parse(effectiveTo);
    if (Number.isNaN(toMs)) {
      throwValidationError('effectiveTo', 'effectiveTo must be a valid ISO date-time string');
    }
  }

  if (fromMs !== null && toMs !== null && fromMs >= toMs) {
    throwValidationError('effectiveTo', 'effectiveFrom must be strictly before effectiveTo');
  }
}

function resolveIdempotencyKey(key) {
  if (key === undefined || key === null) {
    return newIdempotencyKey('know');
  }
  if (!isValidIdempotencyKey(key)) {
    throwValidationError('Idempotency-Key', 'Idempotency-Key must be 1..64 chars of [A-Za-z0-9._:-]');
  }
  return key;
}

function pickDefined(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }
  return result;
}

export function createAiKnowledgeApi(httpClient, { aiEnabled = false } = {}) {
  if (
    !httpClient ||
    typeof httpClient.get !== 'function' ||
    typeof httpClient.post !== 'function' ||
    typeof httpClient.delete !== 'function'
  ) {
    throw new Error('httpClient with get(), post(), and delete() methods is required to createAiKnowledgeApi');
  }

  const isEnabled = aiEnabled === true;

  function assertAiEnabled() {
    if (!isEnabled) {
      throw createKnowledgeError({
        code: 'AI_DISABLED',
        status: 503,
      });
    }
  }

  return {
    async createDocument(body, key) {
      assertAiEnabled();
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, CREATE_DOC_FIELDS);

      assertBoundedString(body.title, 'title', 1, 255);
      if (!SOURCE_TYPE_SET.has(body.sourceType)) {
        throwValidationError('sourceType', `Invalid sourceType '${body.sourceType}'`);
      }
      if (!SCOPE_SET.has(body.scope)) {
        throwValidationError('scope', `Invalid scope '${body.scope}'`);
      }
      if (body.scope === 'PLATFORM_PUBLIC') {
        if (body.eventId !== undefined && body.eventId !== null) {
          throwValidationError('eventId', 'eventId is forbidden when scope is PLATFORM_PUBLIC');
        }
      } else {
        assertNonEmptyString(body.eventId, 'eventId');
      }
      assertBoundedString(body.text, 'text', 1, 100000);
      if (!LOCALE_SET.has(body.locale)) {
        throwValidationError('locale', `Invalid locale '${body.locale}'`);
      }
      assertEffectiveWindow(body.effectiveFrom, body.effectiveTo);

      const resolvedKey = resolveIdempotencyKey(key);
      const payload = pickDefined(body, CREATE_DOC_FIELDS);
      if (body.scope === 'PLATFORM_PUBLIC') {
        delete payload.eventId;
      }

      try {
        const response = await httpClient.post('/ai/knowledge/documents', payload, {
          headers: { 'Idempotency-Key': resolvedKey },
        });
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async listDocuments(params = {}) {
      assertAiEnabled();
      assertPlainObject(params, 'params');
      rejectUnknownFields(params, LIST_DOCS_FIELDS);

      if (params.scope !== undefined && !SCOPE_SET.has(params.scope)) {
        throwValidationError('scope', `Invalid scope '${params.scope}'`);
      }
      if (params.eventId !== undefined) {
        assertNonEmptyString(params.eventId, 'eventId');
      }
      if (params.status !== undefined) {
        assertNonEmptyString(params.status, 'status');
      }
      if (params.cursor !== undefined) {
        assertNonEmptyString(params.cursor, 'cursor');
      }
      if (params.limit !== undefined) {
        if (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 50) {
          throwValidationError('limit', 'limit must be an integer between 1 and 50');
        }
      }

      const cleanParams = pickDefined(params, LIST_DOCS_FIELDS);

      try {
        const response = await httpClient.get('/ai/knowledge/documents', {
          params: cleanParams,
        });
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async getDocument(id, params = {}) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPlainObject(params, 'params');
      rejectUnknownFields(params, GET_DOC_FIELDS);

      if (params.documentVersion !== undefined) {
        assertPositiveInt(params.documentVersion, 'documentVersion');
      }

      const cleanParams = pickDefined(params, GET_DOC_FIELDS);
      const config = Object.keys(cleanParams).length > 0 ? { params: cleanParams } : undefined;

      try {
        const response = await (config
          ? httpClient.get(`/ai/knowledge/documents/${encodeURIComponent(id)}`, config)
          : httpClient.get(`/ai/knowledge/documents/${encodeURIComponent(id)}`));
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async createVersion(id, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, CREATE_VERSION_FIELDS);

      assertPositiveInt(body.expectedVersion, 'expectedVersion');
      assertBoundedString(body.title, 'title', 1, 255);
      assertBoundedString(body.text, 'text', 1, 100000);
      if (!LOCALE_SET.has(body.locale)) {
        throwValidationError('locale', `Invalid locale '${body.locale}'`);
      }
      assertEffectiveWindow(body.effectiveFrom, body.effectiveTo);

      const resolvedKey = resolveIdempotencyKey(key);
      const payload = pickDefined(body, CREATE_VERSION_FIELDS);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/versions`,
          payload,
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async submitVersion(id, n, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPositiveInt(n, 'documentVersion');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, EXPECTED_VERSION_FIELDS);
      assertPositiveInt(body.expectedVersion, 'expectedVersion');

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/versions/${encodeURIComponent(n)}/submit`,
          { expectedVersion: body.expectedVersion },
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async reviewVersion(id, n, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPositiveInt(n, 'documentVersion');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, REVIEW_FIELDS);

      assertPositiveInt(body.expectedVersion, 'expectedVersion');
      if (!DECISION_SET.has(body.decision)) {
        throwValidationError('decision', `Invalid decision '${body.decision}'`);
      }
      assertBoundedString(body.reason, 'reason', 10, 1000);

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/versions/${encodeURIComponent(n)}/review`,
          {
            expectedVersion: body.expectedVersion,
            decision: body.decision,
            reason: body.reason,
          },
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async activateVersion(id, n, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPositiveInt(n, 'documentVersion');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, EXPECTED_VERSION_FIELDS);
      assertPositiveInt(body.expectedVersion, 'expectedVersion');

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/versions/${encodeURIComponent(n)}/activate`,
          { expectedVersion: body.expectedVersion },
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async withdrawVersion(id, n, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPositiveInt(n, 'documentVersion');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, WITHDRAW_FIELDS);
      assertPositiveInt(body.expectedVersion, 'expectedVersion');
      assertNonEmptyString(body.reason, 'reason');

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/versions/${encodeURIComponent(n)}/withdraw`,
          {
            expectedVersion: body.expectedVersion,
            reason: body.reason,
          },
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async reindex(id, body, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPlainObject(body, 'body');
      rejectUnknownFields(body, REINDEX_FIELDS);
      assertPositiveInt(body.documentVersion, 'documentVersion');
      assertPositiveInt(body.expectedVersion, 'expectedVersion');

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.post(
          `/ai/knowledge/documents/${encodeURIComponent(id)}/reindex`,
          {
            documentVersion: body.documentVersion,
            expectedVersion: body.expectedVersion,
          },
          { headers: { 'Idempotency-Key': resolvedKey } }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async deleteDocument(id, expectedVersion, key) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');
      assertPositiveInt(expectedVersion, 'expectedVersion');

      const resolvedKey = resolveIdempotencyKey(key);

      try {
        const response = await httpClient.delete(
          `/ai/knowledge/documents/${encodeURIComponent(id)}`,
          {
            params: { expectedVersion },
            headers: { 'Idempotency-Key': resolvedKey },
          }
        );
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },

    async getJob(id) {
      assertAiEnabled();
      assertNonEmptyString(id, 'id');

      try {
        const response = await httpClient.get(`/ai/knowledge/jobs/${encodeURIComponent(id)}`);
        return response?.data;
      } catch (error) {
        throw createKnowledgeError(error);
      }
    },
  };
}

export default createAiKnowledgeApi;
