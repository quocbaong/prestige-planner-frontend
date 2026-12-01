/**
 * Pure state, error mapping, image-fetch reconciliation, and apply helpers for AI Banner generation.
 *
 * Keeps all logic pure (no DOM, no React, no Vite aliases) so it runs
 * identically in the browser and under `node --test`.
 */

import {
  AI_ERROR_ACTIONS,
  AI_ERROR_CODES,
  AI_QUOTA_REASONS,
  mapAiError,
} from '../../../../services/ai/aiErrors.js';
import {
  isTerminalPollError,
  resolveActionFailure,
  resolveCreateFailure,
  resolveTerminalPollGeneration,
} from '../copilotRequestState.js';

export const AI_GENERATED_LABEL = 'Ảnh do AI tạo';
export const BANNER_MAX_IMAGES = 4;
export const BANNER_EXPIRED_MESSAGE = 'Ảnh đã hết hạn, tạo lại';
export const BANNER_SAFETY_PARTIAL_WARNING =
  'Một số ảnh đã bị bộ lọc an toàn ẩn bớt (SAFETY_FILTERED).';
export const BANNER_ALL_BLOCKED_MESSAGE =
  'Không nhận được ảnh banner phù hợp (có thể tất cả ảnh đã bị bộ lọc an toàn chặn). Bạn có thể thử tạo lại.';
export const BANNER_SYSTEM_QUOTA_MESSAGE =
  'Hệ thống tạo ảnh AI đã đạt giới hạn trong ngày. Hạn mức sẽ đặt lại lúc 07:00 (giờ Việt Nam).';
export const BANNER_PARTIAL_FETCH_WARNING =
  'Một số ảnh không thể tải về. Bạn có thể chọn ảnh đã tải hoặc bấm Tải lại ảnh.';

/**
 * Extracts banner images and safety-filter flags from a SUCCEEDED generation.
 */
export function extractBannerImages(generation) {
  if (!generation || typeof generation !== 'object') {
    return {
      images: [],
      isPartial: false,
      isAllBlocked: false,
      provider: null,
      aiGenerated: true,
    };
  }

  const artifact = generation.artifact || {};
  const rawImages = Array.isArray(artifact.images) ? artifact.images : [];
  const warnings = Array.isArray(generation.warnings) ? generation.warnings : [];
  const hasSafetyWarning = warnings.some((w) => w && w.code === 'SAFETY_FILTERED');

  const isSucceeded = generation.status === 'SUCCEEDED';
  const isAllBlocked =
    (isSucceeded && rawImages.length === 0) ||
    (generation.status === 'FAILED' &&
      (generation.errorCode === 'SAFETY_FILTERED' ||
        generation.errorCode === AI_ERROR_CODES.AI_OUTPUT_INVALID));

  const isPartial =
    isSucceeded &&
    rawImages.length > 0 &&
    (rawImages.length < BANNER_MAX_IMAGES || hasSafetyWarning);

  return {
    images: rawImages,
    isPartial,
    isAllBlocked,
    provider: artifact.provider || null,
    aiGenerated: artifact.aiGenerated !== false,
  };
}

/**
 * Maps API errors or failed BANNER generations to user-facing state with reset time.
 * Always preserves the form (keepDraft: true).
 */
