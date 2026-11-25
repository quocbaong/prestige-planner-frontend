import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/axios';
import { Sparkles, MessageSquarePlus, Archive, X } from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { useAiConversation } from '@/hooks/useAiConversation.js';
import { TURN_UI_STATES, deriveTurnUiState } from '@/services/ai/aiRunState.js';
import { eventService } from '@/services/events/eventService';
import { AiMessageList } from './AiMessageList.jsx';
import { AiComposer } from './AiComposer.jsx';
import { createAiHandoverApi } from '@/services/ai/aiHandoverApi.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { HANDOVER_MAX_SUMMARY_LENGTH, handoverKeyFor } from './aiHandoverState.js';

export function AiConversationPanel({
  eventId = null,
  variant = 'tab', // 'tab' | 'popup'
  onClose = null,
  className = '',
}) {
  // Built only on useAiConversation - no data-fetching logic of its own
  const {
    status,
    conversation,
    messages,
    turns,
    draft,
    setDraft,
    send,
    retry,
    cancel,
    archive,
    newConversation,
    loadMoreHistory,
    error,
    isSendDisabled,
    quotaResetAt,
    hasMoreHistory,
  } = useAiConversation({ eventId });

  const { user } = useAuth() || {};
  const capabilities = useAiCapabilities();
  const isAttendee = String(user?.role || '').toUpperCase() === 'ATTENDEE';
  const canHandover =
    isAttendee &&
    capabilities?.states?.handover?.enabled === true &&
    Boolean(conversation?.id);

  const navigate = useNavigate();
  const handoverApi = useMemo(
    () => createAiHandoverApi(api, { aiEnabled: isAiBuildEnabled(import.meta.env) }),
    []
  );
  const [forwarding, setForwarding] = useState(false);
  const [forwardError, setForwardError] = useState(null);

  const isArchived = conversation?.aiLifecycle === 'ARCHIVED' || status === 'archived';

  const contextEventId =
    eventId ||
    (conversation?.context?.type === 'EVENT' && conversation?.context?.eventId
      ? String(conversation.context.eventId)
      : null);
  const isEventContext = Boolean(contextEventId);

  const [eventTitleState, setEventTitleState] = useState({ eventId: null, title: null });

  useEffect(() => {
    if (!contextEventId) return undefined;
    let cancelled = false;
    eventService
      .getPublicEventDetail(contextEventId)
      .then((res) => {
        if (cancelled) return;
        const rawTitle = res?.data?.title ?? res?.title ?? null;
        const title = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : null;
        setEventTitleState({ eventId: contextEventId, title });
      })
      .catch(() => {
        if (cancelled) return;
        setEventTitleState({ eventId: contextEventId, title: null });
      });
    return () => {
      cancelled = true;
    };
  }, [contextEventId]);

  const eventTitle = eventTitleState.eventId === contextEventId ? eventTitleState.title : null;

  // Decision 2026-11-26: no dialog. Tapping "forward this question" under an answer the AI could
  // not give sends that question to the Event's organizer at once (the tap is the consent) and
  // opens the organizer conversation.
  const forwardToOrganizer = async (question, answerId) => {
    if (!conversation?.id || !contextEventId || !answerId || forwarding) return;
    setForwarding(true);
    setForwardError(null);
    try {
      const result = await handoverApi.createHandover(
        conversation.id,
        {
          eventId: contextEventId,
          topic: 'OTHER',
          summary: String(question || '').trim().slice(0, HANDOVER_MAX_SUMMARY_LENGTH),
          shareSummary: true,
        },
        handoverKeyFor(answerId)
      );
      if (result?.messageSent === true && result?.status === 'DELIVERED' && result?.targetConversationId) {
        if (isPopup && onClose) onClose();
        navigate('/attendee/chat', { state: { conversationId: result.targetConversationId } });
      } else {
        setForwardError('Chưa gửi được câu hỏi cho Ban Tổ Chức. Vui lòng thử lại.');
      }
    } catch (err) {
      setForwardError(err?.message || 'Chưa gửi được câu hỏi cho Ban Tổ Chức. Vui lòng thử lại.');
    } finally {
      setForwarding(false);
    }
  };

  const hasActiveTurn = Boolean(
    turns?.some((turn) => {
      const ui = turn.uiState || deriveTurnUiState(turn);
      return (
        ui === TURN_UI_STATES.SENDING ||
        ui === TURN_UI_STATES.QUEUED ||
        ui === TURN_UI_STATES.RUNNING
      );
    })
  );

  // Announce the newest event only: a request error, otherwise the latest turn (older failed turns stay silent).
  const latestTurn = turns?.length ? turns[turns.length - 1] : null;
  const activeUiState = latestTurn ? (latestTurn.uiState || deriveTurnUiState(latestTurn)) : null;

  let statusAnnouncement = '';
  if (error?.status === 429 || error?.httpStatus === 429 || error?.code === 'AI_QUOTA_EXCEEDED') {
    statusAnnouncement = 'Đã đạt hạn mức sử dụng AI';
  } else if (error) {
    statusAnnouncement = error.userMessage || error.message || 'Đã xảy ra lỗi';
  } else if (
    activeUiState === TURN_UI_STATES.SENDING ||
    activeUiState === TURN_UI_STATES.QUEUED ||
    activeUiState === TURN_UI_STATES.RUNNING
  ) {
    statusAnnouncement = 'Đang soạn câu trả lời';
  } else if (activeUiState === TURN_UI_STATES.CANCELLED) {
    statusAnnouncement = 'Lượt hỏi đã bị hủy';
  } else if (activeUiState === TURN_UI_STATES.INSUFFICIENT_EVIDENCE) {
    statusAnnouncement = 'Không đủ dữ liệu để trả lời';
  } else if (activeUiState === TURN_UI_STATES.CONTEXT_REVOKED) {
    statusAnnouncement = 'Ngữ cảnh hoặc phiên làm việc đã bị thu hồi quyền';
  } else if (activeUiState === TURN_UI_STATES.QUOTA) {
    statusAnnouncement = 'Đã đạt hạn mức sử dụng AI';
  } else if (activeUiState === TURN_UI_STATES.ERROR_RETRYABLE) {
    statusAnnouncement = 'Không tạo được câu trả lời';
  }

  const handleNewConversation = () => {
    newConversation({ eventId }).catch((err) => {
      console.warn('Failed to start new conversation:', err);
    });
  };

  const handleArchive = () => {
    if (isArchived || hasActiveTurn) return;
    archive().catch((err) => {
      console.warn('Failed to archive conversation:', err);
    });
  };

  const isPopup = variant === 'popup';

  return (
    <div
      className={`flex flex-col h-full bg-white dark:bg-slate-900 ${
        isPopup
          ? 'w-[380px] sm:w-[420px] h-[540px] max-h-[85vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden'
          : 'w-full'
      } ${className}`}
    >
      {/* Persistent live region for status announcements (no focus steal on each update) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      {/* Header */}
      <header className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm"
              aria-hidden="true"
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Prestige Planner AI
              </h2>
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800 uppercase tracking-wide"
                aria-label="Trợ lý trí tuệ nhân tạo (BR-07)"
              >
                AI
              </span>
            </div>
          </div>

          {/* Header Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewConversation}
              className="p-1.5 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer flex items-center gap-1 text-xs font-medium"
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
            >
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Mới</span>
            </button>

            {!isArchived && (
              <button
                type="button"
                onClick={handleArchive}
                disabled={hasActiveTurn}
                className={`p-1.5 rounded-lg transition text-xs font-medium flex items-center gap-1 ${
                  hasActiveTurn
                    ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                    : 'text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                }`}
                aria-label="Lưu trữ cuộc trò chuyện"
                title="Lưu trữ cuộc trò chuyện"
              >
                <Archive className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Lưu trữ</span>
              </button>
            )}

            {isPopup && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer ml-1"
                aria-label="Đóng"
                title="Đóng"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {isEventContext && (
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 truncate">
            Đang hỏi về sự kiện:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {eventTitle || 'sự kiện này'}
            </span>
          </p>
        )}
      </header>

      {/* Message List */}
      <AiMessageList
        messages={messages}
        turns={turns}
        onRetry={retry}
        onCancel={cancel}
        onLoadMore={hasMoreHistory ? loadMoreHistory : null}
        quotaResetAt={quotaResetAt}
        error={error}
        isEventContext={isEventContext}
        onHandover={canHandover && !forwarding ? (question, answerId) => forwardToOrganizer(question, answerId) : null}
      />

      {forwardError && (
        <p role="alert" className="px-4 pb-2 text-xs text-red-600 dark:text-red-400">
          {forwardError}
        </p>
      )}

      {/* Composer */}
      <AiComposer
        draft={draft}
        onChangeDraft={setDraft}
        onSend={() => send()}
        disabled={isSendDisabled || !conversation?.id}
        isTurnActive={hasActiveTurn}
        isArchived={isArchived}
        onNewConversation={handleNewConversation}
      />

    </div>
  );
}

export default AiConversationPanel;
