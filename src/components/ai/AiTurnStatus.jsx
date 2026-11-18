import React from 'react';
import {
  Loader2,
  Clock,
  Sparkles,
  AlertCircle,
  RotateCw,
  Ban,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import { TURN_UI_STATES, deriveTurnUiState } from '@/services/ai/aiRunState.js';

/**
 * Formats quota reset time for human-readable display.
 * Accepts an absolute epoch-ms timestamp (or ISO date string).
 * Never treats small numbers (seconds) as timestamps, avoiding 1970 clock times.
 * Pure function: formats only the given timestamp without calling Date.now().
 */
function formatResetTime(resetAt) {
  if (!resetAt) return '';

  let timestamp = null;
  if (typeof resetAt === 'number' && resetAt > 1e11) {
    timestamp = resetAt;
  } else if (typeof resetAt === 'string') {
    const parsed = Date.parse(resetAt);
    if (!Number.isNaN(parsed) && parsed > 1e11) {
      timestamp = parsed;
    }
  }

  if (timestamp) {
    const d = new Date(timestamp);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
  }

  return '';
}

/**
 * Resolves human-readable Vietnamese error message with distinct text
 * for 409 conflicts, 422 invalid input, and network errors.
 */
function getErrorMessage(turn, error) {
  // 1. Network errors
  const isNetwork = Boolean(
    error?.code === 'ERR_NETWORK' ||
    error?.code === 'NETWORK_ERROR' ||
    (error?.name === 'AxiosError' && !error?.response) ||
    (error?.message && /network|kết nối/i.test(error.message))
  );
  if (isNetwork) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng của bạn.';
  }

  // 2. 422 Invalid Input
  const status = error?.status || error?.httpStatus || error?.response?.status;
  const code =
    error?.code ||
    error?.errorCode ||
    error?.response?.data?.code ||
    turn?.errorCode ||
    turn?.run?.errorCode;

  if (code === 'AI_INPUT_INVALID' || status === 422) {
    return 'Nội dung câu hỏi không hợp lệ (yêu cầu từ 1 đến 4.000 ký tự). Vui lòng kiểm tra lại.';
  }

  // 3. 409 Conflicts
  if (code === 'CONVERSATION_ARCHIVED') {
    return 'Cuộc trò chuyện này đã được lưu trữ (chỉ đọc) và không thể gửi thêm tin nhắn.';
  }
  if (code === 'AI_TURN_IN_PROGRESS') {
    return 'Trợ lý AI đang xử lý câu trả lời trước đó. Vui lòng chờ hoàn tất.';
  }
  if (code === 'IDEMPOTENCY_CONFLICT') {
    return 'Yêu cầu bị trùng lặp hoặc xung đột nội dung với tin nhắn đã gửi.';
  }
  if (status === 409) {
    return error?.message || 'Yêu cầu không thể thực hiện do xung đột trạng thái.';
  }

  // 4. Turn error messages if present
  if (turn?.error?.message) return turn.error.message;
  if (turn?.run?.error?.message) return turn.run.error.message;

  // 5. Error userMessage or message
  if (error?.userMessage) return error.userMessage;
  if (error?.message) return error.message;

  return 'Đã xảy ra lỗi khi tạo phản hồi.';
}