export function mapBannerError(errorOrGeneration) {
  if (!errorOrGeneration) return null;

  // Handle terminal generation object with FAILED / EXPIRED status
  if (
    typeof errorOrGeneration === 'object' &&
    typeof errorOrGeneration.status === 'string' &&
    (errorOrGeneration.status === 'FAILED' ||
      errorOrGeneration.status === 'EXPIRED' ||
      errorOrGeneration.status === 'SUCCEEDED')
  ) {
    const extracted = extractBannerImages(errorOrGeneration);
    if (extracted.isAllBlocked) {
      return {
        code: errorOrGeneration.errorCode || 'SAFETY_FILTERED',
        message: BANNER_ALL_BLOCKED_MESSAGE,
        resetAt: null,
        resetAtLocal: null,
        quotaReason: null,
        retryable: Boolean(errorOrGeneration.retryable),
        action: AI_ERROR_ACTIONS.RETRY,
        keepDraft: true,
      };
    }

    if (
      errorOrGeneration.status === 'EXPIRED' ||
      errorOrGeneration.errorCode === AI_ERROR_CODES.AI_ARTIFACT_EXPIRED
    ) {
      return {
        code: AI_ERROR_CODES.AI_ARTIFACT_EXPIRED,
        message: BANNER_EXPIRED_MESSAGE,
        resetAt: null,
        resetAtLocal: null,
        quotaReason: null,
        retryable: false,
        action: AI_ERROR_ACTIONS.RETRY,
        keepDraft: true,
      };
    }

    if (errorOrGeneration.status === 'FAILED') {
      if (errorOrGeneration.errorCode === AI_ERROR_CODES.AI_QUOTA_EXCEEDED) {
        return {
          code: AI_ERROR_CODES.AI_QUOTA_EXCEEDED,
          message: BANNER_SYSTEM_QUOTA_MESSAGE,
          resetAt: null,
          resetAtLocal: null,
          quotaReason: AI_QUOTA_REASONS.IMAGE_SYSTEM_QUOTA,
          retryable: Boolean(errorOrGeneration.retryable),
          action: AI_ERROR_ACTIONS.RETRY,
          keepDraft: true,
        };
      }
      const mapped = mapAiError({
        errorCode: errorOrGeneration.errorCode || AI_ERROR_CODES.UNKNOWN_ERROR,
      });
      return {
        code: mapped.code,
        message: mapped.userMessage,
        resetAt: mapped.resetAt,
        resetAtLocal: mapped.resetAtLocal,
        quotaReason: mapped.quotaReason,
        retryable: Boolean(errorOrGeneration.retryable),
        action: mapped.action,
        keepDraft: true,
      };
    }

    return null;
  }

  // Handle HTTP / AiApiError
  const mapped = mapAiError(errorOrGeneration);

  if (
    mapped.code === AI_ERROR_CODES.AI_ARTIFACT_EXPIRED ||
    mapped.httpStatus === 410
  ) {
    return {
      code: AI_ERROR_CODES.AI_ARTIFACT_EXPIRED,
      message: BANNER_EXPIRED_MESSAGE,
      resetAt: null,
      resetAtLocal: null,
      quotaReason: null,
      retryable: false,
      action: AI_ERROR_ACTIONS.RETRY,
      keepDraft: true,
    };
  }

  let message = mapped.userMessage;
  if (
    mapped.code === AI_ERROR_CODES.AI_QUOTA_EXCEEDED &&
    mapped.quotaReason === AI_QUOTA_REASONS.IMAGE_SYSTEM_QUOTA &&
    !mapped.resetAtLocal
  ) {
    message = BANNER_SYSTEM_QUOTA_MESSAGE;
  }

  return {
    code: mapped.code,
    message,
    resetAt: mapped.resetAt,
    resetAtLocal: mapped.resetAtLocal,
    quotaReason: mapped.quotaReason,
    retryable: mapped.action === AI_ERROR_ACTIONS.RETRY,
    action: mapped.action,
    keepDraft: true,
  };
}

/**
 * Pure Apply helper (AC-65, Decision 33): stores only the selected AI image
 * in CreateEventPage state without any text layer or upload/Event API calls.
 */
export function applyBannerSelection({ selectedImage }) {
  if (!selectedImage || !selectedImage.blob) {
    return null;
  }
  return {
    imageBlob: selectedImage.blob,
    imageId: selectedImage.imageId || null,
    url: selectedImage.url || null,
    provider: selectedImage.provider || null,
    aiGenerated: selectedImage.aiGenerated !== false,
  };
}

/**
 * Builds the applied-banner object for the AI-create handoff from a BANNER
 * generation and one fetched image ({ imageId, url, blob }). Provider and
 * aiGenerated come from the generation artifact when the image lacks them.
 */
export function bannerSelectionFromGeneration(generation, image) {
  if (!image || !image.blob) return null;
  const { provider, aiGenerated } = extractBannerImages(generation);
  return applyBannerSelection({
    selectedImage: {
      ...image,
      provider: image.provider ?? provider,
      aiGenerated: image.aiGenerated ?? aiGenerated,
    },
  });
}

/**
 * Wraps the selected AI image Blob in a File without re-encoding, cropping,
 * or drawing any text overlay so the exact image bytes are uploaded unchanged.
 */
export function buildBannerUploadFile(imageBlob, imageId = 'banner') {
  if (!imageBlob) return null;
  const mimeType =
    typeof imageBlob.type === 'string' && imageBlob.type ? imageBlob.type : 'image/png';
  const ext =
    mimeType === 'image/jpeg'
      ? 'jpg'
      : mimeType === 'image/webp'
      ? 'webp'
      : 'png';
  const safeId = String(imageId || 'banner').replace(/[^A-Za-z0-9._-]/g, '_');
  const fileName = `ai-banner-${safeId}.${ext}`;
  if (typeof File !== 'undefined' && typeof Blob !== 'undefined' && imageBlob instanceof Blob) {
    return new File([imageBlob], fileName, { type: mimeType });
  }
  return imageBlob;
}

/**
 * Reconciles Promise.allSettled image-fetch results against existing loaded images
 * so one failed fetch never discards images that already succeeded.
 */
