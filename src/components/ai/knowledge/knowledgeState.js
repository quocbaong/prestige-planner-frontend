/**
 * Pure state, validation, diff, paging, polling, and error mapping logic
 * for the Admin Knowledge management screen (FE-04).
 *
 * No '@/' imports so this module runs under both Vite and `node --test`.
 */

import {
  KNOWLEDGE_SOURCE_TYPES,
  KNOWLEDGE_SCOPES,
  KNOWLEDGE_LOCALES,
  KNOWLEDGE_REVIEW_DECISIONS,
  AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE,
  createKnowledgeError,
} from '../../../services/ai/aiKnowledgeApi.js';
import { parseRetryAfter, AI_ERROR_CODES } from '../../../services/ai/aiErrors.js';

export {
  KNOWLEDGE_SOURCE_TYPES,
  KNOWLEDGE_SCOPES,
  KNOWLEDGE_LOCALES,
  KNOWLEDGE_REVIEW_DECISIONS,
};

export const SELF_REVIEW_NOTICE = 'Tự duyệt (ngoại lệ, có ghi nhật ký)';
export const EMPTY_KNOWLEDGE_MESSAGE = 'Chưa có nguồn nào';
export const ORGANIZER_SOURCE_TYPES = Object.freeze(['EVENT_FAQ', 'EVENT_POLICY']);
export const ORGANIZER_SCOPES = Object.freeze(['EVENT_PUBLIC', 'EVENT_OWNER_ONLY']);

export const KNOWLEDGE_POLLING_CONFIG = Object.freeze({
  initialMs: 2000,
  maxMs: 10000,
  multiplier: 1.5,
});

export const TERMINAL_JOB_STATUSES = new Set([
  'READY',
  'FAILED',
  'SUCCEEDED',
  'CANCELLED',
  'COMPLETED',
]);

export const APPROVAL_STATUS_META = Object.freeze({
  DRAFT: { label: 'Bản nháp (DRAFT)', tone: 'slate' },
  PENDING_REVIEW: { label: 'Chờ duyệt (PENDING_REVIEW)', tone: 'amber' },
  APPROVED: { label: 'Đã duyệt (APPROVED)', tone: 'emerald' },
  REJECTED: { label: 'Bị từ chối (REJECTED)', tone: 'rose' },
  WITHDRAWN: { label: 'Đã thu hồi (WITHDRAWN)', tone: 'zinc' },
});

export const INDEX_STATUS_META = Object.freeze({
  NOT_INDEXED: { label: 'Chưa lập chỉ mục (NOT_INDEXED)', tone: 'slate' },
  QUEUED: { label: 'Đang xếp hàng (QUEUED)', tone: 'amber' },
  PROCESSING: { label: 'Đang xử lý (PROCESSING)', tone: 'indigo' },
  READY: { label: 'Sẵn sàng (READY)', tone: 'emerald' },
  FAILED: { label: 'Lỗi chỉ mục (FAILED)', tone: 'rose' },
});

export const JOB_STATUS_META = Object.freeze({
  QUEUED: { label: 'Đang xếp hàng (QUEUED)', tone: 'amber' },
  PROCESSING: { label: 'Đang xử lý (PROCESSING)', tone: 'indigo' },
  RUNNING: { label: 'Đang chạy (RUNNING)', tone: 'indigo' },
  READY: { label: 'Hoàn tất (READY)', tone: 'emerald' },
  SUCCEEDED: { label: 'Hoàn tất (SUCCEEDED)', tone: 'emerald' },
  COMPLETED: { label: 'Hoàn tất (COMPLETED)', tone: 'emerald' },
  FAILED: { label: 'Thất bại (FAILED)', tone: 'rose' },
  CANCELLED: { label: 'Đã hủy (CANCELLED)', tone: 'zinc' },
});

export const SOURCE_TYPE_LABELS = Object.freeze({
  PLATFORM_FAQ: 'FAQ nền tảng (PLATFORM_FAQ)',
  EVENT_FAQ: 'FAQ sự kiện (EVENT_FAQ)',
  EVENT_POLICY: 'Chính sách sự kiện (EVENT_POLICY)',
  EVENT_CONTENT: 'Nội dung sự kiện (EVENT_CONTENT)',
});

