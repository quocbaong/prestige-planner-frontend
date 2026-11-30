import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Ban,
  Info,
  Check,
} from 'lucide-react';
import api from '@/lib/axios';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import {
  COPILOT_BRIEF_MAX_CHARS,
  buildCreateGenerationBody,
  createAiCopilotApi,
  isHttpAbortError,
  newIdempotencyKey,
} from '@/services/ai/aiCopilotApi.js';
import { mapAiError } from '@/services/ai/aiErrors.js';
import {
  COPILOT_FORM_TYPES,
  applyCopilotPreview,
  buildCopilotPreview,
  computeFormRevision,
  detectFormDiff,
  parseDateMs,
  rebaseBaselineAfterApply,
} from './copilotPreview.js';
import {
  canRetryCopilot,
  getOrCreateActionKey,
  isTerminalPollError,
  prepareCreateAttempt,
  resolveActionFailure,
  resolveCreateFailure,
  resolveTerminalPollGeneration,
} from './copilotRequestState.js';
import { VN_TIMEZONE } from '../../../lib/vnTime.js';

const TYPE_OPTIONS = [
  { value: 'EVENT_DRAFT', label: 'Bản nháp sự kiện (Toàn bộ)' },
  { value: 'DESCRIPTION', label: 'Mô tả sự kiện' },
  { value: 'SCHEDULE', label: 'Lịch trình (Schedule)' },
  { value: 'TIMELINE', label: 'Mốc chuẩn bị (Timeline)' },
  { value: 'CHECKLIST', label: 'Danh sách công việc (Checklist)' },
];

const INVALID_REASON_LABELS = {
  END_BEFORE_OR_EQUAL_START: 'Thời gian kết thúc phải sau thời gian bắt đầu',
  DEADLINE_NOT_BEFORE_START: 'Hạn đăng ký phải trước thời gian bắt đầu',
  OUTSIDE_EVENT_WINDOW: 'Nằm ngoài khung giờ của sự kiện',
  INVALID_DATE: 'Định dạng ngày giờ không hợp lệ',
  MISSING_TITLE: 'Thiếu tiêu đề',
  TITLE_TOO_LONG: 'Tên sự kiện vượt quá 100 ký tự',
};

const MISSING_FIELD_LABELS = {
  title: 'Tên sự kiện',
  description: 'Mô tả sự kiện',
  shortDesc: 'Mô tả ngắn',
  category: 'Hạng mục',
  venue: 'Địa điểm tổ chức',
  address: 'Địa chỉ chi tiết',
  city: 'Thành phố',
  startDate: 'Thời gian bắt đầu',
  endDate: 'Thời gian kết thúc',
  maxAttendees: 'Số người tham gia tối đa',
};

const ACTIVE_STATUSES = new Set(['QUEUED', 'RUNNING']);

function formatIsoPreview(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('vi-VN', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildConstraintsForType(type, form) {
  const constraints = {};
  const startMs = parseDateMs(form?.startDate);
  const endMs = parseDateMs(form?.endDate);
  const hasValidRange = startMs !== null && endMs !== null && endMs > startMs;

  const existingParts = [form?.title, form?.description]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  const existingContent = existingParts.join('\n\n');

  const maxAtt = parseInt(form?.maxAttendees, 10);
  const hasValidAttendees = Number.isInteger(maxAtt) && maxAtt >= 1;

  if (type === 'EVENT_DRAFT') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (form?.eventFormat === 'OFFLINE') {
      if (form.venue?.trim()) constraints.venue = form.venue.trim();
      if (form.address?.trim()) constraints.address = form.address.trim();
      if (form.city?.trim()) constraints.city = form.city.trim();
    }
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (hasValidAttendees) {
      constraints.maxAttendees = maxAtt;
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'DESCRIPTION') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'SCHEDULE') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'TIMELINE') {
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'CHECKLIST') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (startMs !== null) {
      constraints.startDate = new Date(startMs).toISOString();
    }
    if (hasValidAttendees) {
      constraints.maxAttendees = maxAtt;
    }
    if (existingContent) constraints.existingContent = existingContent;
  }

  return Object.keys(constraints).length > 0 ? constraints : undefined;
}

