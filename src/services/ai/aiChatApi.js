/**
 * Pure Gateway-only HTTP API client factory and message mapper for AI Chat.
 *
 * Implements endpoints from API Contract §3, §9, §15.1 and Plan §8.1.
 * Strict fail-closed error handling with catalogued Vietnamese error messages,
 * safe parameter mapping, and support for Idempotency-Key headers.
 *
 * No '@/' imports so this module works under both Vite and node --test.
 */

import { mapAiError } from './aiErrors.js';
import { validateCards } from '../../components/ai/aiResourceCards.js';

/** The Idempotency-Key format Chat accepts (contract: 1..64 chars); anything else is a 422 AI_INPUT_INVALID. */
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

export function isValidIdempotencyKey(key) {
  return typeof key === 'string' && IDEMPOTENCY_KEY_PATTERN.test(key);
}

/**
 * A fresh Idempotency-Key: a short prefix plus a random UUID, never user or conversation IDs
 * (which pushed keys past 64 characters). The server already scopes keys per user.
 */
export function newIdempotencyKey(prefix = '') {
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const safePrefix = String(prefix).replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 16);
  return safePrefix ? `${safePrefix}-${id}` : id;
}

export function createAiError(rawError) {
  const mapped = mapAiError(rawError);
  const error = new Error(mapped.message);
  error.name = 'AiApiError';
  Object.assign(error, mapped);
  return error;
}

export function mapAiMessage(raw, currentUserId) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const senderId = raw.sender_id ?? raw.senderId ?? null;
  const senderRole = raw.sender_role ?? raw.senderRole ?? null;
  const isAssistant = senderRole === 'AI_ASSISTANT';
  const isSystem = senderRole === 'SYSTEM' || raw.kind === 'SYSTEM';
  const isMe =
    !isAssistant &&
    !isSystem &&
    currentUserId !== undefined &&
    currentUserId !== null &&
    String(senderId) === String(currentUserId);

  let sender = 'partner';
  if (isAssistant) {
    sender = 'assistant';
  } else if (isSystem) {
    sender = 'system';
  } else if (isMe) {
    sender = 'me';
  }

  // Contract requirement: seq MUST be kept as a string
  const seq = raw.seq !== undefined && raw.seq !== null ? String(raw.seq) : null;

  // History Redaction (API §15.1, History Redaction):
  // When contentStatus or moderation_status is REDACTED, body and payload MUST be null.
  const isRedacted =
    raw.contentStatus === 'REDACTED' ||
    raw.content_status === 'REDACTED' ||
    raw.moderation_status === 'REDACTED' ||
    raw.moderationStatus === 'REDACTED';

  const contentStatus = isRedacted ? 'REDACTED' : (raw.contentStatus || raw.content_status || 'AVAILABLE');
  const body = isRedacted ? null : (raw.body !== undefined ? raw.body : null);
  const rawPayload = isRedacted ? null : (raw.payload !== undefined ? raw.payload : null);
  let payload = rawPayload;
  if (!isRedacted && isAssistant && rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)) {
    if (rawPayload.cards !== undefined) {
      payload = {
        ...rawPayload,
        cards: validateCards(rawPayload.cards),
      };
    }
  }

  const aiTurn = raw.aiTurn ?? raw.ai_turn ?? null;

  return {
    id: raw.id ?? null,
    conversationId: raw.conversation_id ?? raw.conversationId ?? null,
    seq,
    clientMessageId: raw.client_message_id ?? raw.clientMessageId ?? null,
    senderId,
    senderRole,
    sender,
    isAssistant,
    kind: raw.kind || 'TEXT',
    body,
    text: body,
    payload,
    contentStatus,
    aiTurn,
    moderationStatus: raw.moderation_status ?? raw.moderationStatus ?? 'CLEAN',
    createdAt: raw.created_at ?? raw.createdAt ?? null,
  };
}

