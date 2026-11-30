export const BANNER_DAILY_LIMIT_KEY = 'banner.dailyGenerationsPerOrganizer';
export const BANNER_DAILY_LIMIT_MIN = 1;
export const BANNER_DAILY_LIMIT_MAX = 10;

export function validateBannerDailyLimit(rawValue) {
  const trimmed = String(rawValue ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Số lượt tạo banner mỗi Organizer/ngày phải là số nguyên từ 1 đến 10.',
    };
  }

  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < BANNER_DAILY_LIMIT_MIN ||
    parsed > BANNER_DAILY_LIMIT_MAX
  ) {
    return {
      valid: false,
      value: null,
      error: 'Số lượt tạo banner mỗi Organizer/ngày phải là số nguyên từ 1 đến 10.',
    };
  }

  return { valid: true, value: parsed, error: '' };
}

export function shouldSaveAiSetting({ isAdmin, aiSettingUnavailable }) {
  return Boolean(isAdmin) && !aiSettingUnavailable;
}

export function extractBannerDailyLimit(response) {
  const items = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response)
      ? response
      : [];
  const match = items.find((item) => item?.settingKey === BANNER_DAILY_LIMIT_KEY);
  return match?.settingValue ?? '';
}

export function isTransientNetworkError(err) {
  if (!err) return false;
  const status = err?.response?.status ?? err?.apiError?.status ?? err?.status ?? 0;
  if (status === 0) return true;
  return err?.code === 'ECONNABORTED' || err?.code === 'ERR_NETWORK';
}

export function generateIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ai-settings-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function saveAiSettingWithKey({
  value,
  pendingState = null,
  saveAi,
  getAi,
  createKey = generateIdempotencyKey,
}) {
  const normalizedValue = String(value);
  const reuseExisting =
    Boolean(pendingState?.key) && pendingState?.value === normalizedValue;
  const idempotencyKey = reuseExisting ? pendingState.key : createKey();

  try {
    await saveAi(normalizedValue, idempotencyKey);
    const refreshed = getAi ? await getAi() : null;
    return {
      ok: true,
      idempotencyKey,
      nextPendingState: null,
      refreshed,
    };
  } catch (err) {
    const keepKeyForRetry = isTransientNetworkError(err);
    return {
      ok: false,
      idempotencyKey,
      nextPendingState: keepKeyForRetry
        ? { key: idempotencyKey, value: normalizedValue }
        : null,
      error: err,
    };
  }
}