export const SCOPE_LABELS = Object.freeze({
  PLATFORM_PUBLIC: 'Công khai nền tảng (PLATFORM_PUBLIC)',
  EVENT_PUBLIC: 'Công khai sự kiện (EVENT_PUBLIC)',
  EVENT_OWNER_ONLY: 'Chỉ chủ sự kiện (EVENT_OWNER_ONLY)',
});

export const LOCALE_LABELS = Object.freeze({
  'vi-VN': 'Tiếng Việt (vi-VN)',
  'en-US': 'English (en-US)',
});

const SOURCE_TYPE_SET = new Set(KNOWLEDGE_SOURCE_TYPES);
const SCOPE_SET = new Set(KNOWLEDGE_SCOPES);
const LOCALE_SET = new Set(KNOWLEDGE_LOCALES);
const DECISION_SET = new Set(KNOWLEDGE_REVIEW_DECISIONS);

/**
 * Determines which version lifecycle actions are allowed for a DocumentSummary or DocumentDetail.
 *
 * Rules (Business §8, API §5, FE-04):
 * - submit: only when approvalStatus === 'DRAFT'
 * - newVersion: only when approvalStatus is 'DRAFT' or 'REJECTED' (APPROVED is immutable)
 * - activate: only when approvalStatus === 'APPROVED' && indexStatus === 'READY' && !isActive
 * - withdraw: only when approvalStatus === 'APPROVED'
 * - reindex: when approvalStatus === 'APPROVED' and no job currently QUEUED/PROCESSING
 * - delete: allowed for any persisted document
 * - review (canReview): visible only when approvalStatus === 'PENDING_REVIEW' && review.canReview === true
 */
export function getAllowedVersionActions(doc) {
  if (!doc || typeof doc !== 'object' || !doc.id) {
    return {
      canSubmit: false,
      canCreateNewVersion: false,
      canActivate: false,
      canWithdraw: false,
      canReindex: false,
      canDelete: false,
      canReview: false,
      selfReviewException: false,
      isEditable: false,
    };
  }

  const approval = doc.approvalStatus;
  const index = doc.indexStatus;
  const isActive = doc.isActive === true;
  const isIndexing = index === 'QUEUED' || index === 'PROCESSING';

  const canReview = approval === 'PENDING_REVIEW' && doc.review?.canReview === true;
  const selfReviewException = canReview && doc.review?.selfReviewException === true;
  const isEditable = approval === 'DRAFT' || approval === 'REJECTED';

  return {
    canSubmit: approval === 'DRAFT',
    canCreateNewVersion: isEditable,
    canActivate: approval === 'APPROVED' && index === 'READY' && !isActive,
    canWithdraw: approval === 'APPROVED',
    canReindex: approval === 'APPROVED' && !isIndexing,
    canDelete: true,
    canReview,
    selfReviewException,
    isEditable,
  };
}

/**
 * Converts a local datetime-local input string (e.g. "2026-11-18T16:00") to a UTC ISO-8601 string.
 * Returns null if the input is empty/null/undefined.
 * Returns NaN if the input is non-empty but unparseable.
 */
export function localInputToUtcIso(localValue) {
  if (localValue === undefined || localValue === null) {
    return null;
  }
  const trimmed = String(localValue).trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new Date(trimmed);
  const ms = parsed.getTime();
  if (Number.isNaN(ms)) {
    return Number.NaN;
  }
  return parsed.toISOString();
}

/**
 * Converts a UTC ISO-8601 string to a local "YYYY-MM-DDTHH:mm" value for <input type="datetime-local">.
 */
