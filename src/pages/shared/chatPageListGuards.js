/**
 * Pure list-guard and merge helpers for ChatPage human conversation list.
 *
 * Ensures AI_CHAT conversations never enter or pollute the human conversation list
 * (from message:new, conversation:updated, initial load, pagination, or state upserts).
 *
 * No browser/React/DOM dependencies so this module works under both Vite and node --test.
 */

/**
 * Returns true if the conversation object is an AI chat.
 * @param {Object|null|undefined} conv
 * @returns {boolean}
 */
export function isAiConversation(conv) {
  if (!conv || typeof conv !== 'object') return false;
  return conv.type === 'AI_CHAT';
}

/**
 * Filters out all AI_CHAT conversations from an array of conversations.
 * @param {Array} conversations
 * @returns {Array}
 */
export function filterHumanConversations(conversations) {
  if (!Array.isArray(conversations)) return [];
  return conversations.filter((c) => !isAiConversation(c));
}

/**
 * Handles incoming `conversation:updated` socket events for the human conversation list.
 * Returns `prevList` unchanged when the raw conversation is of type 'AI_CHAT'.
 *
 * @param {Array} prevList - Current state array of human conversations
 * @param {Object} raw - Incoming raw conversation from conversation:updated
 * @param {Function} [mapFn] - Mapper function (e.g. mapConversationWithPresence)
 * @param {Object} [options]
 * @param {string} [options.recentFilter='all']
 * @param {boolean} [options.isCurrentlyActive=false]
 * @returns {Array} Next conversation list
 */
export function applyConversationUpdatedToList(prevList, raw, mapFn, options = {}) {
  if (!Array.isArray(prevList)) return [];
  if (!raw?.id || isAiConversation(raw)) {
    return prevList;
  }

  const existing = prevList.find((c) => c.id === raw.id) || null;
  const mapped = mapFn ? mapFn(raw, existing) : raw;
  if (!mapped || isAiConversation(mapped)) {
    return prevList;
  }

  const { recentFilter = 'all', isCurrentlyActive = false } = options;

  if (recentFilter === 'pinned' && !mapped.isPinned) {
    return prevList.filter((c) => c.id !== raw.id);
  }
  if (recentFilter === 'unread' && mapped.unreadCount <= 0 && !isCurrentlyActive) {
    return prevList.filter((c) => c.id !== raw.id);
  }
  if (
    recentFilter === 'open' &&
    (mapped.contextType !== 'EVENT' || mapped.handlingStatus !== 'OPEN') &&
    !isCurrentlyActive
  ) {
    return prevList.filter((c) => c.id !== raw.id);
  }
  if (
    recentFilter === 'pre_sale' &&
    (mapped.contextType !== 'EVENT' || mapped.partnerBadge !== 'PRE_SALE') &&
    !isCurrentlyActive
  ) {
    return prevList.filter((c) => c.id !== raw.id);
  }
  if (
    recentFilter === 'ticket_holder' &&
    (mapped.contextType !== 'EVENT' || mapped.partnerBadge !== 'TICKET_HOLDER') &&
    !isCurrentlyActive
  ) {
    return prevList.filter((c) => c.id !== raw.id);
  }

  if (!existing) return [mapped, ...prevList];
  return prevList.map((c) => (c.id === raw.id ? mapped : c));
}

/**
 * Handles incoming `message:new` for an unknown conversation in the human conversation list.
 * Returns `prevList` unchanged when detailConversation or mappedConvWithMsg is of type 'AI_CHAT'.
 *
 * @param {Array} prevList - Current state array of human conversations
 * @param {Object} detailConversation - Fetched conversation detail object
 * @param {Object} mappedConvWithMsg - Mapped conversation containing the new message
 * @param {string} [recentFilter='all']
 * @param {Function} [mergeFn] - mergeMessagesBySeq(existing, incoming); used when the conversation
 *   entered the list while its detail was loading, so already-loaded messages are merged, never replaced
 * @returns {Array} Next conversation list
 */
export function applyMessageNewUnknownConversation(
  prevList,
  detailConversation,
  mappedConvWithMsg,
  recentFilter = 'all',
  mergeFn = null
) {
  if (!Array.isArray(prevList)) return [];
  if (!detailConversation || isAiConversation(detailConversation)) {
    return prevList;
  }
  if (!mappedConvWithMsg || isAiConversation(mappedConvWithMsg)) {
    return prevList;
  }
  if (recentFilter === 'pinned' && !mappedConvWithMsg.isPinned) {
    return prevList;
  }
  const convId = mappedConvWithMsg.id;
  if (prevList.some((c) => c.id === convId)) {
    return prevList.map((c) =>
      c.id === convId
        ? {
            ...c,
            messages: mergeFn
              ? mergeFn(c.messages || [], mappedConvWithMsg.messages || [])
              : c.messages || mappedConvWithMsg.messages || [],
          }
        : c
    );
  }
  return [mappedConvWithMsg, ...prevList];
}

/**
 * True when a `message:new` belongs to a conversation already known to be AI_CHAT, so the human list
 * must not fetch its detail. An AI_ASSISTANT sender only ever exists in AI_CHAT, so its conversation is
 * remembered on sight; ChatPage also adds ids whose fetched detail turned out to be AI_CHAT.
 *
 * @param {Set<string>} knownAiIds - Mutable set of AI_CHAT conversation ids (kept in a ref)
 * @param {Object} rawMsg - Raw socket message
 * @returns {boolean}
 */
export function skipFetchForAiConversation(knownAiIds, rawMsg) {
  const id = rawMsg?.conversation_id ?? rawMsg?.conversationId;
  if (!id || !(knownAiIds instanceof Set)) return false;
  if ((rawMsg.sender_role ?? rawMsg.senderRole) === 'AI_ASSISTANT') knownAiIds.add(id);
  return knownAiIds.has(id);
}

/**
 * Merges a single raw conversation into the human conversation list.
 * Returns `prevList` unchanged if the conversation is of type 'AI_CHAT'.
 *
 * @param {Array} prevList - Current state array of human conversations
 * @param {Object} rawConv - Raw backend conversation object
 * @param {Function} [mapFn] - Mapper function
 * @returns {Array} Next conversation list
 */
export function mergeHumanConversationState(prevList, rawConv, mapFn) {
  if (!Array.isArray(prevList)) return [];
  if (!rawConv?.id || isAiConversation(rawConv)) {
    return prevList;
  }
  const existing = prevList.find((c) => c.id === rawConv.id) || null;
  const mapped = mapFn ? mapFn(rawConv, existing) : rawConv;
  if (!mapped || isAiConversation(mapped)) {
    return prevList;
  }
  if (!existing) return [mapped, ...prevList];
  return prevList.map((c) => (c.id === rawConv.id ? mapped : c));
}
