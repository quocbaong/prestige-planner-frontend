import api from '@/lib/axios';
import {
  formatVendorSlaBadge,
  mapSlaTracker,
  computeEffectiveConversationSla,
} from './chatSla';

export { formatVendorSlaBadge, mapSlaTracker, computeEffectiveConversationSla };

const OBSOLETE_STORAGE_KEYS = [
  'prestige_chat_real_v2_ORGANIZER',
  'prestige_chat_real_v2_VENDOR',
  'prestige_chat_real_v2_ATTENDEE',
  'prestige_chat_whelp_v4_ORGANIZER',
  'prestige_chat_whelp_v4_VENDOR',
  'prestige_chat_whelp_v3_ORGANIZER',
  'prestige_chat_whelp_v3_VENDOR',
  'prestige_chat_conversations',
  'prestige_chat_mock_v1',
];

export const purgeObsoleteChatMocks = () => {
  if (typeof window === 'undefined') return;
  try {
    OBSOLETE_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage errors in restricted browser environments
  }
};

purgeObsoleteChatMocks();

export const STAGE_LABELS = {
  INQUIRY: 'ĐANG HỎI THÔNG TIN',
  NEGOTIATION: 'ĐANG ĐÀM PHÁN',
  BOOKED: 'ĐÃ ĐẶT CỌC (MỞ LIÊN HỆ)',
  DISPUTED: 'ĐANG KHIẾU NẠI',
  COMPLETED: 'ĐÃ HOÀN THÀNH',
  CLOSED: 'ĐÃ ĐÓNG TẠM THỜI',
  ARCHIVED: 'ĐÃ LƯU TRỮ (CHỈ ĐỌC)',
};

export const HANDLING_STATUS_LABELS = {
  OPEN: 'Chưa trả lời',
  ANSWERED: 'Đã phản hồi',
  RESOLVED: 'Đã giải quyết',
};

export const TOPIC_LABELS = {
  TICKET_INFO: 'Thông tin vé',
  EVENT_PROGRAM: 'Chương trình & Địa điểm',
  REFUND_SUPPORT: 'Đổi / Hoàn vé',
  OTHER: 'Hỗ trợ khác',
};

export const ROLE_LABELS = {
  VENDOR: 'Nhà cung cấp Dịch vụ',
  ORGANIZER: 'Ban Tổ Chức Sự Kiện',
  ATTENDEE: 'Khách tham gia Sự kiện',
  ADMIN: 'Quản trị viên Sàn',
};

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf,.doc,.docx,.xls,.xlsx,.txt';

export const formatFileSize = (bytes) => {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

export const createClientMessageId = () => (
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
);

export const getInitials = (name = '') => {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'PP';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const buildInitialsAvatar = (name = '', role = 'VENDOR') => {
  const initials = getInitials(name);
  const bg = role === 'VENDOR' ? '#0066ff' : role === 'ATTENDEE' ? '#059669' : '#4f46e5';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Inter, system-ui, sans-serif" font-size="34" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const formatChatTime = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return 'Hôm qua';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  if (date.getFullYear() === now.getFullYear()) {
    return `${day}/${month}`;
  }
  return `${day}/${month}/${date.getFullYear()}`;
};

export const formatMessageTime = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const timeStr = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) return timeStr;
  const dateStr = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  return `${timeStr} • ${dateStr}`;
};

