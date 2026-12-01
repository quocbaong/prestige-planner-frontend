import React, { useState, useReducer, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Send,
  Loader2,
  AlertTriangle,
  Info,
  XCircle,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/axios';
import {
  createAiCopilotApi,
  isHttpAbortError,
  newIdempotencyKey,
  COPILOT_BRIEF_MAX_CHARS,
} from '@/services/ai/aiCopilotApi.js';
import { mapAiError } from '@/services/ai/aiErrors.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import {
  copilotReducer,
  createInitialCopilotState,
  COPILOT_STATUSES,
  COPILOT_ACTIONS,
  isCopilotTerminalStatus,
  createCopilotPollingController,
} from '@/services/ai/copilotState.js';
import {
  canRetryCopilot,
  getOrCreateActionKey,
  isTerminalPollError,
  prepareCreateAttempt,
  resolveActionFailure,
  resolveCreateFailure,
  resolveTerminalPollGeneration,
} from '../copilotRequestState.js';
import {
  formatAssumption,
  formatCopilotWarning,
  formatMissingField,
} from '../copilotPreview.js';
import {
  MARKETING_CHANNEL_LIST,
  MARKETING_TONE_OPTIONS,
  MARKETING_SEND_DISABLED_TOOLTIP,
  buildMarketingGenerationInput,
  appendContactBlock,
  dropUnknownLinks,
  createEditableDraftFromArtifact,
  formatMarketingCopyText,
  resolveMarketingChannel,
} from './marketingDraft.js';

function getBrowserVisibility() {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
}

function getBrowserOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function MarketingPanel({
  eventId,
  eventTitle = '',
  eventFacts = '',
  contactBlock = '',
  registrationUrl = '',
  pollingOptions = {},
  embedded = false,
}) {
  const copilotApi = useMemo(
    () => createAiCopilotApi(api, { aiEnabled: isAiBuildEnabled(import.meta.env) }),
    []
  );

  const [state, dispatch] = useReducer(copilotReducer, undefined, createInitialCopilotState);

  const [channel, setChannel] = useState('EMAIL');
  const [tone, setTone] = useState(MARKETING_TONE_OPTIONS[0]);
  const [audience, setAudience] = useState('');
  const [brief, setBrief] = useState('');
  const [validationError, setValidationError] = useState('');

  const [draftFields, setDraftFields] = useState(null);
  const [copied, setCopied] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [pollError, setPollError] = useState(null);
  const [hasPendingCreate, setHasPendingCreate] = useState(false);

  const [isVisible, setIsVisible] = useState(getBrowserVisibility);
  const [isOnline, setIsOnline] = useState(getBrowserOnline);

  const lastPopulatedGenerationIdRef = useRef(null);
  const copiedTimerRef = useRef(null);
  const pendingCreateRef = useRef(null);
  const pendingRetryKeyRef = useRef(null);
  const pendingCancelKeyRef = useRef(null);
  const latestGenRef = useRef(state);

  useEffect(() => {
    latestGenRef.current = state;
  }, [state]);

  const syncDraftFromGeneration = useCallback((gen) => {
    if (!gen || gen.status !== COPILOT_STATUSES.SUCCEEDED || !gen.artifact) {
      return;
    }
    if (lastPopulatedGenerationIdRef.current === gen.id) {
      return;
    }
    lastPopulatedGenerationIdRef.current = gen.id;
    const resolvedChannel = resolveMarketingChannel(gen.type) || 'EMAIL';
    const draft = dropUnknownLinks(createEditableDraftFromArtifact(resolvedChannel, gen.artifact), registrationUrl);
    setDraftFields(appendContactBlock(draft, contactBlock));
    setCopied(false);
  }, [contactBlock, registrationUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const handleVisibility = () => setIsVisible(getBrowserVisibility());
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const isGenerating =
    state.status === COPILOT_STATUSES.SUBMITTING ||
    state.status === COPILOT_STATUSES.QUEUED ||
    state.status === COPILOT_STATUSES.RUNNING;

  const shouldPoll =
    Boolean(state.id) &&
    (state.status === COPILOT_STATUSES.QUEUED || state.status === COPILOT_STATUSES.RUNNING) &&
    isVisible &&
    isOnline;

  useEffect(() => {
    if (!shouldPoll || !state.id) {
      return undefined;
    }

    const generationId = state.id;
    const controller = createCopilotPollingController(pollingOptions);
    const abortController = new AbortController();
    let cancelled = false;
    let timerId = null;

    dispatch({ type: COPILOT_ACTIONS.POLL_START });

    const scheduleNext = (currentStatus) => {
      if (cancelled) return;
      const delay = controller.getNextDelay({
        status: currentStatus,
        isHidden: !getBrowserVisibility(),
        isOffline: !getBrowserOnline(),
      });
      if (delay === null) {
        dispatch({ type: COPILOT_ACTIONS.POLL_STOP });
        return;
      }

      timerId = setTimeout(async () => {
        if (cancelled) return;
        try {
          const gen = await copilotApi.getGeneration(generationId, {
            signal: abortController.signal,
          });
          if (cancelled) return;
          setPollError(null);
          dispatch({ type: COPILOT_ACTIONS.RECEIVE_GENERATION, generation: gen });
          if (gen?.status === COPILOT_STATUSES.SUCCEEDED) {
            syncDraftFromGeneration(gen);
          }
          if (!isCopilotTerminalStatus(gen?.status)) {
            scheduleNext(gen?.status);
          }
        } catch (err) {
          if (cancelled || isHttpAbortError(err)) return;
          const mapped = mapAiError(err);
          if (isTerminalPollError(mapped)) {
            setPollError(null);
            const terminalGen = resolveTerminalPollGeneration(latestGenRef.current, mapped);
            dispatch({ type: COPILOT_ACTIONS.RECEIVE_GENERATION, generation: terminalGen });
            return;
          }
          setPollError(mapped);
          scheduleNext(latestGenRef.current.status);
        }
      }, delay);
    };

    scheduleNext(state.status);

    return () => {
      cancelled = true;
      if (timerId) {
        clearTimeout(timerId);
      }
      abortController.abort();
    };
  }, [shouldPoll, state.id, state.status, copilotApi, pollingOptions, syncDraftFromGeneration]);

  const executeCreateRequest = async (request) => {
    setValidationError('');
    setPollError(null);
    setCopied(false);
    lastPopulatedGenerationIdRef.current = null;
    setDraftFields(null);

    pendingCreateRef.current = request;
    setHasPendingCreate(true);
    dispatch({ type: COPILOT_ACTIONS.SUBMIT_START });

    try {
      const gen = await copilotApi.createGeneration(request.body, request.key);
      pendingCreateRef.current = null;
      setHasPendingCreate(false);
      pendingRetryKeyRef.current = null;
      pendingCancelKeyRef.current = null;
      dispatch({ type: COPILOT_ACTIONS.SUBMIT_SUCCESS, generation: gen });
      if (gen?.status === COPILOT_STATUSES.SUCCEEDED) {
        syncDraftFromGeneration(gen);
      }
    } catch (err) {
      const mapped = mapAiError(err);
      const nextPending = resolveCreateFailure(request, mapped);
      pendingCreateRef.current = nextPending;
      setHasPendingCreate(Boolean(nextPending));
      dispatch({ type: COPILOT_ACTIONS.SUBMIT_ERROR, error: err });
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (pendingCreateRef.current) {
      await executeCreateRequest(pendingCreateRef.current);
      return;
    }

    const trimmedBrief = brief.trim();
    if (!trimmedBrief) {
      setValidationError('Vui lòng nhập mô tả ngắn hoặc mục tiêu nội dung trước khi tạo.');
      return;
    }
    if (trimmedBrief.length > COPILOT_BRIEF_MAX_CHARS) {
      setValidationError(`Mô tả tối đa ${COPILOT_BRIEF_MAX_CHARS} ký tự.`);
      return;
    }

    const body = buildMarketingGenerationInput({
      channel,
      brief: trimmedBrief,
      tone,
      audience,
      eventId,
      eventFacts,
    });

    const { request } = prepareCreateAttempt({
      pendingCreate: pendingCreateRef.current,
      nextRequest: { body },
      createKey: () => newIdempotencyKey('mkt'),
    });

    await executeCreateRequest(request);
  };

  const handleCancel = async () => {
    if (!state.id || actionBusy) return;
    setPollError(null);
    setActionBusy(true);
    const { entry } = getOrCreateActionKey(
      pendingCancelKeyRef.current,
      state.id,
      state.version,
      'mkt-cancel',
      newIdempotencyKey
    );
    pendingCancelKeyRef.current = entry;

    try {
      const gen = await copilotApi.cancelGeneration(
        state.id,
        state.version,
        entry.key
      );
      pendingCancelKeyRef.current = null;
      dispatch({ type: COPILOT_ACTIONS.RECEIVE_GENERATION, generation: gen });
    } catch (err) {
      const mapped = mapAiError(err);
      pendingCancelKeyRef.current = resolveActionFailure(entry, mapped);
      dispatch({ type: COPILOT_ACTIONS.SUBMIT_ERROR, error: err });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetry = async () => {
    if (actionBusy || isGenerating) return;
    if (pendingCreateRef.current) {
      await executeCreateRequest(pendingCreateRef.current);
      return;
    }
    if (!state.id || !state.retryable) return;

    setPollError(null);
    setActionBusy(true);
    lastPopulatedGenerationIdRef.current = null;
    const { entry } = getOrCreateActionKey(
      pendingRetryKeyRef.current,
      state.id,
      state.version,
      'mkt-retry',
      newIdempotencyKey
    );
    pendingRetryKeyRef.current = entry;

    try {
      const gen = await copilotApi.retryGeneration(
        state.id,
        state.version,
        entry.key
      );
      pendingRetryKeyRef.current = null;
      dispatch({ type: COPILOT_ACTIONS.RECEIVE_GENERATION, generation: gen });
      if (gen?.status === COPILOT_STATUSES.SUCCEEDED) {
        syncDraftFromGeneration(gen);
      }
    } catch (err) {
      const mapped = mapAiError(err);
      pendingRetryKeyRef.current = resolveActionFailure(entry, mapped);
      dispatch({ type: COPILOT_ACTIONS.SUBMIT_ERROR, error: err });
    } finally {
      setActionBusy(false);
    }
  };

  const previewChannel = resolveMarketingChannel(state.type) || channel;
  const hasSucceededArtifact =
    state.status === COPILOT_STATUSES.SUCCEEDED && Boolean(state.artifact) && Boolean(draftFields);
  const displayedError = pollError || state.error;
  const showRetryButton = canRetryCopilot({
    isGenerating,
    serverAccepted: Boolean(state.id),
    generation: state,
    hasPendingCreate,
    errorInfo: displayedError,
  });

  const handleFieldChange = (fieldName, value) => {
    setDraftFields((prev) => ({
      ...(prev || {}),
      [fieldName]: value,
    }));
    setCopied(false);
  };

  const handleCopy = async () => {
    if (!draftFields) return;
    const plainText = formatMarketingCopyText(previewChannel, draftFields);
    if (!plainText) {
      toast.error('Chưa có nội dung để sao chép.');
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plainText);
      } else {
        throw new Error('Clipboard unavailable');
      }
      setCopied(true);
      toast.success('Đã sao chép nội dung');
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Không thể tự động sao chép. Vui lòng chọn và sao chép thủ công.');
    }
  };

  return (
    <section
      className={
        embedded
          ? 'space-y-5'
          : 'rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-5'
      }
      aria-labelledby={embedded ? undefined : 'marketing-copilot-heading'}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {!embedded && (
            <h2
              id="marketing-copilot-heading"
              className="text-base font-black text-slate-900 flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Trợ lý nội dung tiếp thị 
            </h2>
          )}
          <p className={`text-xs text-slate-500 ${embedded ? '' : 'mt-1'}`}>
            Tạo, chỉnh sửa và sao chép nội dung quảng bá{eventTitle ? ` cho "${eventTitle}"` : ''}. Không tự động gửi tới người tham dự.
          </p>
          {!registrationUrl && (
            <p className="text-xs text-amber-700 mt-1">
              Sự kiện chưa được duyệt và xuất bản nên nội dung chưa có đường dẫn đăng ký.
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="marketing-channel" className="block text-xs font-bold text-slate-700 mb-1.5">
              Kênh nội dung
            </label>
            <div className="relative">
              <select
                id="marketing-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                disabled={isGenerating}
                className="w-full appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-9 py-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50 cursor-pointer"
              >
                {MARKETING_CHANNEL_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label htmlFor="marketing-tone" className="block text-xs font-bold text-slate-700 mb-1.5">
              Giọng văn
            </label>
            <div className="relative">
              <select
                id="marketing-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                disabled={isGenerating}
                className="w-full appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-9 py-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50 cursor-pointer"
              >
                {MARKETING_TONE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="marketing-audience" className="block text-xs font-bold text-slate-700 mb-1.5">
            Đối tượng mục tiêu (tuỳ chọn)
          </label>
          <input
            id="marketing-audience"
            type="text"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            disabled={isGenerating}
            placeholder="Ví dụ: Sinh viên thiết kế, người yêu thích nghệ thuật..."
            maxLength={200}
            className="w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="marketing-brief" className="block text-xs font-bold text-slate-700">
              Mô tả nội dung cần tạo
            </label>
            <span className="text-[11px] text-slate-400">
              {brief.length}/{COPILOT_BRIEF_MAX_CHARS}
            </span>
          </div>
          <textarea
            id="marketing-brief"
            rows={5}
            value={brief}
            onChange={(e) => {
              setBrief(e.target.value);
              if (validationError) setValidationError('');
            }}
            disabled={isGenerating}
            placeholder="Nhập thông điệp chính, điểm nhấn sự kiện hoặc lời kêu gọi hành động..."
            maxLength={COPILOT_BRIEF_MAX_CHARS}
            className="w-full min-h-[128px] rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
          />
          {validationError && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{validationError}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="submit"
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang tạo nội dung...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Tạo nội dung
              </>
            )}
          </button>

          {(state.status === COPILOT_STATUSES.QUEUED ||
            state.status === COPILOT_STATUSES.RUNNING) && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5 text-slate-500" />
              Hủy
            </button>
          )}
        </div>
      </form>

      {/* Status / Error feedback */}
      {displayedError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{displayedError.userMessage || displayedError.message}</span>
          {showRetryButton && (
            <button
              type="button"
              onClick={handleRetry}
              disabled={actionBusy || isGenerating}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-50 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              Thử lại
            </button>
          )}
        </div>
      )}

      {state.status === COPILOT_STATUSES.CANCELLED && !displayedError && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          Yêu cầu tạo bản nháp đã được hủy.
        </div>
      )}

      {/* Editable Preview */}
      {hasSucceededArtifact && (
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Xem trước & Chỉnh sửa ({previewChannel})
            </h3>
          </div>

          {previewChannel === 'EMAIL' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="marketing-preview-subject" className="block text-xs font-bold text-slate-700 mb-1">
                  Tiêu đề email (Subject)
                </label>
                <input
                  id="marketing-preview-subject"
                  type="text"
                  value={draftFields.subject ?? ''}
                  onChange={(e) => handleFieldChange('subject', e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="marketing-preview-preheader" className="block text-xs font-bold text-slate-700 mb-1">
                  Mô tả ngắn (Preheader)
                </label>
                <input
                  id="marketing-preview-preheader"
                  type="text"
                  value={draftFields.preheader ?? ''}
                  onChange={(e) => handleFieldChange('preheader', e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="marketing-preview-body" className="block text-xs font-bold text-slate-700 mb-1">
                  Nội dung
                </label>
                <textarea
                  id="marketing-preview-body"
                  rows={6}
                  value={draftFields.bodyText ?? ''}
                  onChange={(e) => handleFieldChange('bodyText', e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 leading-relaxed focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="marketing-preview-headline" className="block text-xs font-bold text-slate-700 mb-1">
                  Tiêu đề (Headline)
                </label>
                <input
                  id="marketing-preview-headline"
                  type="text"
                  value={draftFields.headline ?? ''}
                  onChange={(e) => handleFieldChange('headline', e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="marketing-preview-body" className="block text-xs font-bold text-slate-700 mb-1">
                  Nội dung
                </label>
                <textarea
                  id="marketing-preview-body"
                  rows={6}
                  value={draftFields.bodyText ?? ''}
                  onChange={(e) => handleFieldChange('bodyText', e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 leading-relaxed focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Missing fields / Assumptions / Warnings shown separately */}
          {Array.isArray(state.missingFields) && state.missingFields.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-slate-700 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-slate-500" />
                Thông tin còn thiếu
              </p>
              <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                {[...new Set(state.missingFields.map((item) => formatMissingField(item)).filter(Boolean))].map(
                  (label, idx) => (
                    <li key={idx}>{label}</li>
                  )
                )}
              </ul>
            </div>
          )}

          {Array.isArray(state.assumptions) && state.assumptions.length > 0 && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-sky-900 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-sky-600" />
                Giả định cần kiểm tra lại
              </p>
              <ul className="list-disc list-inside text-sky-800 space-y-0.5">
                {[...new Set(state.assumptions.map((item) => formatAssumption(item)).filter(Boolean))].map(
                  (text, idx) => (
                    <li key={idx}>{text}</li>
                  )
                )}
              </ul>
            </div>
          )}

          {Array.isArray(state.warnings) && state.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Cảnh báo
              </p>
              <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                {[...new Set(state.warnings.map((item) => formatCopilotWarning(item)).filter(Boolean))].map(
                  (text, idx) => (
                    <li key={idx}>{text}</li>
                  )
                )}
              </ul>
            </div>
          )}

          {/* Actions: Copy + Disabled Send (Decision 21c) */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép
                </>
              )}
            </button>

            <button
              type="button"
              disabled
              title={MARKETING_SEND_DISABLED_TOOLTIP}
              aria-label={`Gửi (${MARKETING_SEND_DISABLED_TOOLTIP})`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-400 text-xs font-bold cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi
            </button>

            <span className="text-[11px] text-slate-400">
              {MARKETING_SEND_DISABLED_TOOLTIP}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

export default MarketingPanel;