export function utcIsoToLocalInput(isoValue) {
  if (!isoValue || typeof isoValue !== 'string') {
    return '';
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Validates DocumentForm values for either 'create' or 'newVersion' mode.
 * Returns { valid: boolean, errors: Record<string, string>, normalized: object | null }.
 */
export function validateDocumentForm(values = {}, { mode = 'create' } = {}) {
  const errors = {};
  const isCreate = mode === 'create';

  const title = typeof values.title === 'string' ? values.title : '';
  const trimmedTitle = title.trim();
  if (trimmedTitle.length < 1 || title.length > 255) {
    errors.title = 'Tiêu đề phải từ 1 đến 255 ký tự.';
  }

  const scope = values.scope;
  const sourceType = values.sourceType;
  const eventId = typeof values.eventId === 'string' ? values.eventId.trim() : '';

  if (isCreate) {
    if (!SOURCE_TYPE_SET.has(sourceType)) {
      errors.sourceType = 'Loại nguồn không hợp lệ.';
    }
    if (!SCOPE_SET.has(scope)) {
      errors.scope = 'Phạm vi không hợp lệ.';
    }
    if (scope && scope !== 'PLATFORM_PUBLIC' && !eventId) {
      errors.eventId = 'Vui lòng nhập Event ID cho phạm vi sự kiện.';
    }
  }

  const locale = values.locale;
  if (!LOCALE_SET.has(locale)) {
    errors.locale = 'Ngôn ngữ phải là vi-VN hoặc en-US.';
  }

  const text = typeof values.text === 'string' ? values.text : '';
  const trimmedText = text.trim();
  if (trimmedText.length < 1 || text.length > 100000) {
    errors.text = 'Nội dung phải từ 1 đến 100.000 ký tự.';
  }

  const effectiveFromIso = localInputToUtcIso(values.effectiveFrom);
  const effectiveToIso = localInputToUtcIso(values.effectiveTo);

  if (Number.isNaN(effectiveFromIso)) {
    errors.effectiveFrom = 'Thời điểm bắt đầu hiệu lực không hợp lệ.';
  }
  if (Number.isNaN(effectiveToIso)) {
    errors.effectiveTo = 'Thời điểm kết thúc hiệu lực không hợp lệ.';
  }
  if (
    typeof effectiveFromIso === 'string' &&
    typeof effectiveToIso === 'string' &&
    Date.parse(effectiveFromIso) >= Date.parse(effectiveToIso)
  ) {
    errors.effectiveTo = 'Thời điểm kết thúc phải sau thời điểm bắt đầu hiệu lực.';
  }

  const valid = Object.keys(errors).length === 0;
  if (!valid) {
    return { valid: false, errors, normalized: null };
  }

  const normalized = {
    title: trimmedTitle,
    text,
    locale,
  };
  if (effectiveFromIso) {
    normalized.effectiveFrom = effectiveFromIso;
  }
  if (effectiveToIso) {
    normalized.effectiveTo = effectiveToIso;
  }
  if (isCreate) {
    normalized.sourceType = sourceType;
    normalized.scope = scope;
    if (scope !== 'PLATFORM_PUBLIC') {
      normalized.eventId = eventId;
    }
  }

  return { valid: true, errors: {}, normalized };
}

/**
 * Validates ReviewDialog inputs.
 * Enforces 10-1000 char reason and OWNER DECISION 16 self-review confirmation.
 */
export function validateReviewForm(
  values = {},
  { canReview = false, selfReviewException = false } = {}
) {
  const errors = {};

  if (!canReview) {
    errors.permission = 'Bạn không có quyền duyệt tài liệu này.';
  }

  if (!DECISION_SET.has(values.decision)) {
    errors.decision = 'Quyết định duyệt không hợp lệ.';
  }

  const reason = typeof values.reason === 'string' ? values.reason : '';
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 10 || reason.length > 1000) {
    errors.reason = 'Lý do duyệt/từ chối phải từ 10 đến 1000 ký tự.';
  }

  if (
    values.decision === 'APPROVE' &&
    selfReviewException === true &&
    values.selfReviewConfirmed !== true
  ) {
    errors.selfReviewConfirmed = 'Vui lòng xác nhận ngoại lệ tự duyệt trước khi gửi.';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    normalized: valid
      ? {
          decision: values.decision,
          reason: trimmedReason,
        }
      : null,
  };
}

/**
 * Validates Withdraw reason (required non-empty string).
 */
export function validateWithdrawForm(values = {}) {
  const reason = typeof values.reason === 'string' ? values.reason.trim() : '';
  if (!reason) {
    return {
      valid: false,
      errors: { reason: 'Vui lòng nhập lý do thu hồi.' },
      normalized: null,
    };
  }
  return {
    valid: true,
    errors: {},
    normalized: { reason },
  };
}

/**
 * Cursor paging state helpers.
 */
export function createInitialPageState() {
  return {
    items: [],
    nextCursor: null,
    hasMore: false,
    loading: false,
    loadingMore: false,
    error: null,
  };
}

export function applyPageSuccess(state, page, { append = false } = {}) {
  const incoming = Array.isArray(page?.items) ? page.items : [];
  let nextItems;
  if (append && Array.isArray(state?.items)) {
    const seen = new Set(state.items.map((item) => item.id));
    nextItems = [...state.items];
    for (const item of incoming) {
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        nextItems.push(item);
      }
    }
  } else {
    nextItems = incoming;
  }

  return {
    ...state,
    items: nextItems,
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore && page?.nextCursor),
    loading: false,
    loadingMore: false,
    error: null,
  };
}