export const formatLastSeen = (isoString) => {
  if (!isoString) return 'Ngoại tuyến';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Ngoại tuyến';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Vừa mới hoạt động';
  if (diffMin < 60) return `Hoạt động ${diffMin} phút trước`;
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return `Hoạt động lúc ${date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return `Hoạt động ngày ${date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
};

export const mapMessage = (rawMsg, currentUserId) => {
  if (!rawMsg) return null;
  const isSystem = rawMsg.kind === 'SYSTEM' || rawMsg.sender_role === 'SYSTEM';
  const isAutoAway = rawMsg.kind === 'AUTO_AWAY' || Boolean(rawMsg.payload?.autoAway);
  const isMe = !isSystem && String(rawMsg.sender_id) === String(currentUserId);
  const seq = rawMsg.seq !== undefined && rawMsg.seq !== null ? Number(rawMsg.seq) : null;
  const payload = rawMsg.payload && typeof rawMsg.payload === 'object' ? rawMsg.payload : null;
  const attachment =
    rawMsg.kind === 'ATTACHMENT' && payload
      ? {
          attachmentId: payload.attachmentId || null,
          objectKey: payload.objectKey || null,
          fileName: payload.fileName || 'Tệp đính kèm',
          mimeType: payload.mimeType || 'application/octet-stream',
          sizeBytes: Number(payload.sizeBytes || 0),
          downloadUrl: payload.downloadUrl || null,
          redacted: Boolean(payload.redacted || rawMsg.moderation_status === 'REDACTED'),
          isImage: String(payload.mimeType || '').startsWith('image/'),
        }
      : null;

  return {
    id: rawMsg.id,
    conversationId: rawMsg.conversation_id,
    seq,
    clientMessageId: rawMsg.client_message_id || null,
    senderId: rawMsg.sender_id,
    senderRole: rawMsg.sender_role,
    sender: isSystem ? 'system' : isMe ? 'me' : 'partner',
    kind: rawMsg.kind || 'TEXT',
    isAutoAway,
    text: rawMsg.body ?? '',
    payload,
    attachment,
    moderationStatus: rawMsg.moderation_status || 'CLEAN',
    moderationReason: rawMsg.moderation_reason || null,
    redactedAt: rawMsg.redacted_at || null,
    createdAt: rawMsg.created_at || null,
    time: formatMessageTime(rawMsg.created_at),
    deliveryStatus: 'sent',
  };
};

export const mergeMessagesBySeq = (existingMessages = [], incomingMessages = []) => {
  const byKey = new Map();
  const clientKeyFor = (msg) =>
    msg?.clientMessageId ? `client:${msg.senderId || ''}:${msg.clientMessageId}` : null;

  for (const msg of existingMessages) {
    if (!msg) continue;
    const key = clientKeyFor(msg) || `id:${msg.id}`;
    byKey.set(key, msg);
  }
  for (const msg of incomingMessages) {
    if (!msg) continue;
    const clientKey = clientKeyFor(msg);
    const idKey = `id:${msg.id}`;
    if (clientKey && byKey.has(clientKey)) {
      byKey.set(clientKey, { ...byKey.get(clientKey), ...msg });
    } else if (byKey.has(idKey)) {
      byKey.set(idKey, { ...byKey.get(idKey), ...msg });
    } else {
      byKey.set(clientKey || idKey, msg);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const seqA = Number.isFinite(a.seq) ? a.seq : Number.MAX_SAFE_INTEGER;
    const seqB = Number.isFinite(b.seq) ? b.seq : Number.MAX_SAFE_INTEGER;
    if (seqA !== seqB) return seqA - seqB;
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeA - timeB;
  });
};

export const mapConversation = (rawConv, currentUserId, currentRole = 'ORGANIZER', previousConv = null) => {
  if (!rawConv) return null;
  const participants = Array.isArray(rawConv.participants)
    ? rawConv.participants
    : (previousConv?.participants || []);

  const counterpart =
    participants.find((p) => String(p.user_id) !== String(currentUserId)) ||
    participants[0] ||
    null;
  const meParticipant =
    participants.find((p) => String(p.user_id) === String(currentUserId)) ||
    null;

  const fallbackPartnerRole =
    rawConv.context_type === 'EVENT'
      ? (currentRole === 'ORGANIZER' ? 'ATTENDEE' : 'ORGANIZER')
      : (currentRole === 'VENDOR' ? 'ORGANIZER' : 'VENDOR');

  const partnerRoleCode = counterpart?.role || fallbackPartnerRole;
  const partnerId =
    counterpart?.user_id ||
    (partnerRoleCode === 'VENDOR' ? rawConv.vendor_id : rawConv.organizer_id) ||
    previousConv?.partnerId ||
    '';

  const rawPartnerName = counterpart?.display_name || previousConv?.partnerName || '';
  const isGenericOrganizerName = rawPartnerName === 'Organizer' && rawConv.context_type === 'EVENT' && rawConv.title;
  const partnerName = isGenericOrganizerName
    ? `BTC • ${rawConv.title}`
    : (rawPartnerName || rawConv.title || ROLE_LABELS[partnerRoleCode] || 'Đối tác');

  const partnerAvatar =
    counterpart?.avatar_url ||
    previousConv?.partnerAvatar ||
    buildInitialsAvatar(partnerName, partnerRoleCode);

  const contextType = rawConv.context_type || previousConv?.contextType || 'SERVICE';
  const contextId = rawConv.context_id || previousConv?.contextId || '';
  const stage = rawConv.stage || previousConv?.stage || 'INQUIRY';
  const handlingStatus = rawConv.handling_status || previousConv?.handlingStatus || 'OPEN';
  const topic = rawConv.topic ?? previousConv?.topic ?? null;
  const title = rawConv.title ?? previousConv?.title ?? '';

  let eventName = title || 'Trao đổi trực tuyến';
  let servicePackage = '';
  if (contextType === 'SERVICE') {
    servicePackage = title || 'Gói dịch vụ sự kiện';
    eventName = 'Tư vấn gói dịch vụ trên Chợ';
  } else if (contextType === 'BOOKING') {
    servicePackage = title || 'Hợp đồng dịch vụ sự kiện';
    eventName = `Đơn đặt dịch vụ #${String(contextId).slice(0, 8).toUpperCase()}`;
  } else if (contextType === 'EVENT') {
    eventName = title || 'Sự kiện';
    servicePackage = topic ? `Chủ đề: ${TOPIC_LABELS[topic] || topic}` : 'Hỗ trợ người tham gia sự kiện';
  }

  const lastMessageAt = rawConv.last_message_at || rawConv.created_at || previousConv?.lastMessageAt || null;
  const lastMessageSeq = Number(rawConv.last_message_seq ?? previousConv?.lastMessageSeq ?? 0);
  const lastReadSeq = Number(rawConv.last_read_seq ?? previousConv?.lastReadSeq ?? 0);
  const partnerReadSeq =
    counterpart?.last_read_seq !== undefined && counterpart?.last_read_seq !== null
      ? Math.max(Number(counterpart.last_read_seq || 0), Number(previousConv?.partnerReadSeq || 0))
      : Number(previousConv?.partnerReadSeq || 0);
  const unreadCount =
    rawConv.unread_count !== undefined && rawConv.unread_count !== null
      ? Number(rawConv.unread_count)
      : previousConv?.unreadCount !== undefined
      ? Number(previousConv.unreadCount)
      : 0;

  const pinnedAt = rawConv.pinned_at !== undefined ? rawConv.pinned_at : (previousConv?.pinnedAt || null);
  const muted = rawConv.muted !== undefined ? Boolean(rawConv.muted) : Boolean(previousConv?.muted);
  const contactUnlocked = contextType === 'BOOKING' && (stage === 'BOOKED' || stage === 'COMPLETED');

  const slaTracker = mapSlaTracker(rawConv, previousConv);

  return {
    id: rawConv.id,
    type: rawConv.type || 'HUMAN_CHAT',
    kind: rawConv.kind || 'DIRECT',
    contextType,
    contextId,
    bookingId: contextType === 'BOOKING' ? contextId : null,
    serviceId: contextType === 'SERVICE' ? contextId : null,
    eventId: rawConv.event_id || (contextType === 'EVENT' ? contextId : null),
    stage,
    handlingStatus,
    topic,
    title,
    vendorId: rawConv.vendor_id ?? previousConv?.vendorId ?? null,
    organizerId: rawConv.organizer_id ?? previousConv?.organizerId ?? null,
    participants,
    partnerId,
    partnerName,
    partnerInitials: getInitials(partnerName),
    partnerRoleCode,
    partnerRole: ROLE_LABELS[partnerRoleCode] || 'Đối tác',
    partnerBadge: counterpart?.participant_badge || meParticipant?.participant_badge || previousConv?.partnerBadge || null,
    registrationCode: counterpart?.registration_code || meParticipant?.registration_code || previousConv?.registrationCode || null,
    partnerAvatar,
    partnerOnline: Boolean(previousConv?.partnerOnline),
    partnerLastSeenAt: previousConv?.partnerLastSeenAt || null,
    eventName,
    servicePackage,
    contractStatus: STAGE_LABELS[stage] || stage,
    contactUnlocked,
    slaTracker,
    isArchived: stage === 'ARCHIVED',
    isClosed: stage === 'CLOSED',
    unreadCount,
    isPinned: Boolean(pinnedAt),
    pinnedAt,
    muted,
    lastReadSeq,
    partnerReadSeq,
    lastMessageSeq,
    lastMessageAt,
    lastMessageSnippet: rawConv.last_message_preview || previousConv?.lastMessageSnippet || 'Chưa có tin nhắn',
    lastMessageTime: formatChatTime(lastMessageAt),
    messages: previousConv?.messages || [],
    messagesLoaded: Boolean(previousConv?.messagesLoaded),
    hasMoreOlder: Boolean(previousConv?.hasMoreOlder),
    nextBeforeSeq: previousConv?.nextBeforeSeq ?? null,
  };
};

export const notifyChatUnreadChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('chat:unread-updated'));
  }
};

