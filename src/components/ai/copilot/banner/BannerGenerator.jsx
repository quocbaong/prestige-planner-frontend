import React, { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  AlertCircle,
  RotateCcw,
  Ban,
  Image as ImageIcon,
  CheckCircle2,
  Check,
} from 'lucide-react';
import api from '@/lib/axios';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import {
  buildCreateGenerationBody,
  createAiCopilotApi,
  isHttpAbortError,
  newIdempotencyKey,
} from '@/services/ai/aiCopilotApi.js';
import { mapAiError } from '@/services/ai/aiErrors.js';
import { computeFormRevision } from '../copilotPreview.js';
import {
  canRetryCopilot,
  getOrCreateActionKey,
  isTerminalPollError,
  prepareCreateAttempt,
} from '../copilotRequestState.js';
import {
  BANNER_MISSING_TITLE_HINT,
  buildBannerBrief,
  buildBannerConstraints,
  canGenerateBanner,
} from './bannerBrief.js';
import {
  AI_GENERATED_LABEL,
  BANNER_PARTIAL_FETCH_WARNING,
  BANNER_SAFETY_PARTIAL_WARNING,
  applyBannerSelection,
  bannerStateReducer,
  createInitialBannerState,
  extractBannerImages,
  mapBannerError,
  reconcileImageFetchResults,
} from './bannerState.js';

const ACTIVE_STATUSES = new Set(['QUEUED', 'RUNNING']);