export function reconcileImageFetchResults({
  expectedMetas = [],
  targetMetas = [],
  existingImages = [],
  settledResults = [],
  provider = null,
  aiGenerated = true,
} = {}) {
  const byId = new Map();
  for (const img of existingImages) {
    if (img?.imageId) {
      byId.set(img.imageId, img);
    }
  }

  const failedMetas = [];
  let firstError = null;

  for (let i = 0; i < targetMetas.length; i += 1) {
    const meta = targetMetas[i];
    const outcome = settledResults[i];
    if (outcome?.status === 'fulfilled' && outcome.value?.blob) {
      byId.set(meta.imageId, {
        ...meta,
        blob: outcome.value.blob,
        objectUrl: outcome.value.objectUrl,
        provider,
        aiGenerated,
      });
    } else {
      failedMetas.push(meta);
      if (!firstError && outcome?.status === 'rejected') {
        firstError = outcome.reason || null;
      }
    }
  }

  const orderSource = expectedMetas.length > 0 ? expectedMetas : targetMetas;
  const images = [];
  for (const meta of orderSource) {
    const loaded = byId.get(meta.imageId);
    if (loaded) {
      images.push(loaded);
    }
  }

  return {
    images,
    failedMetas,
    firstError,
  };
}

export function createInitialBannerState() {
  return {
    generation: null,
    serverAccepted: false,
    submitting: false,
    actionLoading: false,
    errorInfo: null,
    pendingCreate: null,
    pendingRetryKey: null,
    pendingCancelKey: null,
    fetchedImages: [],
    failedImageMetas: [],
    imagesLoading: false,
    isPartialImages: false,
    selectedImageId: null,
    imageFetchError: null,
  };
}

export function bannerStateReducer(state, action) {
  switch (action.type) {
    case 'CREATE_START':
      return {
        ...state,
        submitting: true,
        errorInfo: null,
        pendingCreate: action.request,
      };
    case 'CREATE_SUCCESS':
      return {
        ...state,
        submitting: false,
        pendingCreate: null,
        pendingRetryKey: null,
        pendingCancelKey: null,
        serverAccepted: true,
        generation: action.generation,
        fetchedImages: [],
        failedImageMetas: [],
        selectedImageId: null,
        isPartialImages: false,
        imageFetchError: null,
      };
    case 'CREATE_FAILURE':
      return {
        ...state,
        submitting: false,
        errorInfo: action.bannerError,
        pendingCreate: resolveCreateFailure(state.pendingCreate, action.rawError),
      };
    case 'POLL_UPDATE':
      return {
        ...state,
        errorInfo: null,
        generation: action.generation,
      };
    case 'POLL_ERROR':
      return {
        ...state,
        errorInfo: action.bannerError,
        generation: isTerminalPollError(action.rawError)
          ? resolveTerminalPollGeneration(state.generation, action.rawError)
          : state.generation,
      };
    case 'CANCEL_START':
      return {
        ...state,
        actionLoading: true,
        errorInfo: null,
        pendingCancelKey: action.entry,
      };
    case 'CANCEL_SUCCESS':
      return {
        ...state,
        actionLoading: false,
        pendingCancelKey: null,
        generation: action.generation,
      };
    case 'CANCEL_FAILURE':
      return {
        ...state,
        actionLoading: false,
        errorInfo: action.bannerError,
        pendingCancelKey: resolveActionFailure(state.pendingCancelKey, action.rawError),
      };
    case 'RETRY_START':
      return {
        ...state,
        actionLoading: true,
        errorInfo: null,
        pendingRetryKey: action.entry,
        fetchedImages: [],
        failedImageMetas: [],
        selectedImageId: null,
        isPartialImages: false,
        imageFetchError: null,
      };
    case 'RETRY_SUCCESS':
      return {
        ...state,
        actionLoading: false,
        pendingRetryKey: null,
        serverAccepted: true,
        generation: action.generation,
      };
    case 'RETRY_FAILURE':
      return {
        ...state,
        actionLoading: false,
        errorInfo: action.bannerError,
        pendingRetryKey: resolveActionFailure(state.pendingRetryKey, action.rawError),
      };
    case 'IMAGES_FETCH_START':
      return {
        ...state,
        imagesLoading: true,
        imageFetchError: null,
        isPartialImages:
          action.isPartial !== undefined ? Boolean(action.isPartial) : state.isPartialImages,
      };
    case 'IMAGES_FETCH_COMPLETE': {
      const images = Array.isArray(action.images) ? action.images : [];
      const keepSelected =
        state.selectedImageId && images.some((item) => item.imageId === state.selectedImageId);
      return {
        ...state,
        imagesLoading: false,
        fetchedImages: images,
        failedImageMetas: Array.isArray(action.failedMetas) ? action.failedMetas : [],
        imageFetchError: action.imageFetchError || null,
        selectedImageId: keepSelected ? state.selectedImageId : images[0]?.imageId || null,
      };
    }
    case 'SELECT_IMAGE':
      return {
        ...state,
        selectedImageId: action.imageId,
      };
    case 'STEP_CHANGE':
      return state;
    default:
      return state;
  }
}
