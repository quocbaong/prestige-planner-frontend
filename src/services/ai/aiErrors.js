/**
 * Pure frontend error catalogue and recovery mapper for AI features.
 *
 * Maps every API §9 error/async code to safe FE behavior and Vietnamese user messages.
 * No network calls, no raw server error text leakage.
 *
 * References:
 * - Implementation Plan §7.3, §8.1
 * - Business Spec §19.2
 * - API Contract §2, §9, §14
 */

export const AI_ERROR_CODES = Object.freeze({
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  AI_FEATURE_FORBIDDEN: 'AI_FEATURE_FORBIDDEN',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  AI_TURN_IN_PROGRESS: 'AI_TURN_IN_PROGRESS',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  AI_RESULT_ALREADY_COMMITTED: 'AI_RESULT_ALREADY_COMMITTED',
  CONVERSATION_ARCHIVED: 'CONVERSATION_ARCHIVED',
  AI_INPUT_INVALID: 'AI_INPUT_INVALID',
  AI_QUOTA_EXCEEDED: 'AI_QUOTA_EXCEEDED',
  AI_CONCURRENCY_LIMIT: 'AI_CONCURRENCY_LIMIT',
  AI_DISABLED: 'AI_DISABLED',
  AI_QUEUE_FULL: 'AI_QUEUE_FULL',
  AI_ARTIFACT_EXPIRED: 'AI_ARTIFACT_EXPIRED',
  AI_TIMEOUT: 'AI_TIMEOUT',
  AI_PROVIDER_UNAVAILABLE: 'AI_PROVIDER_UNAVAILABLE',
  AI_OUTPUT_INVALID: 'AI_OUTPUT_INVALID',
  AI_CONTEXT_REVOKED: 'AI_CONTEXT_REVOKED',
  AI_AUTHORIZATION_UNAVAILABLE: 'AI_AUTHORIZATION_UNAVAILABLE',
  AI_BUDGET_UNAVAILABLE: 'AI_BUDGET_UNAVAILABLE',
  AI_CANCELLED: 'AI_CANCELLED',
  HANDOVER_UNAVAILABLE: 'HANDOVER_UNAVAILABLE',
  PRE_SALE_DAILY_LIMIT: 'PRE_SALE_DAILY_LIMIT',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
});

export const AI_ERROR_ACTIONS = Object.freeze({
  REFRESH: 'refresh',
  RETRY: 'retry',
  DISABLE: 'disable',
  NEW_CONVERSATION: 'newConversation',
  NONE: 'none',
});

export const AI_QUOTA_REASONS = Object.freeze({
  BANNER_DAILY_LIMIT: 'BANNER_DAILY_LIMIT',
  IMAGE_SYSTEM_QUOTA: 'IMAGE_SYSTEM_QUOTA',
});

/**
 * Formats an ISO-8601 resetAt timestamp in the user's local timezone.
 * Returns null when missing or invalid so raw server strings are never echoed.
 */
export function formatResetAtLocal(resetAt) {
  if (typeof resetAt !== 'string' || !resetAt.trim()) {
    return null;
  }
  const parsed = new Date(resetAt.trim());
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toLocaleString('vi-VN');
  }
}

export const AI_ERROR_UX_STATES = Object.freeze({
  AUTH_REQUIRED: 'auth-required',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not-found',
  CONFLICT: 'conflict',
  TURN_IN_PROGRESS: 'turn-in-progress',
  ARCHIVED: 'conversation-archived',
  INPUT_INVALID: 'input-invalid',
  QUOTA: 'quota',
  DISABLED: 'disabled',
  QUEUE_FULL: 'error-retryable',
  ARTIFACT_EXPIRED: 'artifact-expired',
  RETRYABLE: 'error-retryable',
  CONTEXT_REVOKED: 'context-revoked',
  BUDGET_UNAVAILABLE: 'disabled',
  CANCELLED: 'cancelled',
  GENERIC_ERROR: 'error',
});