export const chatService = {
  /**
   * POST /api/v1/chat/conversations
   * Open or retrieve an existing conversation by context (SERVICE | BOOKING | EVENT)
   */
  createOrOpenConversation: async ({ contextType, contextId, topic, initialMessage, counterpartId }) => {
    const payload = {
      contextType,
      contextId: String(contextId).trim(),
    };
    if (topic) payload.topic = topic;
    // RFP chats opened by the organizer name the vendor whose proposal they are answering.
    if (counterpartId) payload.counterpartId = String(counterpartId);
    if (initialMessage) payload.initialMessage = initialMessage;

    const response = await api.post('/chat/conversations', payload);
    return response.data;
  },

  /**
   * GET /api/v1/chat/conversations
   * List conversations for the authenticated participant
   */
  listConversations: async ({ filter = 'all', limit = 50, cursor } = {}) => {
    const params = { filter, limit };
    if (cursor) params.cursor = cursor;
    const response = await api.get('/chat/conversations', { params });
    return response.data;
  },

  /**
   * GET /api/v1/chat/conversations/{id}
   * Retrieve conversation details and active participants
   */
  getConversation: async (conversationId) => {
    const response = await api.get(`/chat/conversations/${conversationId}`);
    return response.data;
  },

  /**
   * GET /api/v1/chat/conversations/{id}/messages
   * Load message history (newest-first when using beforeSeq; oldest-first when using sinceSeq)
   */
  listMessages: async (conversationId, { limit = 50, beforeSeq, sinceSeq } = {}) => {
    const params = { limit };
    if (beforeSeq !== undefined && beforeSeq !== null) params.beforeSeq = String(beforeSeq);
    if (sinceSeq !== undefined && sinceSeq !== null) params.sinceSeq = String(sinceSeq);
    const response = await api.get(`/chat/conversations/${conversationId}/messages`, { params });
    return response.data;
  },

  /**
   * POST /api/v1/chat/conversations/{id}/messages
   * Send a new TEXT message with idempotency key clientMessageId
   */
  sendMessage: async (conversationId, { clientMessageId, kind = 'TEXT', body }) => {
    const payload = {
      clientMessageId: clientMessageId || createClientMessageId(),
      kind,
      body,
    };
    const response = await api.post(`/chat/conversations/${conversationId}/messages`, payload);
    return response.data;
  },

  /**
   * POST /api/v1/chat/conversations/{id}/read
   * Mark messages up to `seq` as read
   */
  markRead: async (conversationId, seq) => {
    const response = await api.post(`/chat/conversations/${conversationId}/read`, {
      seq: Number(seq),
    });
    notifyChatUnreadChanged();
    return response.data;
  },

  /**
   * PATCH /api/v1/chat/conversations/{id}/participants/me
   * Update caller's pin or mute preference on a conversation
   */
  updateMyPreferences: async (conversationId, preferences) => {
    const response = await api.patch(
      `/chat/conversations/${conversationId}/participants/me`,
      preferences
    );
    return response.data;
  },

  /**
   * PATCH /api/v1/chat/conversations/{id}/handling-status
   * Event organizer updates handling status (OPEN | ANSWERED | RESOLVED)
   */
  updateHandlingStatus: async (conversationId, handlingStatus) => {
    const response = await api.patch(
      `/chat/conversations/${conversationId}/handling-status`,
      { handlingStatus }
    );
    return response.data;
  },

  /**
   * GET /api/v1/chat/unread-count
   * Total unread message count across active conversations
   */
  getUnreadCount: async () => {
    const response = await api.get('/chat/unread-count');
    return Number(response.data?.unreadCount || 0);
  },

  /**
   * GET /api/v1/chat/unread-count
   * Retrieve both total unread message count and unread conversation count
   */
  getUnreadSummary: async () => {
    const response = await api.get('/chat/unread-count');
    const unreadCount = Number(response.data?.unreadCount || 0);
    const unreadConversationCount =
      response.data?.unreadConversationCount !== undefined && response.data?.unreadConversationCount !== null
        ? Number(response.data.unreadConversationCount)
        : unreadCount;
    return { unreadCount, unreadConversationCount };
  },

  /**
   * GET /api/v1/chat/vendors/{vendorId}/sla-metrics
   * Retrieve 24h SLA response rate and average response minutes for a vendor
   */
  getVendorSlaMetrics: async (vendorId) => {
    const response = await api.get(`/chat/vendors/${encodeURIComponent(vendorId)}/sla-metrics`);
    return response.data;
  },

  /**
   * POST /api/v1/chat/admin/conversations/{id}/sla/cancel-spam
   * Admin marks an inquiry's SLA tracker as CANCELLED_SPAM
   */
  cancelSpamSla: async (conversationId) => {
    const response = await api.post(`/chat/admin/conversations/${conversationId}/sla/cancel-spam`);
    return response.data;
  },

  /**
   * POST /api/v1/chat/admin/messages/{id}/redact
   * Admin redacts a policy-violating message with an audit reason (>=10 chars)
   */
  redactMessage: async (messageId, reason) => {
    const response = await api.post(`/chat/admin/messages/${messageId}/redact`, { reason });
    return response.data;
  },

  /**
   * POST /api/v1/chat/conversations/{id}/attachments/presign
   * Request a short-lived S3/MinIO Presigned PUT URL for uploading a file
   */
  presignAttachment: async (conversationId, { fileName, mimeType, sizeBytes }) => {
    const response = await api.post(`/chat/conversations/${conversationId}/attachments/presign`, {
      fileName,
      mimeType,
      sizeBytes,
    });
    return response.data;
  },

  /**
   * Direct browser PUT upload to MinIO / S3 Presigned URL
   */
  uploadFileToPresignedUrl: (uploadUrl, file, mimeType, onProgress) => {
    const contentType = mimeType || file?.type || 'application/octet-stream';
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('PUT', uploadUrl);
      request.setRequestHeader('Content-Type', contentType);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      request.onload = () => {
        if (request.status >= 200 && request.status < 300) resolve(true);
        else reject(new Error(`Tải tệp lên kho lưu trữ thất bại (HTTP ${request.status})`));
      };
      request.onerror = () => reject(new Error('Không thể kết nối tới kho lưu trữ.'));
      request.onabort = () => reject(new Error('Đã hủy tải tệp lên.'));
      request.send(file);
    });
  },

  /**
   * POST /api/v1/chat/conversations/{id}/attachments/complete
   * Verify uploaded object via HEAD and create an ATTACHMENT message in the conversation
   */
  completeAttachment: async (conversationId, { attachmentId, clientMessageId, caption }) => {
    const response = await api.post(`/chat/conversations/${conversationId}/attachments/complete`, {
      attachmentId,
      clientMessageId: clientMessageId || createClientMessageId(),
      ...(caption ? { caption } : {}),
    });
    return response.data;
  },

  /**
   * GET /api/v1/chat/conversations/{id}/attachments/{attachmentId}/url
   * Refresh a short-lived Presigned GET download URL
   */
  getAttachmentDownloadUrl: async (conversationId, attachmentId) => {
    const response = await api.get(
      `/chat/conversations/${conversationId}/attachments/${attachmentId}/url`
    );
    return response.data;
  },

  /**
   * POST /api/v1/chat/conversations/{id}/messages/{messageId}/report
   * Report a policy-violating message from the conversation partner
   */
  reportMessage: async (conversationId, messageId, reason) => {
    const response = await api.post(
      `/chat/conversations/${conversationId}/messages/${messageId}/report`,
      { reason }
    );
    return response.data;
  },

  /**
   * GET /api/v1/chat/users/blocks
   * List users blocked by current user
   */
  getBlockedUsers: async () => {
    const response = await api.get('/chat/users/blocks');
    return response.data?.blocks || [];
  },

  /**
   * POST /api/v1/chat/users/block
   * Block a user from sending messages
   */
  blockUser: async (blockedUserId, reason) => {
    const response = await api.post('/chat/users/block', {
      blockedUserId,
      ...(reason ? { reason } : {}),
    });
    return response.data;
  },

  /**
   * DELETE /api/v1/chat/users/block/{blockedUserId}
   * Unblock a previously blocked user
   */
  unblockUser: async (blockedUserId) => {
    const response = await api.delete(`/chat/users/block/${encodeURIComponent(blockedUserId)}`);
    return response.data;
  },

  /**
   * GET /api/v1/chat/admin/reports
   * Admin moderation queue (USER_REPORT + AUTO_MODERATION)
   */
  getAdminReports: async ({ status = 'OPEN', limit = 50 } = {}) => {
    const response = await api.get('/chat/admin/reports', { params: { status, limit } });
    return response.data?.reports || [];
  },

  /**
   * PATCH /api/v1/chat/admin/reports/{reportId}
   * Admin resolves or dismisses a moderation report
   */
  resolveAdminReport: async (reportId, { status, note }) => {
    const response = await api.patch(`/chat/admin/reports/${reportId}`, {
      status,
      ...(note ? { note } : {}),
    });
    return response.data;
  },

  /**
   * POST /api/v1/chat/admin/reports/{reportId}/inspect
   * Admin explicitly inspects original message body and/or presigned file download link
   * Generates an audit record (ADMIN_READ_ORIGINAL_CONTENT) in chat_audit_logs
   */
  inspectAdminReport: async (reportId) => {
    const response = await api.post(`/chat/admin/reports/${reportId}/inspect`);
    return response.data;
  },

  /**
   * GET /api/v1/chat/quick-replies
   * List saved quick reply templates and suggested role defaults for VENDOR / ORGANIZER
   */
  getQuickReplies: async () => {
    const response = await api.get('/chat/quick-replies');
    return {
      quickReplies: Array.isArray(response.data?.quickReplies) ? response.data.quickReplies : [],
      suggestedDefaults: Array.isArray(response.data?.suggestedDefaults) ? response.data.suggestedDefaults : [],
    };
  },

  /**
   * POST /api/v1/chat/quick-replies/seed-defaults
   * Explicitly seed default quick reply templates for the current VENDOR / ORGANIZER account
   */
  seedDefaultQuickReplies: async () => {
    const response = await api.post('/chat/quick-replies/seed-defaults');
    return Array.isArray(response.data?.quickReplies) ? response.data.quickReplies : [];
  },

  /**
   * POST /api/v1/chat/quick-replies
   * Create a new quick reply template
   */
  createQuickReply: async ({ shortcut, title, body, sortOrder = 0 }) => {
    const response = await api.post('/chat/quick-replies', {
      shortcut,
      title,
      body,
      sortOrder,
    });
    return response.data?.quickReply;
  },

  /**
   * PUT /api/v1/chat/quick-replies/{replyId}
   * Update an existing quick reply template
   */
  updateQuickReply: async (replyId, { shortcut, title, body, sortOrder = 0 }) => {
    const response = await api.put(`/chat/quick-replies/${replyId}`, {
      shortcut,
      title,
      body,
      sortOrder,
    });
    return response.data?.quickReply;
  },

  /**
   * DELETE /api/v1/chat/quick-replies/{replyId}
   * Delete a quick reply template
   */
  deleteQuickReply: async (replyId) => {
    const response = await api.delete(`/chat/quick-replies/${replyId}`);
    return response.data;
  },

  /**
   * GET /api/v1/chat/auto-away
   * Retrieve Auto-away settings for the current VENDOR / ORGANIZER account
   */
  getAutoAwaySettings: async () => {
    const response = await api.get('/chat/auto-away');
    return response.data?.settings || null;
  },

  /**
   * PUT /api/v1/chat/auto-away
   * Save Auto-away settings (manual toggle, schedule window, timezone, and PII-checked messageBody)
   */
  updateAutoAwaySettings: async ({
    enabled,
    scheduleEnabled,
    startTime,
    endTime,
    timezone = 'Asia/Ho_Chi_Minh',
    messageBody,
  }) => {
    const response = await api.put('/chat/auto-away', {
      enabled: Boolean(enabled),
      scheduleEnabled: Boolean(scheduleEnabled),
      startTime,
      endTime,
      timezone,
      messageBody,
    });
    return response.data?.settings || null;
  },
};