const CopilotPanel = ({
  form,
  schedules = [],
  timelines = [],
  checklistItems = [],
  onApply,
  eventId,
  allowedTypes,
}) => {
  const aiBuildEnabled = isAiBuildEnabled(import.meta.env);
  const { loading: capabilitiesLoading, states, pollingOptions } = useAiCapabilities();
  const copilotEnabled = aiBuildEnabled && states?.copilot?.enabled === true;

  const copilotApi = useMemo(
    () => createAiCopilotApi(api, { aiEnabled: aiBuildEnabled }),
    [aiBuildEnabled]
  );

  const typeOptions = useMemo(() => {
    if (!Array.isArray(allowedTypes) || allowedTypes.length === 0) {
      return TYPE_OPTIONS;
    }
    const allowedSet = new Set(allowedTypes);
    const filtered = TYPE_OPTIONS.filter((opt) => allowedSet.has(opt.value));
    return filtered.length > 0 ? filtered : TYPE_OPTIONS;
  }, [allowedTypes]);

  const [selectedType, setSelectedType] = useState(
    () => typeOptions[0]?.value || COPILOT_FORM_TYPES[0]
  );
  const effectiveType = useMemo(
    () => (typeOptions.some((opt) => opt.value === selectedType) ? selectedType : typeOptions[0].value),
    [typeOptions, selectedType]
  );
  const [brief, setBrief] = useState('');
  const [generation, setGeneration] = useState(null);
  const [serverAccepted, setServerAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [applyFeedback, setApplyFeedback] = useState(null);

  // Form revision tracking for stale-apply detection (bound to committed generation)
  const [submittedRevision, setSubmittedRevision] = useState(null);
  const [submittedSnapshot, setSubmittedSnapshot] = useState(null);
  const [pendingDiff, setPendingDiff] = useState(null);

  // Selection state for preview checkboxes (scoped by previewKey to avoid set-state-in-effect)
  const [fieldSelection, setFieldSelection] = useState(() => ({ key: null, set: new Set() }));
  const [itemSelection, setItemSelection] = useState(() => ({ key: null, set: new Set() }));

  // Pending idempotency request/keys for safe replay on unknown outcomes
  const pendingCreateRef = useRef(null);
  const [hasPendingCreate, setHasPendingCreate] = useState(false);
  const pendingRetryKeyRef = useRef(null);
  const pendingCancelKeyRef = useRef(null);
  const pollTimerRef = useRef(null);
  const pollAbortRef = useRef(null);

  const currentState = useMemo(
    () => ({ form, schedules, timelines, checklistItems }),
    [form, schedules, timelines, checklistItems]
  );

  const preview = useMemo(() => {
    if (!generation || generation.status !== 'SUCCEEDED' || !generation.artifact) {
      return null;
    }
    return buildCopilotPreview(generation, { form });
  }, [generation, form]);

  const previewKey = preview ? `${preview.generationId ?? ''}:${preview.type ?? ''}` : null;

  const selectedFieldKeys = useMemo(() => {
    if (!preview) return new Set();
    if (fieldSelection.key === previewKey) return fieldSelection.set;
    return new Set(preview.fields.filter((f) => f.valid && f.checked).map((f) => f.key));
  }, [preview, previewKey, fieldSelection]);

  const selectedItemIds = useMemo(() => {
    if (!preview) return new Set();
    if (itemSelection.key === previewKey) return itemSelection.set;
    return new Set(preview.items.filter((it) => it.valid && it.checked).map((it) => it.clientItemId));
  }, [preview, previewKey, itemSelection]);

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPolling(), [clearPolling]);

  // Poll while generation is QUEUED or RUNNING
  useEffect(() => {
    const genId = generation?.id;
    const status = generation?.status;
    if (!genId || !ACTIVE_STATUSES.has(status)) {
      clearPolling();
      return undefined;
    }

    let cancelled = false;
    const initialMs = pollingOptions?.initialMs || 2000;
    const maxMs = pollingOptions?.maxMs || 10000;
    let currentDelay = initialMs;

    const schedulePoll = (delay) => {
      if (cancelled) return;
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          return;
        }

        const controller = new AbortController();
        pollAbortRef.current = controller;

        try {
          const updated = await copilotApi.getGeneration(genId, { signal: controller.signal });
          if (cancelled) return;
          setErrorInfo(null);
          if (updated) {
            setGeneration(updated);
            if (ACTIVE_STATUSES.has(updated.status)) {
              currentDelay = Math.min(maxMs, Math.round(currentDelay * 1.5));
              schedulePoll(currentDelay);
            }
          }
        } catch (err) {
          if (cancelled || isHttpAbortError(err)) return;
          const mapped = mapAiError(err);
          setErrorInfo(mapped);
          if (isTerminalPollError(mapped)) {
            clearPolling();
            setGeneration((prev) => resolveTerminalPollGeneration(prev, mapped));
          } else {
            currentDelay = Math.min(maxMs, Math.round(currentDelay * 1.5));
            schedulePoll(currentDelay);
          }
        }
      }, delay);
    };

    schedulePoll(initialMs);

    const handleResume = () => {
      if (cancelled) return;
      if (
        (typeof document === 'undefined' || document.visibilityState === 'visible') &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        clearPolling();
        schedulePoll(300);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResume);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleResume);
    }

    return () => {
      cancelled = true;
      clearPolling();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResume);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleResume);
      }
    };
  }, [generation?.id, generation?.status, copilotApi, pollingOptions, clearPolling]);

  const executeCreateRequest = async (request) => {
    clearPolling();
    setErrorInfo(null);
    setApplyFeedback(null);
    setPendingDiff(null);
    setSubmitting(true);

    pendingCreateRef.current = request;
    setHasPendingCreate(true);

    try {
      const res = await copilotApi.createGeneration(request.body, request.key);
      pendingCreateRef.current = null;
      setHasPendingCreate(false);
      pendingRetryKeyRef.current = null;
      pendingCancelKeyRef.current = null;
      setServerAccepted(true);
      setGeneration(res);
      setSubmittedRevision(request.revision);
      setSubmittedSnapshot(request.snapshot);
    } catch (err) {
      const mapped = mapAiError(err);
      setErrorInfo(mapped);
      const nextPending = resolveCreateFailure(request, mapped);
      pendingCreateRef.current = nextPending;
      setHasPendingCreate(Boolean(nextPending));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerate = async () => {
    // Reconcile any unresolved pending create first without mutating its body
    if (pendingCreateRef.current) {
      await executeCreateRequest(pendingCreateRef.current);
      return;
    }

    const trimmedBrief = brief.trim();
    if (!trimmedBrief || brief.length > COPILOT_BRIEF_MAX_CHARS) {
      setErrorInfo({
        code: 'AI_INPUT_INVALID',
        userMessage: `Mô tả yêu cầu phải từ 1 đến ${COPILOT_BRIEF_MAX_CHARS.toLocaleString('vi-VN')} ký tự.`,
        action: 'none',
      });
      return;
    }

    const revision = computeFormRevision(currentState);
    const snapshot = { ...form };
    const timezone = VN_TIMEZONE;
    const constraints = buildConstraintsForType(effectiveType, form);
    const body = buildCreateGenerationBody({
      type: effectiveType,
      brief,
      locale: 'vi-VN',
      timezone,
      eventId: eventId ? String(eventId) : undefined,
      constraints,
      formRevision: revision,
    });

    const { request } = prepareCreateAttempt({
      pendingCreate: pendingCreateRef.current,
      nextRequest: { body, revision, snapshot },
      createKey: newIdempotencyKey,
    });

    await executeCreateRequest(request);
  };

  const handleCancel = async () => {
    if (!generation?.id || !serverAccepted || !ACTIVE_STATUSES.has(generation.status)) {
      return;
    }
    setActionLoading(true);
    setErrorInfo(null);
    const { entry } = getOrCreateActionKey(
      pendingCancelKeyRef.current,
      generation.id,
      generation.version,
      'cancel',
      newIdempotencyKey
    );
    pendingCancelKeyRef.current = entry;

    try {
      const cancelled = await copilotApi.cancelGeneration(
        generation.id,
        generation.version,
        entry.key
      );
      pendingCancelKeyRef.current = null;
      clearPolling();
      setGeneration(cancelled);
    } catch (err) {
      const mapped = mapAiError(err);
      setErrorInfo(mapped);
      pendingCancelKeyRef.current = resolveActionFailure(entry, mapped);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetry = async () => {
    setErrorInfo(null);
    setApplyFeedback(null);

    // If an unresolved initial create is pending, re-POST that exact stored body + key
    if (pendingCreateRef.current) {
      await executeCreateRequest(pendingCreateRef.current);
      return;
    }

    if (!generation?.id || !generation.retryable) {
      return;
    }

    const { entry } = getOrCreateActionKey(
      pendingRetryKeyRef.current,
      generation.id,
      generation.version,
      'retry',
      newIdempotencyKey
    );
    pendingRetryKeyRef.current = entry;

    setActionLoading(true);
    try {
      const retried = await copilotApi.retryGeneration(
        generation.id,
        generation.version,
        entry.key
      );
      pendingRetryKeyRef.current = null;
      setServerAccepted(true);
      setGeneration(retried);
    } catch (err) {
      const mapped = mapAiError(err);
      setErrorInfo(mapped);
      pendingRetryKeyRef.current = resolveActionFailure(entry, mapped);
    } finally {
      setActionLoading(false);
    }
  };

  const toggleField = (key) => {
    setFieldSelection((prev) => {
      const base =
        prev.key === previewKey
          ? prev.set
          : new Set((preview?.fields || []).filter((f) => f.valid && f.checked).map((f) => f.key));
      const next = new Set(base);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { key: previewKey, set: next };
    });
  };

  const toggleItem = (clientItemId) => {
    setItemSelection((prev) => {
      const base =
        prev.key === previewKey
          ? prev.set
          : new Set(
              (preview?.items || []).filter((it) => it.valid && it.checked).map((it) => it.clientItemId)
            );
      const next = new Set(base);
      if (next.has(clientItemId)) next.delete(clientItemId);
      else next.add(clientItemId);
      return { key: previewKey, set: next };
    });
  };

  const executeApply = (allowOverwriteEdited) => {
    if (!preview || typeof onApply !== 'function') return;

    const diff = detectFormDiff({
      currentState,
      submittedFormRevision: submittedRevision,
      submittedFormSnapshot: submittedSnapshot || {},
      selectedFieldKeys: Array.from(selectedFieldKeys),
      previewFields: preview.fields,
    });

    const result = applyCopilotPreview({
      preview,
      selectedFieldKeys: Array.from(selectedFieldKeys),
      selectedItemIds: Array.from(selectedItemIds),
      currentState,
      editedKeys: diff.editedKeys,
      allowOverwriteEdited,
    });

    onApply(result);
    setPendingDiff(null);

    const nextBaseline = rebaseBaselineAfterApply({
      submittedFormSnapshot: submittedSnapshot || {},
      currentState,
      applyResult: result,
    });
    setSubmittedRevision(nextBaseline.submittedFormRevision);
    setSubmittedSnapshot(nextBaseline.submittedFormSnapshot);

    const hasExcluded =
      result.excludedInvalidKeys.length > 0 || result.excludedInvalidItemIds.length > 0;
    const hasApplied = result.appliedFieldKeys.length > 0 || result.appliedItemIds.length > 0;

    if (hasExcluded) {
      const excludedLabels = result.excludedInvalidKeys.map(
        (key) => MISSING_FIELD_LABELS[key] || key
      );
      const excludedParts = [];
      if (excludedLabels.length > 0) {
        excludedParts.push(`trường không hợp lệ (${excludedLabels.join(', ')})`);
      }
      if (result.excludedInvalidItemIds.length > 0) {
        excludedParts.push(`${result.excludedInvalidItemIds.length} mục không hợp lệ`);
      }
      setApplyFeedback({
        type: 'warning',
        message: hasApplied
          ? `Đã bỏ qua ${excludedParts.join(' và ')} để tránh làm sai ràng buộc biểu mẫu; các mục hợp lệ còn lại đã được áp dụng (chưa lưu sự kiện).`
          : `Không thể áp dụng ${excludedParts.join(' và ')} vì không hợp lệ với ràng buộc biểu mẫu.`,
      });
    } else {
      setApplyFeedback({
        type: 'success',
        message: 'Đã áp dụng các mục đã chọn vào biểu mẫu (chưa lưu sự kiện).',
      });
    }
  };

  const handleApplyClick = () => {
    if (!preview) return;
    setApplyFeedback(null);

    const diff = detectFormDiff({
      currentState,
      submittedFormRevision: submittedRevision,
      submittedFormSnapshot: submittedSnapshot || {},
      selectedFieldKeys: Array.from(selectedFieldKeys),
      previewFields: preview.fields,
    });

    if (diff.hasFormChanged) {
      setPendingDiff(diff);
      return;
    }

    executeApply(false);
  };

  if (!aiBuildEnabled || capabilitiesLoading || !copilotEnabled) {
    return null;
  }

  const isGenerating = submitting || (generation && ACTIVE_STATUSES.has(generation.status));
  const canCancel = serverAccepted && generation && ACTIVE_STATUSES.has(generation.status);
  const canRetry = canRetryCopilot({
    isGenerating,
    serverAccepted,
    generation,
    hasPendingCreate,
    errorInfo,
  });

  const hasAuxiliaryBox =
    preview &&
    (preview.missingFields.length > 0 ||
      preview.assumptions.length > 0 ||
      preview.warnings.length > 0);

  return (
    <section
      aria-label="Trợ lý tạo nội dung sự kiện AI"
      className="bg-white p-5 sm:p-6 rounded-3xl border border-indigo-200/80 shadow-xs space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900">
              AI Copilot hỗ trợ soạn sự kiện
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Sinh đề xuất theo mô tả của bạn, xem trước từng phần và chọn áp dụng vào biểu mẫu.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center self-start sm:self-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
          Không tự tạo hoặc xuất bản
        </span>
      </div>

      {/* Controls: Type selector & Brief */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="copilot-generation-type"
              className="block text-xs font-bold text-slate-700"
            >
              Loại nội dung muốn tạo
            </label>
            <select
              id="copilot-generation-type"
              value={effectiveType}
              disabled={isGenerating}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none disabled:opacity-60"
            >
              {typeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={isGenerating || hasPendingCreate || !brief.trim() || brief.length > COPILOT_BRIEF_MAX_CHARS}
            onClick={handleGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang tạo...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Tạo đề xuất</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="copilot-brief" className="font-bold text-slate-700">
              Mô tả yêu cầu (Brief)
            </label>
            <span
              className={`font-mono text-[11px] ${
                brief.length > COPILOT_BRIEF_MAX_CHARS ? 'text-rose-600 font-bold' : 'text-slate-400'
              }`}
            >
              {brief.length}/{COPILOT_BRIEF_MAX_CHARS}
            </span>
          </div>
          <textarea
            id="copilot-brief"
            rows={3}
            maxLength={COPILOT_BRIEF_MAX_CHARS}
            value={brief}
            disabled={isGenerating}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Ví dụ: Tổ chức workshop thực hành in thủ công cho 40 người tại TP.HCM vào sáng thứ Bảy, giọng văn thân thiện..."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm text-slate-800 placeholder-slate-400 resize-y bg-white disabled:opacity-60"
          />
        </div>
      </div>

      {/* Status Line + Cancel / Retry */}
      {(submitting || generation || errorInfo) && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            {submitting && (
              <>
                <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                <span className="font-semibold text-slate-700">Đang gửi yêu cầu tới AI...</span>
              </>
            )}
            {!submitting && generation?.status === 'QUEUED' && (
              <>
                <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                <span className="font-semibold text-slate-700">Đang trong hàng đợi xử lý...</span>
              </>
            )}
            {!submitting && generation?.status === 'RUNNING' && (
              <>
                <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                <span className="font-semibold text-slate-700">AI đang soạn đề xuất...</span>
              </>
            )}
            {!submitting && generation?.status === 'SUCCEEDED' && (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-emerald-800">
                  Đã tạo xong đề xuất. Hãy chọn các mục bạn muốn áp dụng.
                </span>
              </>
            )}
            {!submitting && generation?.status === 'CANCELLED' && (
              <>
                <XCircle className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-semibold text-slate-600">Yêu cầu tạo đề xuất đã được hủy.</span>
              </>
            )}
            {!submitting &&
              (generation?.status === 'FAILED' || generation?.status === 'EXPIRED') && (
                <>
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-semibold text-rose-700">
                    {generation.errorCode
                      ? mapAiError(generation.errorCode).userMessage
                      : 'Không thể hoàn tất đề xuất AI.'}
                  </span>
                </>
              )}
            {!submitting && !generation && errorInfo && (
              <>
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold text-rose-700">{errorInfo.userMessage}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canCancel && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Hủy</span>
              </button>
            )}
            {canRetry && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Inline error when polling, cancel, or retry encountered an error */}
      {!submitting && errorInfo && generation && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>{errorInfo.userMessage}</span>
        </div>
      )}

      {/* Preview Section */}
      {preview && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          {/* Scalar fields preview */}
          {preview.fields.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                Xem trước nội dung đề xuất
              </h3>
              <div className="space-y-2">
                {preview.fields.map((field) => {
                  const isChecked = field.valid && selectedFieldKeys.has(field.key);
                  return (
                    <label
                      key={field.key}
                      className={`flex items-start gap-3 p-3.5 rounded-2xl border transition ${
                        !field.valid
                          ? 'bg-rose-50/70 border-rose-200 cursor-not-allowed'
                          : isChecked
                          ? 'bg-indigo-50/40 border-indigo-200 cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!field.valid}
                        checked={isChecked}
                        onChange={() => toggleField(field.key)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{field.label}</span>
                          {!field.valid && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                              <AlertCircle className="w-3 h-3" />
                              {INVALID_REASON_LABELS[field.invalidReason] || 'Giá trị không hợp lệ'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                          {field.displayValue}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* List items preview (SCHEDULE / TIMELINE / CHECKLIST) */}
          {preview.items.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                Danh sách mục đề xuất ({preview.items.length})
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {preview.items.map((entry) => {
                  const isChecked = entry.valid && selectedItemIds.has(entry.clientItemId);
                  const hasOverlap = entry.warnings.includes('SCHEDULE_OVERLAP');
                  const item = entry.item;

                  return (
                    <label
                      key={entry.clientItemId}
                      className={`flex items-start gap-3 p-3.5 rounded-2xl border transition ${
                        !entry.valid
                          ? 'bg-rose-50/70 border-rose-200 cursor-not-allowed'
                          : hasOverlap
                          ? 'bg-amber-50/50 border-amber-300 cursor-pointer'
                          : isChecked
                          ? 'bg-indigo-50/40 border-indigo-200 cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!entry.valid}
                        checked={isChecked}
                        onChange={() => toggleItem(entry.clientItemId)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{item.title}</span>
                          {!entry.valid && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                              <AlertCircle className="w-3 h-3" />
                              {INVALID_REASON_LABELS[entry.invalidReason] || 'Mục không hợp lệ'}
                            </span>
                          )}
                          {entry.valid && hasOverlap && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3 h-3" />
                              Cảnh báo: Trùng khung giờ (vẫn có thể áp dụng)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          {item.startTime && (
                            <span>
                              Thời gian: {formatIsoPreview(item.startTime)}
                              {item.endTime ? ` - ${formatIsoPreview(item.endTime)}` : ''}
                            </span>
                          )}
                          {item.dueAt && <span>Hạn: {formatIsoPreview(item.dueAt)}</span>}
                          {item.category && <span>Nhóm: {item.category}</span>}
                          {item.assigneeSuggestion && (
                            <span>Gợi ý phụ trách: {item.assigneeSuggestion}</span>
                          )}
                          {item.speaker && <span>Diễn giả: {item.speaker}</span>}
                          {item.location && <span>Phòng/Khu vực: {item.location}</span>}
                        </div>

                        {item.description && (
                          <p className="text-xs text-slate-600 whitespace-pre-wrap break-words">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Separate box for missingFields, assumptions, and warnings */}
          {hasAuxiliaryBox && (
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-black text-amber-900">
                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Cần bạn bổ sung / Giả định</span>
              </div>

              {preview.missingFields.length > 0 && (
                <div className="space-y-1">
                  <p className="font-bold text-amber-900">Thông tin còn thiếu:</p>
                  <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                    {preview.missingFields.map((fieldKey) => (
                      <li key={fieldKey}>{MISSING_FIELD_LABELS[fieldKey] || fieldKey}</li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.assumptions.length > 0 && (
                <div className="space-y-1">
                  <p className="font-bold text-amber-900">Giả định của AI (chưa xác minh):</p>
                  <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                    {preview.assumptions.map((text, idx) => (
                      <li key={idx}>{text}</li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.warnings.length > 0 && (
                <div className="space-y-1">
                  <p className="font-bold text-amber-900">Cảnh báo:</p>
                  <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                    {preview.warnings.map((w, idx) => (
                      <li key={idx}>
                        {w?.code === 'SCHEDULE_OVERLAP'
                          ? `Có các mục lịch trình trùng khung giờ (${(w.clientItemIds || []).join(', ')}). Nếu sự kiện có nhiều phòng song song, bạn vẫn có thể áp dụng và lưu bình thường.`
                          : w?.message || w?.code || String(w)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Diff/Confirm dialog when form changed after submit */}
          {pendingDiff && (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-3 text-xs">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-black text-indigo-950">
                    Biểu mẫu đã được chỉnh sửa sau khi gửi yêu cầu AI
                  </p>
                  <p className="text-indigo-800">
                    Các trường bạn không chọn sẽ giữ nguyên giá trị hiện tại. Hãy xác nhận cách xử lý các trường bạn đã sửa:
                  </p>
                </div>
              </div>

              {pendingDiff.conflictingFields.length > 0 && (
                <ul className="space-y-1.5 bg-white/80 p-3 rounded-xl border border-indigo-100">
                  {pendingDiff.conflictingFields.map((c) => (
                    <li key={c.key} className="text-slate-700">
                      <span className="font-bold">{c.label}:</span> hiện tại &ldquo;{c.currentValue}&rdquo; → AI đề xuất &ldquo;{c.incomingValue}&rdquo;
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDiff(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => executeApply(false)}
                  className="px-3.5 py-2 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-100 text-indigo-800 font-bold cursor-pointer"
                >
                  Giữ các trường tôi đã sửa
                </button>
                <button
                  type="button"
                  onClick={() => executeApply(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  Xác nhận ghi đè các mục đã chọn
                </button>
              </div>
            </div>
          )}

          {/* Apply Action Bar */}
          {!pendingDiff && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 font-medium">
                {preview.invalidCount > 0
                  ? `${preview.invalidCount} mục không hợp lệ đã bị loại khỏi danh sách áp dụng.`
                  : 'Chỉ các mục được đánh dấu mới được đưa vào biểu mẫu.'}
              </span>
              <button
                type="button"
                disabled={selectedFieldKeys.size === 0 && selectedItemIds.size === 0}
                onClick={handleApplyClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Áp dụng vào biểu mẫu</span>
              </button>
            </div>
          )}
        </div>
      )}

      {applyFeedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            applyFeedback.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {applyFeedback.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{applyFeedback.message}</span>
        </div>
      )}
    </section>
  );
};

export default CopilotPanel;