function hasRawErrorCode(rawError, targetCode) {
  if (!rawError || typeof rawError !== 'object') {
    return false;
  }
  const direct =
    rawError.apiError?.code ||
    rawError.apiError?.errorCode ||
    rawError.response?.data?.code ||
    rawError.response?.data?.errorCode ||
    rawError.errorCode ||
    rawError.code;
  if (direct === targetCode) {
    return true;
  }
  const details =
    rawError.apiError?.details ||
    rawError.response?.data?.details ||
    rawError.details;
  if (Array.isArray(details)) {
    return details.some(
      (item) =>
        item?.code === targetCode ||
        (typeof item?.reason === 'string' && item.reason.includes(targetCode))
    );
  }
  return false;
}

/**
 * Maps raw HTTP/AI errors to Knowledge Admin & Organizer UI recovery directives.
 *
 * - 409 VERSION_CONFLICT: refetch document/list and NEVER overwrite the form
 * - 409 IDEMPOTENCY_CONFLICT: keep form intact so user can review/retry
 * - SOURCE_LIMIT_REACHED: max 10 sources/Event, keep form
 * - 429: show Retry-After seconds if provided, keep form
 * - 403 / 404: show generic anti-enumeration message
 * - 503 / AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE: keep form, clear message
 */
export function mapKnowledgeError(rawError) {
  if (hasRawErrorCode(rawError, 'SOURCE_LIMIT_REACHED')) {
    return {
      code: 'SOURCE_LIMIT_REACHED',
      httpStatus: rawError?.response?.status ?? rawError?.status ?? rawError?.httpStatus ?? 409,
      message:
        'Sự kiện này đã đạt giới hạn tối đa 10 nguồn tri thức. Vui lòng xóa hoặc thu hồi bớt nguồn cũ trước khi tạo mới.',
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: true,
      retryAfter: null,
      isGeneric: false,
      details: rawError?.response?.data?.details || rawError?.details || [],
    };
  }

  const apiError =
    rawError?.name === 'AiApiError' ? rawError : createKnowledgeError(rawError);
  const code = apiError.code || AI_ERROR_CODES.UNKNOWN_ERROR;
  const httpStatus = apiError.httpStatus ?? null;
  const retryAfter = apiError.retryAfter ?? parseRetryAfter(rawError);

  if (code === AI_ERROR_CODES.VERSION_CONFLICT) {
    return {
      code,
      httpStatus: 409,
      message:
        'Dữ liệu đã có thay đổi mới hơn từ người dùng khác. Hệ thống đã tải lại trạng thái mới nhất và giữ nguyên biểu mẫu của bạn.',
      shouldRefetch: true,
      overwriteForm: false,
      keepForm: true,
      retryAfter: null,
      isGeneric: false,
      details: apiError.details || [],
    };
  }

  if (code === AI_ERROR_CODES.IDEMPOTENCY_CONFLICT) {
    return {
      code,
      httpStatus: 409,
      message:
        'Yêu cầu bị trùng khóa hoặc xung đột thao tác. Dữ liệu biểu mẫu của bạn vẫn được giữ nguyên.',
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: true,
      retryAfter: null,
      isGeneric: false,
      details: apiError.details || [],
    };
  }

  if (
    httpStatus === 429 ||
    code === AI_ERROR_CODES.AI_QUOTA_EXCEEDED ||
    code === AI_ERROR_CODES.AI_CONCURRENCY_LIMIT
  ) {
    const retryMsg =
      retryAfter !== null && retryAfter !== undefined
        ? ` Vui lòng thử lại sau ${retryAfter} giây.`
        : ' Vui lòng thử lại sau giây lát.';
    return {
      code,
      httpStatus: 429,
      message: `Quá giới hạn tần suất hoặc hạn mức xử lý.${retryMsg}`,
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: true,
      retryAfter: retryAfter ?? null,
      isGeneric: false,
      details: apiError.details || [],
    };
  }

  if (
    httpStatus === 403 ||
    httpStatus === 404 ||
    code === AI_ERROR_CODES.AI_FEATURE_FORBIDDEN ||
    code === AI_ERROR_CODES.RESOURCE_NOT_FOUND
  ) {
    return {
      code,
      httpStatus,
      message: 'Không tìm thấy tài nguyên hoặc bạn không có quyền thực hiện thao tác này.',
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: false,
      retryAfter: null,
      isGeneric: true,
      details: [],
    };
  }

  if (code === AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE) {
    return {
      code,
      httpStatus: 503,
      message:
        'Nguồn riêng tư (EVENT_OWNER_ONLY) tạm thời không khả dụng cho đến khi khóa mã hóa trên máy chủ được cấu hình. Bản nháp của bạn vẫn được giữ nguyên.',
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: true,
      retryAfter: null,
      isGeneric: false,
      details: apiError.details || [],
    };
  }

  if (httpStatus === 503 || code === AI_ERROR_CODES.AI_DISABLED || code === AI_ERROR_CODES.AI_QUEUE_FULL) {
    return {
      code,
      httpStatus: 503,
      message: 'Dịch vụ tri thức AI tạm thời không khả dụng hoặc đang bận. Vui lòng thử lại sau.',
      shouldRefetch: false,
      overwriteForm: false,
      keepForm: true,
      retryAfter: null,
      isGeneric: false,
      details: apiError.details || [],
    };
  }

  return {
    code,
    httpStatus,
    message: apiError.message || 'Đã xảy ra lỗi khi xử lý yêu cầu tri thức AI.',
    shouldRefetch: false,
    overwriteForm: false,
    keepForm: true,
    retryAfter: null,
    isGeneric: false,
    details: apiError.details || [],
  };
}

