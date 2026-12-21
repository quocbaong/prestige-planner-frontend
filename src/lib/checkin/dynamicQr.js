const MIN_REFRESH_DELAY_MS = 1000;
// Ask again just after the step ends, never before: the server cannot issue the next code early, and the
// scanner still accepts the previous one for the first 10 s of the new step, so a slightly late swap is safe.
export const AFTER_EXPIRY_MARGIN_MS = 1000;
export const REFRESH_JITTER_MAX_MS = 3500;
export const STALE_QR_GRACE_MS = 8000;
export const NETWORK_RETRY_DELAY_MS = 5000;

function formatHourMinute(value) {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function nextRefreshDelayMs(response, nowMs = Date.now(), random = Math.random) {
  let remainingMs = null;

  // ttlSeconds is measured on the server clock, so it is immune to a skewed device clock; expiresAt is not.
  if (typeof response?.ttlSeconds === 'number' && Number.isFinite(response.ttlSeconds)) {
    remainingMs = response.ttlSeconds * 1000;
  } else if (response?.expiresAt != null) {
    const expiresMs =
      typeof response.expiresAt === 'number'
        ? response.expiresAt
        : Date.parse(response.expiresAt);
    if (Number.isFinite(expiresMs)) {
      remainingMs = expiresMs - nowMs;
    }
  }

  if (remainingMs === null || !Number.isFinite(remainingMs) || remainingMs <= 0) {
    return MIN_REFRESH_DELAY_MS;
  }
  const unit = Math.min(1, Math.max(0, Number(random?.() ?? 0) || 0));
  const jitterMs = Math.round(unit * REFRESH_JITTER_MAX_MS);
  return Math.max(MIN_REFRESH_DELAY_MS, Math.round(remainingMs + AFTER_EXPIRY_MARGIN_MS + jitterMs));
}

export function resolveLocalExpiresAtMs(response, nowMs = Date.now()) {
  if (typeof response?.ttlSeconds === 'number' && Number.isFinite(response.ttlSeconds) && response.ttlSeconds > 0) {
    return nowMs + response.ttlSeconds * 1000;
  }
  if (response?.expiresAt == null) return null;
  const expiresMs = typeof response.expiresAt === 'number' ? response.expiresAt : Date.parse(response.expiresAt);
  return Number.isFinite(expiresMs) ? expiresMs : null;
}

export function isQrStale(expiresAt, nowMs = Date.now(), graceMs = STALE_QR_GRACE_MS) {
  const expiresMs = typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt ?? '');
  return Number.isFinite(expiresMs) && nowMs >= expiresMs + graceMs;
}

export function getSecondsRemaining(expiresAt, nowMs = Date.now()) {
  if (expiresAt == null) return 0;
  const expiresMs =
    typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
}

export function mapQrError(err) {
  const status = err?.apiError?.status ?? err?.response?.status ?? err?.status ?? 0;
  const code =
    err?.apiError?.code ??
    err?.response?.data?.code ??
    err?.response?.data?.errorCode ??
    err?.code ??
    '';

  if (
    !err ||
    status === 0 ||
    status === 429 ||
    code === 'GATEWAY_RATE_LIMITED' ||
    code === 'ERR_NETWORK' ||
    code === 'ECONNABORTED' ||
    status >= 500
  ) {
    return { kind: 'NETWORK' };
  }

  if (code === 'TICKET_TRANSFERRED') {
    return { kind: 'TRANSFERRED' };
  }

  if (code === 'TICKET_ALREADY_CHECKED_IN') {
    const checkedInAt =
      err?.apiError?.checkedInAt ??
      err?.apiError?.details?.checkedInAt ??
      err?.response?.data?.checkedInAt ??
      err?.response?.data?.details?.checkedInAt ??
      err?.checkedInAt ??
      null;
    return checkedInAt
      ? { kind: 'CHECKED_IN', checkedInAt }
      : { kind: 'CHECKED_IN' };
  }

  if (code === 'TICKET_ACCESS_DENIED' || status === 403) {
    return { kind: 'FORBIDDEN' };
  }

  return { kind: 'INVALID' };
}

export function formatCheckedIn(checkedInAt) {
  const hhmm = formatHourMinute(checkedInAt);
  return hhmm ? `Đã check-in lúc ${hhmm}` : 'Đã check-in';
}

export function formatTransferLocked(lockedFrom) {
  const hhmm = formatHourMinute(lockedFrom);
  return hhmm
    ? `Đã khoá chuyển nhượng từ ${hhmm}`
    : 'Đã khoá chuyển nhượng';
}

export function getTransferErrorMessage(
  err,
  fallback = 'Không thể thực hiện thao tác chuyển nhượng. Vui lòng thử lại.'
) {
  const code =
    err?.apiError?.code ??
    err?.response?.data?.code ??
    err?.response?.data?.errorCode ??
    err?.code ??
    '';

  if (code === 'TRANSFER_LOCKED') {
    const lockedFrom =
      err?.apiError?.lockedFrom ??
      err?.apiError?.details?.lockedFrom ??
      err?.response?.data?.lockedFrom ??
      err?.response?.data?.details?.lockedFrom ??
      err?.lockedFrom ??
      null;
    return formatTransferLocked(lockedFrom);
  }

  return (
    err?.apiError?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}
