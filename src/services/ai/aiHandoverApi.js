/**
 * Pure Gateway-only HTTP API client factory for AI-to-Human Handover.
 *
 * Implements API Contract §3 & §15.4:
 * - POST /api/v1/chat/conversations/{id}/handover
 * - GET  /api/v1/chat/conversations/{id}/handovers/{operationId}
 *
 * No '@/' imports so this module works under both Vite and node --test.
 */

import { mapAiError } from './aiErrors.js';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
const HANDOVER_TOPICS = new Set(['TICKET_INFO', 'EVENT_PROGRAM', 'REFUND_SUPPORT', 'OTHER']);

function createHandoverError(rawError) {
  const mapped = mapAiError(rawError);
  const error = new Error(mapped.message);
  error.name = 'AiApiError';
  Object.assign(error, mapped);
  return error;
}

function invalidInput(field, reason) {
  return createHandoverError({
    code: 'AI_INPUT_INVALID',
    status: 422,
    details: [{ field, reason }],
  });
}

function normalizeHandoverResponse(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  return {
    operationId: data.operationId ?? null,
    sourceConversationId: data.sourceConversationId ?? null,
    targetConversationId: data.targetConversationId ?? null,
    targetMessageId: data.targetMessageId ?? null,
    messageSent: data.messageSent === true,
    status: data.status ?? null,
    version: data.version ?? null,
    errorCode: data.errorCode ?? null,
  };
}

export function createAiHandoverApi(httpClient, { aiEnabled = true } = {}) {
  if (!httpClient || typeof httpClient.get !== 'function' || typeof httpClient.post !== 'function') {
    throw new Error('httpClient with get() and post() methods is required to createAiHandoverApi');
  }

  const isEnabled = aiEnabled === true;

  function assertAiEnabled() {
    if (!isEnabled) {
      throw createHandoverError({
        code: 'AI_DISABLED',
        status: 503,
      });
    }
  }

  return {
    /**
     * Create or replay an idempotent handover operation.
     * Caller must pass a valid Idempotency-Key and must not pass shareSummary: false.
     */
    async createHandover(conversationId, payload, idempotencyKey) {
      assertAiEnabled();

      if (typeof conversationId !== 'string' || !conversationId.trim()) {
        throw invalidInput('conversationId', 'Conversation ID is required');
      }
      if (typeof idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        throw invalidInput('Idempotency-Key', 'Valid Idempotency-Key is required');
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw invalidInput('body', 'Handover payload is required');
      }

      const { eventId, topic, summary, shareSummary } = payload;

      if (shareSummary !== undefined && shareSummary !== true) {
        throw invalidInput('shareSummary', 'Explicit consent is required');
      }
      if (typeof eventId !== 'string' || !eventId.trim()) {
        throw invalidInput('eventId', 'Event ID is required');
      }
      if (typeof topic !== 'string' || !HANDOVER_TOPICS.has(topic)) {
        throw invalidInput('topic', 'Valid handover topic is required');
      }
      if (typeof summary !== 'string' || !summary.trim() || summary.length > 2000) {
        throw invalidInput('summary', 'Summary must be 1 to 2000 characters');
      }

      try {
        const response = await httpClient.post(
          `/chat/conversations/${encodeURIComponent(conversationId)}/handover`,
          {
            eventId,
            topic,
            summary,
            shareSummary: true,
          },
          {
            headers: {
              'Idempotency-Key': idempotencyKey,
            },
          }
        );

        return normalizeHandoverResponse(response?.data);
      } catch (error) {
        throw createHandoverError(error);
      }
    },

    /**
     * Fetch the current status of a handover operation.
     */
    async getHandover(conversationId, operationId) {
      if (typeof conversationId !== 'string' || !conversationId.trim()) {
        throw invalidInput('conversationId', 'Conversation ID is required');
      }
      if (typeof operationId !== 'string' || !operationId.trim()) {
        throw invalidInput('operationId', 'Operation ID is required');
      }

      try {
        const response = await httpClient.get(
          `/chat/conversations/${encodeURIComponent(conversationId)}/handovers/${encodeURIComponent(operationId)}`
        );

        return normalizeHandoverResponse(response?.data);
      } catch (error) {
        throw createHandoverError(error);
      }
    },
  };
}

export default createAiHandoverApi;