const BannerGenerator = ({
  form,
  schedules = [],
  timelines = [],
  checklistItems = [],
  appliedBanner = null,
  disabled = false,
  onApply,
}) => {
  const aiBuildEnabled = isAiBuildEnabled(import.meta.env);
  const { loading: capabilitiesLoading, states, pollingOptions } = useAiCapabilities();
  const copilotEnabled = aiBuildEnabled && states?.copilot?.enabled === true;

  const copilotApi = useMemo(
    () => createAiCopilotApi(api, { aiEnabled: aiBuildEnabled }),
    [aiBuildEnabled]
  );

  const [state, dispatch] = useReducer(bannerStateReducer, undefined, createInitialBannerState);
  const {
    generation,
    serverAccepted,
    submitting,
    actionLoading,
    errorInfo,
    pendingCreate,
    pendingRetryKey,
    pendingCancelKey,
    fetchedImages,
    failedImageMetas,
    imagesLoading,
    isPartialImages,
    selectedImageId,
    imageFetchError,
  } = state;

  const pollTimerRef = useRef(null);
  const pollAbortRef = useRef(null);
  const objectUrlsRef = useRef([]);
  const lastFetchedGenKeyRef = useRef(null);
  const fetchRunIdRef = useRef(0);

  const revokeFetchedUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  useEffect(() => () => revokeFetchedUrls(), [revokeFetchedUrls]);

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
          if (updated) {
            dispatch({ type: 'POLL_UPDATE', generation: updated });
            if (ACTIVE_STATUSES.has(updated.status)) {
              currentDelay = Math.min(maxMs, Math.round(currentDelay * 1.5));
              schedulePoll(currentDelay);
            }
          }
        } catch (err) {
          if (cancelled || isHttpAbortError(err)) return;
          const mapped = mapAiError(err);
          dispatch({
            type: 'POLL_ERROR',
            rawError: mapped,
            bannerError: mapBannerError(err),
          });
          if (isTerminalPollError(mapped)) {
            clearPolling();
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

  const fetchTargetImages = useCallback(
    async ({ targetGeneration, targetMetas, existingImages, isInitialFetch }) => {
      const extracted = extractBannerImages(targetGeneration);
      const expectedMetas = extracted.images.slice(0, 4);
      if (expectedMetas.length === 0 || targetMetas.length === 0) {
        return;
      }

      const runId = ++fetchRunIdRef.current;
      dispatch({
        type: 'IMAGES_FETCH_START',
        isPartial: isInitialFetch ? extracted.isPartial : undefined,
      });

      if (isInitialFetch) {
        revokeFetchedUrls();
      }

      const settledResults = await Promise.allSettled(
        targetMetas.map(async (imgMeta) => {
          const blob = await copilotApi.fetchGenerationImage(imgMeta.url);
          const objectUrl = URL.createObjectURL(blob);
          objectUrlsRef.current.push(objectUrl);
          return { blob, objectUrl };
        })
      );

      if (fetchRunIdRef.current !== runId) {
        return;
      }

      const { images, failedMetas, firstError } = reconcileImageFetchResults({
        expectedMetas,
        targetMetas,
        existingImages: isInitialFetch ? [] : existingImages,
        settledResults,
        provider: extracted.provider,
        aiGenerated: extracted.aiGenerated,
      });

      dispatch({
        type: 'IMAGES_FETCH_COMPLETE',
        images,
        failedMetas,
        imageFetchError: firstError ? mapBannerError(firstError) : null,
      });
    },
    [copilotApi, revokeFetchedUrls]
  );

  // Fetch authenticated image blobs whenever a BANNER generation reaches SUCCEEDED
  useEffect(() => {
    if (!generation || generation.status !== 'SUCCEEDED') {
      return;
    }

    const genKey = `${generation.id}:${generation.version ?? 0}`;
    if (lastFetchedGenKeyRef.current === genKey) {
      return;
    }

    const extracted = extractBannerImages(generation);
    if (extracted.isAllBlocked) {
      lastFetchedGenKeyRef.current = genKey;
      return;
    }

    lastFetchedGenKeyRef.current = genKey;
    const targetMetas = extracted.images.slice(0, 4);
    fetchTargetImages({
      targetGeneration: generation,
      targetMetas,
      existingImages: [],
      isInitialFetch: true,
    });
  }, [generation, fetchTargetImages]);

  if (capabilitiesLoading || !copilotEnabled) {
    return null;
  }

  const hasTitle = canGenerateBanner(form);
  const isActive = ACTIVE_STATUSES.has(generation?.status);
  const isBusy = submitting || actionLoading || isActive || imagesLoading;

  const terminalError =
    !errorInfo && generation && generation.status !== 'QUEUED' && generation.status !== 'RUNNING'
      ? mapBannerError(generation)
      : null;
  const activeError = errorInfo || terminalError;

  const hasPendingCreate = Boolean(pendingCreate);
  const showRetry =
    canRetryCopilot({
      isGenerating: isBusy,
      serverAccepted,
      generation,
      hasPendingCreate,
      errorInfo: activeError ? { ...activeError, httpStatus: activeError.httpStatus ?? null } : null,
    }) ||
    Boolean(!isBusy && activeError?.retryable && generation?.id && generation?.retryable);

  const selectedImage =
    fetchedImages.find((img) => img.imageId === selectedImageId) || fetchedImages[0] || null;
  const isSelectedApplied = Boolean(
    selectedImage && appliedBanner && appliedBanner.imageId === selectedImage.imageId
  );

  const executeCreateRequest = async (request) => {
    clearPolling();
    dispatch({ type: 'CREATE_START', request });

    try {
      const res = await copilotApi.createGeneration(request.body, request.key);
      fetchRunIdRef.current += 1;
      lastFetchedGenKeyRef.current = null;
      revokeFetchedUrls();
      dispatch({ type: 'CREATE_SUCCESS', generation: res });
    } catch (err) {
      const mappedRaw = mapAiError(err);
      dispatch({
        type: 'CREATE_FAILURE',
        rawError: mappedRaw,
        bannerError: mapBannerError(err),
      });
    }
  };

  const handleGenerate = async () => {
    if (disabled || isBusy) return;

    if (pendingCreate) {
      await executeCreateRequest(pendingCreate);
      return;
    }

    if (!hasTitle) {
      return;
    }

    const brief = buildBannerBrief(form);
    const constraints = buildBannerConstraints(form);
    const revision = computeFormRevision({ form, schedules, timelines, checklistItems });
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';

    const body = buildCreateGenerationBody({
      type: 'BANNER',
      brief,
      locale: 'vi-VN',
      timezone,
      constraints,
      formRevision: revision,
    });

    const { request } = prepareCreateAttempt({
      pendingCreate,
      nextRequest: { body, revision, snapshot: { ...form } },
      createKey: newIdempotencyKey,
    });

    await executeCreateRequest(request);
  };

  const handleCancel = async () => {
    if (!generation?.id || !serverAccepted || !ACTIVE_STATUSES.has(generation.status)) {
      return;
    }
    const { entry } = getOrCreateActionKey(
      pendingCancelKey,
      generation.id,
      generation.version,
      'cancel',
      newIdempotencyKey
    );
    dispatch({ type: 'CANCEL_START', entry });

    try {
      const cancelled = await copilotApi.cancelGeneration(
        generation.id,
        generation.version,
        entry.key
      );
      clearPolling();
      dispatch({ type: 'CANCEL_SUCCESS', generation: cancelled });
    } catch (err) {
      const mappedRaw = mapAiError(err);
      dispatch({
        type: 'CANCEL_FAILURE',
        rawError: mappedRaw,
        bannerError: mapBannerError(err),
      });
    }
  };

  const handleRetry = async () => {
    if (disabled || isBusy) return;

    if (pendingCreate) {
      await executeCreateRequest(pendingCreate);
      return;
    }

    if (!generation?.id || !generation.retryable) {
      return;
    }

    const { entry } = getOrCreateActionKey(
      pendingRetryKey,
      generation.id,
      generation.version,
      'retry',
      newIdempotencyKey
    );

    fetchRunIdRef.current += 1;
    lastFetchedGenKeyRef.current = null;
    revokeFetchedUrls();
    dispatch({ type: 'RETRY_START', entry });

    try {
      const retried = await copilotApi.retryGeneration(
        generation.id,
        generation.version,
        entry.key
      );
      dispatch({ type: 'RETRY_SUCCESS', generation: retried });
    } catch (err) {
      const mappedRaw = mapAiError(err);
      dispatch({
        type: 'RETRY_FAILURE',
        rawError: mappedRaw,
        bannerError: mapBannerError(err),
      });
    }
  };

  const handleRetryFailedImages = async () => {
    if (disabled || isBusy || !generation || generation.status !== 'SUCCEEDED') {
      return;
    }
    if (failedImageMetas.length === 0) {
      return;
    }
    await fetchTargetImages({
      targetGeneration: generation,
      targetMetas: failedImageMetas,
      existingImages: fetchedImages,
      isInitialFetch: false,
    });
  };

  const handleApplySelected = () => {
    if (disabled || !selectedImage?.blob || typeof onApply !== 'function') {
      return;
    }
    const applied = applyBannerSelection({ selectedImage });
    if (applied) {
      onApply(applied);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900">
              Tạo banner sự kiện bằng AI
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tự động tạo tối đa 4 phương án banner từ thông tin sự kiện đã nhập và chỉ tải lên khi lưu sự kiện.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isActive && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Hủy</span>
            </button>
          )}

          <button
            type="button"
            disabled={disabled || !hasTitle || isBusy}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm shadow-indigo-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {submitting || isActive ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isActive ? 'Đang tạo banner...' : 'Đang gửi...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tạo banner</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!hasTitle && (
        <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {BANNER_MISSING_TITLE_HINT}
        </p>
      )}

      {/* Active generation status */}
      {isActive && (
        <div
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-indigo-800"
        >
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
          <span>
            {generation.status === 'QUEUED'
              ? 'Yêu cầu tạo banner đang trong hàng đợi...'
              : 'AI đang vẽ 4 phương án banner cho sự kiện của bạn...'}
          </span>
        </div>
      )}

      {/* Error alert (always preserves form) */}
      {activeError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">{activeError.message}</p>
              {activeError.resetAtLocal && !activeError.message.includes(activeError.resetAtLocal) && (
                <p className="text-[11px] text-rose-700">
                  Thời gian đặt lại: {activeError.resetAtLocal}
                </p>
              )}
            </div>
          </div>
          {showRetry && (
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={handleRetry}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      )}

      {/* Partial image-fetch failure: keep loaded images & offer 'Tải lại ảnh' for the same generation */}
      {failedImageMetas.length > 0 && !imagesLoading && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">
                {imageFetchError?.message || BANNER_PARTIAL_FETCH_WARNING}
              </p>
              <p className="text-[11px] text-amber-700">
                Còn {failedImageMetas.length} ảnh chưa tải được từ phiên tạo hiện tại.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled || isBusy}
            onClick={handleRetryFailedImages}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tải lại ảnh</span>
          </button>
        </div>
      )}

      {/* Partial warning when < 4 images returned */}
      {isPartialImages && fetchedImages.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{BANNER_SAFETY_PARTIAL_WARNING}</span>
        </div>
      )}

      {/* Loading fetched image blobs */}
      {imagesLoading && (
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Đang tải các phương án ảnh...</span>
        </div>
      )}

      {/* Up to 4 AI thumbnails */}
      {fetchedImages.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
            <span>Chọn một phương án banner ({fetchedImages.length}/4)</span>
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {fetchedImages.map((img, idx) => {
              const isSelected = selectedImage?.imageId === img.imageId;
              return (
                <button
                  key={img.imageId || idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => dispatch({ type: 'SELECT_IMAGE', imageId: img.imageId })}
                  className={`group relative overflow-hidden rounded-xl border-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-sm'
                      : 'border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="aspect-video w-full bg-slate-900 overflow-hidden">
                    <img
                      src={img.objectUrl}
                      alt={`${AI_GENERATED_LABEL} ${idx + 1}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="px-2 py-1.5 bg-white flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-slate-700 truncate">
                      {AI_GENERATED_LABEL}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Direct preview of selected AI image (Decision 33: no text layer / canvas overlay) */}
      {selectedImage && (
        <div className="rounded-2xl border border-indigo-200/80 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-indigo-600" />
              <h4 className="text-xs sm:text-sm font-black text-slate-900">
                Xem trước Banner đã chọn
              </h4>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 border border-indigo-100">
              {AI_GENERATED_LABEL}
            </span>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
            <img
              src={selectedImage.objectUrl}
              alt={`${AI_GENERATED_LABEL} - Xem trước banner`}
              className="block w-full aspect-video object-cover"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Áp dụng chỉ lưu ảnh đã chọn vào biểu mẫu; ảnh gốc sẽ được tải lên khi bạn bấm Lưu sự kiện.
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={handleApplySelected}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm shadow-indigo-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSelectedApplied ? 'Đã áp dụng banner' : 'Áp dụng banner'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default BannerGenerator;