/**
 * Job polling helpers (2s -> 10s backoff, stops at terminal state or hidden tab).
 */
export function isTerminalJobStatus(status) {
  return typeof status === 'string' && TERMINAL_JOB_STATUSES.has(status.toUpperCase());
}

export function computeJobPollDelayMs(attempt = 0, config = KNOWLEDGE_POLLING_CONFIG) {
  const initial = config?.initialMs ?? 2000;
  const max = config?.maxMs ?? 10000;
  const multiplier = config?.multiplier ?? 1.5;
  const safeAttempt = Math.max(0, Number.isFinite(attempt) ? attempt : 0);
  const delay = Math.round(initial * Math.pow(multiplier, safeAttempt));
  return Math.min(max, Math.max(initial, delay));
}

/**
 * Simple line diff between two plain-text strings for ReviewDialog.
 * Uses LCS for reasonably sized texts, with a linear fallback for very large texts.
 */
export function computeLineDiff(oldText = '', newText = '') {
  const oldLines = typeof oldText === 'string' ? oldText.split(/\r?\n/) : [];
  const newLines = typeof newText === 'string' ? newText.split(/\r?\n/) : [];

  // Guard against O(N*M) blowup on huge documents (> 1500 lines each)
  if (oldLines.length * newLines.length > 250000) {
    const result = [];
    const maxLen = Math.max(oldLines.length, newLines.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (i < oldLines.length && i < newLines.length && oldLines[i] === newLines[i]) {
        result.push({ type: 'unchanged', oldLine: i + 1, newLine: i + 1, text: newLines[i] });
      } else {
        if (i < oldLines.length) {
          result.push({ type: 'removed', oldLine: i + 1, newLine: null, text: oldLines[i] });
        }
        if (i < newLines.length) {
          result.push({ type: 'added', oldLine: null, newLine: i + 1, text: newLines[i] });
        }
      }
    }
    return result;
  }

  const m = oldLines.length;
  const n = newLines.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const diff = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      diff.push({ type: 'unchanged', oldLine: i + 1, newLine: j + 1, text: newLines[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ type: 'removed', oldLine: i + 1, newLine: null, text: oldLines[i] });
      i += 1;
    } else {
      diff.push({ type: 'added', oldLine: null, newLine: j + 1, text: newLines[j] });
      j += 1;
    }
  }

  while (i < m) {
    diff.push({ type: 'removed', oldLine: i + 1, newLine: null, text: oldLines[i] });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: 'added', oldLine: null, newLine: j + 1, text: newLines[j] });
    j += 1;
  }

  return diff;
}