export const HTTP_STATUS_TO_AI_ERROR_CODE = Object.freeze({
  401: AI_ERROR_CODES.AUTHENTICATION_REQUIRED,
  403: AI_ERROR_CODES.AI_FEATURE_FORBIDDEN,
  404: AI_ERROR_CODES.RESOURCE_NOT_FOUND,
  409: AI_ERROR_CODES.IDEMPOTENCY_CONFLICT,
  410: AI_ERROR_CODES.AI_ARTIFACT_EXPIRED,
  422: AI_ERROR_CODES.AI_INPUT_INVALID,
  429: AI_ERROR_CODES.AI_QUOTA_EXCEEDED,
  503: AI_ERROR_CODES.AI_DISABLED,
});

export const AI_ERROR_CATALOGUE = Object.freeze({
  [AI_ERROR_CODES.AUTHENTICATION_REQUIRED]: Object.freeze({
    code: AI_ERROR_CODES.AUTHENTICATION_REQUIRED,
    httpStatus: 401,
    uxState: AI_ERROR_UX_STATES.AUTH_REQUIRED,
    userMessageKey: 'ai.error.authentication_required',
    userMessage: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục sử dụng AI.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.REFRESH,
  }),
  [AI_ERROR_CODES.AI_FEATURE_FORBIDDEN]: Object.freeze({
    code: AI_ERROR_CODES.AI_FEATURE_FORBIDDEN,
    httpStatus: 403,
    uxState: AI_ERROR_UX_STATES.FORBIDDEN,
    userMessageKey: 'ai.error.feature_forbidden',
    userMessage: 'Tài khoản của bạn không có quyền truy cập hoặc sử dụng tính năng AI này.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.DISABLE,
  }),
  [AI_ERROR_CODES.RESOURCE_NOT_FOUND]: Object.freeze({
    code: AI_ERROR_CODES.RESOURCE_NOT_FOUND,
    httpStatus: 404,
    uxState: AI_ERROR_UX_STATES.NOT_FOUND,
    userMessageKey: 'ai.error.resource_not_found',
    userMessage: 'Không tìm thấy tài nguyên yêu cầu hoặc bạn không có quyền xem.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.IDEMPOTENCY_CONFLICT]: Object.freeze({
    code: AI_ERROR_CODES.IDEMPOTENCY_CONFLICT,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.CONFLICT,
    userMessageKey: 'ai.error.idempotency_conflict',
    userMessage: 'Yêu cầu bị trùng lặp hoặc xung đột. Bản nháp của bạn đã được giữ lại để kiểm tra và gửi lại.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.AI_TURN_IN_PROGRESS]: Object.freeze({
    code: AI_ERROR_CODES.AI_TURN_IN_PROGRESS,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.TURN_IN_PROGRESS,
    userMessageKey: 'ai.error.turn_in_progress',
    userMessage: 'Trợ lý AI đang xử lý câu trả lời trước đó. Bản nháp của bạn đã được giữ lại.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.REFRESH,
  }),
  [AI_ERROR_CODES.VERSION_CONFLICT]: Object.freeze({
    code: AI_ERROR_CODES.VERSION_CONFLICT,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.CONFLICT,
    userMessageKey: 'ai.error.version_conflict',
    userMessage: 'Dữ liệu đã có thay đổi mới hơn. Vui lòng làm mới để cập nhật thông tin.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.REFRESH,
  }),
  [AI_ERROR_CODES.AI_RESULT_ALREADY_COMMITTED]: Object.freeze({
    code: AI_ERROR_CODES.AI_RESULT_ALREADY_COMMITTED,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.CONFLICT,
    userMessageKey: 'ai.error.result_already_committed',
    userMessage: 'Kết quả xử lý đã được ghi nhận trước đó. Vui lòng làm mới trang.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.REFRESH,
  }),
  [AI_ERROR_CODES.CONVERSATION_ARCHIVED]: Object.freeze({
    code: AI_ERROR_CODES.CONVERSATION_ARCHIVED,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.ARCHIVED,
    userMessageKey: 'ai.error.conversation_archived',
    userMessage: 'Cuộc hội thoại này đã được lưu trữ và ở chế độ chỉ đọc. Bạn có thể mở một cuộc hội thoại mới.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NEW_CONVERSATION,
  }),
  [AI_ERROR_CODES.AI_INPUT_INVALID]: Object.freeze({
    code: AI_ERROR_CODES.AI_INPUT_INVALID,
    httpStatus: 422,
    uxState: AI_ERROR_UX_STATES.INPUT_INVALID,
    userMessageKey: 'ai.error.input_invalid',
    userMessage: 'Nội dung câu hỏi hoặc thông số không hợp lệ. Vui lòng kiểm tra lại thông tin.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.AI_QUOTA_EXCEEDED]: Object.freeze({
    code: AI_ERROR_CODES.AI_QUOTA_EXCEEDED,
    httpStatus: 429,
    uxState: AI_ERROR_UX_STATES.QUOTA,
    userMessageKey: 'ai.error.quota_exceeded',
    userMessage: 'Bạn đã đạt giới hạn sử dụng AI trong kỳ hiện tại. Vui lòng thử lại sau.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_CONCURRENCY_LIMIT]: Object.freeze({
    code: AI_ERROR_CODES.AI_CONCURRENCY_LIMIT,
    httpStatus: 429,
    uxState: AI_ERROR_UX_STATES.QUOTA,
    userMessageKey: 'ai.error.concurrency_limit',
    userMessage: 'Hệ thống AI đang xử lý tối đa số lượng yêu cầu đồng thời. Vui lòng thử lại sau giây lát.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_DISABLED]: Object.freeze({
    code: AI_ERROR_CODES.AI_DISABLED,
    httpStatus: 503,
    uxState: AI_ERROR_UX_STATES.DISABLED,
    userMessageKey: 'ai.error.disabled',
    userMessage: 'Tính năng trợ lý AI hiện đang tạm tắt. Vui lòng quay lại sau.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.DISABLE,
  }),
  [AI_ERROR_CODES.AI_QUEUE_FULL]: Object.freeze({
    code: AI_ERROR_CODES.AI_QUEUE_FULL,
    httpStatus: 503,
    uxState: AI_ERROR_UX_STATES.QUEUE_FULL,
    userMessageKey: 'ai.error.queue_full',
    userMessage: 'Hàng đợi xử lý AI hiện đang quá tải. Vui lòng thử lại sau giây lát.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_ARTIFACT_EXPIRED]: Object.freeze({
    code: AI_ERROR_CODES.AI_ARTIFACT_EXPIRED,
    httpStatus: 410,
    uxState: AI_ERROR_UX_STATES.ARTIFACT_EXPIRED,
    userMessageKey: 'ai.error.artifact_expired',
    userMessage: 'Bản thảo hoặc tài liệu AI đã hết hiệu lực. Vui lòng tạo lại bản mới.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_TIMEOUT]: Object.freeze({
    code: AI_ERROR_CODES.AI_TIMEOUT,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.RETRYABLE,
    userMessageKey: 'ai.error.timeout',
    userMessage: 'Thời gian phản hồi của AI vượt quá giới hạn cho phép. Bạn có thể thử gửi lại.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_PROVIDER_UNAVAILABLE]: Object.freeze({
    code: AI_ERROR_CODES.AI_PROVIDER_UNAVAILABLE,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.RETRYABLE,
    userMessageKey: 'ai.error.provider_unavailable',
    userMessage: 'Dịch vụ nhà cung cấp AI tạm thời gián đoạn. Vui lòng thử lại sau.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_OUTPUT_INVALID]: Object.freeze({
    code: AI_ERROR_CODES.AI_OUTPUT_INVALID,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.RETRYABLE,
    userMessageKey: 'ai.error.output_invalid',
    userMessage: 'Kết quả từ mô hình AI không thể hiển thị đúng cấu trúc. Bạn có thể thử lại.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_CONTEXT_REVOKED]: Object.freeze({
    code: AI_ERROR_CODES.AI_CONTEXT_REVOKED,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.CONTEXT_REVOKED,
    userMessageKey: 'ai.error.context_revoked',
    userMessage: 'Quyền truy cập thông tin ngữ cảnh đã bị thu hồi hoặc thay đổi.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.DISABLE,
  }),
  [AI_ERROR_CODES.AI_AUTHORIZATION_UNAVAILABLE]: Object.freeze({
    code: AI_ERROR_CODES.AI_AUTHORIZATION_UNAVAILABLE,
    httpStatus: 503,
    uxState: AI_ERROR_UX_STATES.RETRYABLE,
    userMessageKey: 'ai.error.authorization_unavailable',
    userMessage: 'Hệ thống xác thực quyền AI tạm thời gián đoạn. Bản nháp của bạn đã được giữ lại, vui lòng thử lại sau.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.RETRY,
  }),
  [AI_ERROR_CODES.AI_BUDGET_UNAVAILABLE]: Object.freeze({
    code: AI_ERROR_CODES.AI_BUDGET_UNAVAILABLE,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.BUDGET_UNAVAILABLE,
    userMessageKey: 'ai.error.budget_unavailable',
    userMessage: 'Ngân sách xử lý AI chưa được định cấu hình hoặc đã hết định mức.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.DISABLE,
  }),
  [AI_ERROR_CODES.AI_CANCELLED]: Object.freeze({
    code: AI_ERROR_CODES.AI_CANCELLED,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.CANCELLED,
    userMessageKey: 'ai.error.cancelled',
    userMessage: 'Yêu cầu AI đã được hủy thành công.',
    keepDraft: false,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.HANDOVER_UNAVAILABLE]: Object.freeze({
    code: AI_ERROR_CODES.HANDOVER_UNAVAILABLE,
    httpStatus: 409,
    uxState: AI_ERROR_UX_STATES.CONFLICT,
    userMessageKey: 'ai.error.handover_unavailable',
    userMessage: 'Hiện không thể chuyển cuộc trò chuyện sang hỗ trợ viên cho sự kiện này.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.PRE_SALE_DAILY_LIMIT]: Object.freeze({
    code: AI_ERROR_CODES.PRE_SALE_DAILY_LIMIT,
    httpStatus: 429,
    uxState: AI_ERROR_UX_STATES.QUOTA,
    userMessageKey: 'ai.error.pre_sale_daily_limit',
    userMessage: 'Bạn đã đạt giới hạn mở cuộc hội thoại sự kiện mới trong ngày hôm nay.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
  [AI_ERROR_CODES.UNKNOWN_ERROR]: Object.freeze({
    code: AI_ERROR_CODES.UNKNOWN_ERROR,
    httpStatus: null,
    uxState: AI_ERROR_UX_STATES.GENERIC_ERROR,
    userMessageKey: 'ai.error.generic',
    userMessage: 'Đã xảy ra lỗi khi xử lý yêu cầu AI. Vui lòng thử lại sau.',
    keepDraft: true,
    autoRetry: false,
    action: AI_ERROR_ACTIONS.NONE,
  }),
});

/**
 * Checks whether a code is in the known error catalogue.
 */
export function isAiErrorCode(code) {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(AI_ERROR_CATALOGUE, code);
}

/**
 * Parses the Retry-After header or field into seconds.
 * Supports integer seconds and HTTP-date strings.
 * Returns null if not present or invalid.
 */
export function parseRetryAfter(valueOrError) {
  if (valueOrError === null || valueOrError === undefined) {
    return null;
  }

  let raw = valueOrError;

  if (typeof valueOrError === 'object') {
    const headers =
      valueOrError.response?.headers ||
      valueOrError.apiError?.headers ||
      valueOrError.headers ||
      null;

    if (headers && typeof headers === 'object') {
      if (typeof headers.get === 'function') {
        const val = headers.get('retry-after') || headers.get('Retry-After');
        if (val !== null && val !== undefined) {
          raw = val;
        }
      }
      if (raw === valueOrError) {
        raw =
          headers['retry-after'] ||
          headers['Retry-After'] ||
          headers?.retryAfter ||
          null;
      }
    }

    if (raw === valueOrError || raw === null || raw === undefined) {
      raw =
        valueOrError.retryAfter ||
        valueOrError.apiError?.retryAfter ||
        null;
    }
  }

  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : null;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (/^\d+$/.test(trimmed)) {
      const parsedInt = parseInt(trimmed, 10);
      return Number.isFinite(parsedInt) && parsedInt >= 0 ? parsedInt : null;
    }

    const dateMs = Date.parse(trimmed);
    if (!Number.isNaN(dateMs)) {
      const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
      return diffSec >= 0 ? diffSec : 0;
    }
  }

  return null;
}

/**
 * Resolves an error input (string code, number HTTP status, or error object)
 * to a standardized AI error mapping.
 *
 * Guaranteed output shape:
 * {
 *   code: string,
 *   httpStatus: number | null,
 *   uxState: string,
 *   userMessageKey: string,
 *   userMessage: string,
 *   message: string,
 *   keepDraft: boolean,
 *   autoRetry: false,
 *   action: 'refresh' | 'retry' | 'disable' | 'newConversation' | 'none',
 *   retryAfter: number | null,
 *   details: Array<{ field?: string, reason?: string }>
 * }
 */
export function mapAiError(errorOrCode) {
  let candidateCode = null;
  let extractedHttpStatus = null;
  let extractedDetails = [];
  let retryAfter = null;

  if (typeof errorOrCode === 'string') {
    const trimmed = errorOrCode.trim();
    if (/^\d{3}$/.test(trimmed)) {
      extractedHttpStatus = parseInt(trimmed, 10);
    } else {
      candidateCode = trimmed;
    }
  } else if (typeof errorOrCode === 'number') {
    extractedHttpStatus = errorOrCode;
  } else if (errorOrCode && typeof errorOrCode === 'object') {
    // 1. Resolve code from server envelope first:
    // error.apiError?.code / errorCode, then error.response?.data?.code / errorCode,
    // then top-level errorCode or code ONLY when isAiErrorCode(code) is true.
    const serverEnvelopeCode =
      errorOrCode.apiError?.code ||
      errorOrCode.apiError?.errorCode ||
      errorOrCode.response?.data?.code ||
      errorOrCode.response?.data?.errorCode;

    if (typeof serverEnvelopeCode === 'string' && serverEnvelopeCode.trim()) {
      candidateCode = serverEnvelopeCode.trim();
    } else if (typeof errorOrCode.errorCode === 'string' && isAiErrorCode(errorOrCode.errorCode.trim())) {
      candidateCode = errorOrCode.errorCode.trim();
    } else if (typeof errorOrCode.code === 'string' && isAiErrorCode(errorOrCode.code.trim())) {
      candidateCode = errorOrCode.code.trim();
    }

    // 2. Read status from error.apiError?.status, error.response?.status, error.status, or error.httpStatus
    const rawStatus =
      errorOrCode.apiError?.status ||
      errorOrCode.response?.status ||
      errorOrCode.status ||
      errorOrCode.httpStatus ||
      null;

    if (typeof rawStatus === 'number' && Number.isFinite(rawStatus)) {
      extractedHttpStatus = rawStatus;
    } else if (typeof rawStatus === 'string' && /^\d{3}$/.test(rawStatus.trim())) {
      extractedHttpStatus = parseInt(rawStatus.trim(), 10);
    }

    // 3. Extract details
    if (Array.isArray(errorOrCode.apiError?.details)) {
      extractedDetails = errorOrCode.apiError.details;
    } else if (Array.isArray(errorOrCode.response?.data?.details)) {
      extractedDetails = errorOrCode.response.data.details;
    } else if (Array.isArray(errorOrCode.details)) {
      extractedDetails = errorOrCode.details;
    }

    // 4. Parse Retry-After
    retryAfter = parseRetryAfter(errorOrCode);
  }

  // Resolve canonical code:
  // Candidate code has priority ONLY if it is a catalogued AI error code.
  // Fall back to HTTP status only when none of these is a catalogued code.
  let canonicalCode = null;
  if (candidateCode && isAiErrorCode(candidateCode)) {
    canonicalCode = candidateCode;
  } else if (extractedHttpStatus && HTTP_STATUS_TO_AI_ERROR_CODE[extractedHttpStatus]) {
    canonicalCode = HTTP_STATUS_TO_AI_ERROR_CODE[extractedHttpStatus];
  }

  // Fallback to safe generic entry for unknown codes
  const entry = canonicalCode
    ? AI_ERROR_CATALOGUE[canonicalCode]
    : AI_ERROR_CATALOGUE[AI_ERROR_CODES.UNKNOWN_ERROR];

  const resolvedHttpStatus =
    extractedHttpStatus ||
    entry.httpStatus ||
    (candidateCode && AI_ERROR_CATALOGUE[candidateCode]?.httpStatus) ||
    null;

  let userMessageKey = entry.userMessageKey;
  let userMessage = entry.userMessage;
  let quotaReason = null;
  let resetAt = null;
  let resetAtLocal = null;

  if (entry.code === AI_ERROR_CODES.AI_QUOTA_EXCEEDED) {
    const quotaDetail = extractedDetails.find(
      (detail) =>
        detail &&
        typeof detail === 'object' &&
        (detail.reason === AI_QUOTA_REASONS.BANNER_DAILY_LIMIT ||
          detail.reason === AI_QUOTA_REASONS.IMAGE_SYSTEM_QUOTA)
    );

    if (quotaDetail) {
      quotaReason = quotaDetail.reason;
      const rawResetAt =
        quotaDetail.resetAt ??
        (errorOrCode && typeof errorOrCode === 'object'
          ? errorOrCode.apiError?.resetAt ?? errorOrCode.response?.data?.resetAt ?? errorOrCode.resetAt
          : null);
      const formatted = formatResetAtLocal(rawResetAt);
      if (formatted) {
        resetAt = rawResetAt.trim();
        resetAtLocal = formatted;
      }

      if (quotaReason === AI_QUOTA_REASONS.BANNER_DAILY_LIMIT) {
        userMessageKey = 'ai.error.banner_daily_limit';
        userMessage = resetAtLocal
          ? `Bạn đã hết lượt tạo banner trong ngày. Hạn mức sẽ đặt lại lúc ${resetAtLocal}.`
          : 'Bạn đã hết lượt tạo banner trong ngày. Vui lòng thử lại sau khi hạn mức được đặt lại.';
      } else if (quotaReason === AI_QUOTA_REASONS.IMAGE_SYSTEM_QUOTA) {
        userMessageKey = 'ai.error.image_system_quota';
        userMessage = resetAtLocal
          ? `Hệ thống tạo ảnh AI đã đạt giới hạn trong ngày. Hạn mức sẽ đặt lại lúc ${resetAtLocal}.`
          : 'Hệ thống tạo ảnh AI đã đạt giới hạn trong ngày. Vui lòng thử lại sau khi hạn mức được đặt lại.';
      }
    }
  }

  return {
    code: entry.code,
    httpStatus: resolvedHttpStatus,
    uxState: entry.uxState,
    userMessageKey,
    userMessage,
    message: userMessage,
    keepDraft: entry.keepDraft,
    autoRetry: false,
    action: entry.action,
    retryAfter,
    details: extractedDetails,
    quotaReason,
    resetAt,
    resetAtLocal,
  };
}

/**
 * Alias for mapAiError.
 */
export const getAiErrorInfo = mapAiError;