export function createAiChatApi(httpClient, { aiEnabled = true } = {}) {
  if (!httpClient || typeof httpClient.get !== 'function' || typeof httpClient.post !== 'function') {
    throw new Error('httpClient with get() and post() methods is required to createAiChatApi');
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

  function buildKeyConfig(key) {
    return key ? { headers: { 'Idempotency-Key': key } } : undefined;
  }

  return {
    mapAiMessage,

    async createConversation({ context, locale } = {}, idempotencyKey) {
      assertAiEnabled();
      try {
        const body = {};
        if (context !== undefined && context !== null) {
          body.context = context;
        }
        if (locale !== undefined && locale !== null) {
          body.locale = locale;
        }

        const config = buildKeyConfig(idempotencyKey);
        const response = await (config
          ? httpClient.post('/chat/ai/conversations', body, config)
          : httpClient.post('/chat/ai/conversations', body));

        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async listAiConversations({ limit, cursor } = {}) {
      try {
        const params = { type: 'AI_CHAT' };
        if (limit !== undefined && limit !== null) {
          params.limit = limit;
        }
        if (cursor !== undefined && cursor !== null) {
          params.cursor = cursor;
        }

        const response = await httpClient.get('/chat/conversations', { params });
        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async getConversation(id) {
      try {
        if (!id) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: 'id', reason: 'Conversation ID is required' }],
          });
        }

        const response = await httpClient.get(`/chat/conversations/${encodeURIComponent(id)}`);
        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async listMessages(id, { beforeSeq, sinceSeq, limit } = {}) {
      try {
        if (!id) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: 'id', reason: 'Conversation ID is required' }],
          });
        }

        const params = {};
        if (beforeSeq !== undefined && beforeSeq !== null) {
          params.beforeSeq = String(beforeSeq);
        }
        if (sinceSeq !== undefined && sinceSeq !== null) {
          params.sinceSeq = String(sinceSeq);
        }
        if (limit !== undefined && limit !== null) {
          params.limit = limit;
        }

        const response = await httpClient.get(
          `/chat/conversations/${encodeURIComponent(id)}/messages`,
          { params }
        );
        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async sendMessage(id, { clientMessageId, body }) {
      assertAiEnabled();
      try {
        if (!id) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: 'id', reason: 'Conversation ID is required' }],
          });
        }

        const payload = {
          clientMessageId,
          kind: 'TEXT',
          body,
        };

        const response = await httpClient.post(
          `/chat/conversations/${encodeURIComponent(id)}/messages`,
          payload
        );

        const data = response?.data || {};
        return {
          ...data,
          message: data.message,
          aiRun: data.aiRun,
          correlationId: data.correlationId,
          replayed: response?.status === 200,
        };
      } catch (error) {
        throw createAiError(error);
      }
    },

    async getRun(id, runId) {
      try {
        if (!id || !runId) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: !id ? 'id' : 'runId', reason: 'id and runId are required' }],
          });
        }

        const response = await httpClient.get(
          `/chat/conversations/${encodeURIComponent(id)}/ai-runs/${encodeURIComponent(runId)}`
        );
        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async retryRun(id, runId, expectedVersion, key) {
      assertAiEnabled();
      try {
        if (!id || !runId) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: !id ? 'id' : 'runId', reason: 'id and runId are required' }],
          });
        }

        const body = { expectedVersion };
        const config = buildKeyConfig(key);
        const response = await (config
          ? httpClient.post(
              `/chat/conversations/${encodeURIComponent(id)}/ai-runs/${encodeURIComponent(runId)}/retry`,
              body,
              config
            )
          : httpClient.post(
              `/chat/conversations/${encodeURIComponent(id)}/ai-runs/${encodeURIComponent(runId)}/retry`,
              body
            ));

        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async cancelRun(id, runId, expectedVersion, key) {
      assertAiEnabled();
      try {
        if (!id || !runId) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: !id ? 'id' : 'runId', reason: 'id and runId are required' }],
          });
        }

        const body = { expectedVersion };
        const config = buildKeyConfig(key);
        const response = await (config
          ? httpClient.post(
              `/chat/conversations/${encodeURIComponent(id)}/ai-runs/${encodeURIComponent(runId)}/cancel`,
              body,
              config
            )
          : httpClient.post(
              `/chat/conversations/${encodeURIComponent(id)}/ai-runs/${encodeURIComponent(runId)}/cancel`,
              body
            ));

        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async archiveConversation(id, expectedVersion, key) {
      assertAiEnabled();
      try {
        if (!id) {
          throw createAiError({
            code: 'AI_INPUT_INVALID',
            status: 422,
            details: [{ field: 'id', reason: 'Conversation ID is required' }],
          });
        }

        const body = { expectedVersion };
        const config = buildKeyConfig(key);
        const response = await (config
          ? httpClient.post(
              `/chat/ai/conversations/${encodeURIComponent(id)}/archive`,
              body,
              config
            )
          : httpClient.post(
              `/chat/ai/conversations/${encodeURIComponent(id)}/archive`,
              body
            ));

        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },
  };
}

export default createAiChatApi;