export function AiTurnStatus({
  turn = null,
  error = null,
  quotaResetAt = null,
  onRetry = null,
  onCancel = null,
  className = '',
}) {
  let uiState = turn?.uiState || (turn ? deriveTurnUiState(turn) : null);

  // If no turn or answered/not-sent, but an error or quota is present
  if (!uiState || uiState === TURN_UI_STATES.ANSWERED || uiState === TURN_UI_STATES.NOT_SENT) {
    if (error?.code === 'AI_QUOTA_EXCEEDED' || error?.status === 429 || quotaResetAt) {
      uiState = TURN_UI_STATES.QUOTA;
    } else if (error?.code === 'AI_CONTEXT_REVOKED') {
      uiState = TURN_UI_STATES.CONTEXT_REVOKED;
    } else if (error?.code === 'AI_CANCELLED') {
      uiState = TURN_UI_STATES.CANCELLED;
    } else if (error) {
      uiState = TURN_UI_STATES.ERROR_RETRYABLE;
    }
  }

  if (!uiState || uiState === TURN_UI_STATES.NOT_SENT || uiState === TURN_UI_STATES.ANSWERED) {
    return null;
  }

  const handleCancel = () => {
    if (onCancel && turn) {
      onCancel(turn);
    }
  };

  const handleRetry = () => {
    if (onRetry && turn) {
      onRetry(turn);
    }
  };

  // 'Thử lại' appears ONLY for a turn whose run status is FAILED or EXPIRED AND run.retryable === true.
  // Request errors (409, 422, 429, 503, network) without such a run show their message and keep the draft,
  // with NO retry button; never retry the last turn as a fallback.
  const run = turn?.run;
  const isFailedOrExpired = run?.status === 'FAILED' || run?.status === 'EXPIRED';
  const isRetryable = Boolean(turn && isFailedOrExpired && run?.retryable === true);

  // Derive effective absolute reset timestamp strictly from quotaResetAt (epoch ms)
  const effectiveResetAt =
    quotaResetAt ||
    turn?.quotaResetAt ||
    turn?.run?.quotaResetAt ||
    null;

  const resetTimeStr = formatResetTime(effectiveResetAt);
  const errorMessage = getErrorMessage(turn, error);

  return (
    // No role="status" here: the panel owns the single persistent aria-live region, and a live region
    // mounted together with its content is often not announced anyway.
    <div className={`text-xs ${className}`}>
      {/* 1. Sending */}
      {uiState === TURN_UI_STATES.SENDING && (
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 py-1.5 px-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" aria-hidden="true" />
          <span>Đang gửi...</span>
        </div>
      )}

      {/* 2. Queued */}
      {uiState === TURN_UI_STATES.QUEUED && (
        <div className="flex items-center justify-between gap-3 text-slate-700 dark:text-slate-300 py-1.5 px-3 bg-amber-50/80 dark:bg-amber-950/40 rounded-lg border border-amber-200/80 dark:border-amber-800/60">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span className="font-medium">Đang chờ xử lý</span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="text-xs px-2.5 py-0.5 rounded font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800 transition cursor-pointer"
              aria-label="Hủy yêu cầu"
            >
              Hủy
            </button>
          )}
        </div>
      )}

      {/* 3. Running */}
      {uiState === TURN_UI_STATES.RUNNING && (
        <div className="flex items-center justify-between gap-3 text-slate-700 dark:text-slate-300 py-1.5 px-3 bg-blue-50/80 dark:bg-blue-950/40 rounded-lg border border-blue-200/80 dark:border-blue-800/60">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-pulse shrink-0" aria-hidden="true" />
            <span className="font-medium">Đang soạn câu trả lời</span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="text-xs px-2.5 py-0.5 rounded font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800 transition cursor-pointer"
              aria-label="Hủy yêu cầu"
            >
              Hủy
            </button>
          )}
        </div>
      )}

      {/* 4. Error Retryable */}
      {uiState === TURN_UI_STATES.ERROR_RETRYABLE && (
        <div className="flex items-center justify-between gap-3 text-rose-700 dark:text-rose-300 py-2 px-3 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-800/60">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          {isRetryable && onRetry && (
            <button
              type="button"
              onClick={handleRetry}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-md font-medium bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer shadow-sm shrink-0"
              aria-label="Thử lại câu trả lời"
            >
              <RotateCw className="w-3 h-3" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      )}

      {/* 5. Quota (429) */}
      {uiState === TURN_UI_STATES.QUOTA && (
        <div className="flex items-start gap-2.5 text-amber-800 dark:text-amber-200 py-2 px-3 bg-amber-50 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-800/60">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">Đã đạt hạn mức sử dụng AI (429)</p>
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Bản nháp của bạn được giữ lại. Lượt gửi tạm thời bị khóa cho đến khi hạn mức được đặt lại
              {resetTimeStr ? (
                <> (dự kiến lúc <strong>{resetTimeStr}</strong>)</>
              ) : (
                ' sau ít phút'
              )}.
            </p>
          </div>
        </div>
      )}

      {/* 6. Cancelled */}
      {uiState === TURN_UI_STATES.CANCELLED && (
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 py-1.5 px-3 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
          <Ban className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <span>Lượt hỏi đã bị hủy</span>
        </div>
      )}

      {/* 7. Insufficient Evidence */}
      {uiState === TURN_UI_STATES.INSUFFICIENT_EVIDENCE && (
        <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300 py-2 px-3 bg-slate-50 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
          <HelpCircle className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Không đủ dữ liệu để trả lời</span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Hệ thống chưa tìm thấy đủ bằng chứng hoặc tài liệu xác thực để trả lời câu hỏi này.
            </p>
          </div>
        </div>
      )}

      {/* 8. Context Revoked */}
      {uiState === TURN_UI_STATES.CONTEXT_REVOKED && (
        <div className="flex items-start gap-2 text-rose-700 dark:text-rose-300 py-2 px-3 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-800/60">
          <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Ngữ cảnh hoặc phiên làm việc đã bị thu hồi quyền</span>
            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
              Quyền truy cập vào dữ liệu hoặc phiên đăng nhập của bạn không còn hiệu lực.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default AiTurnStatus;
