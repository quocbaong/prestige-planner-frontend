export const BOOKING_STATUS = {
  REQUESTED: {
    label: 'Chờ tiếp nhận',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  ACCEPTED: {
    label: 'Vendor đã tiếp nhận – chờ đặt cọc',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-500',
  },
  CONFIRMED: {
    label: 'Đã cọc',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  IN_PROGRESS: {
    label: 'Đang thực hiện',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
  },
  COMPLETED: {
    label: 'Chờ nghiệm thu',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500',
  },
  WORK_ACCEPTED: {
    label: 'Đã nghiệm thu',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  DISPUTED: {
    label: 'Đang khiếu nại',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền cọc',
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    dot: 'bg-teal-500',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
  },
};

const FALLBACK_STATUS = {
  label: 'Không xác định',
  badge: 'bg-slate-100 text-slate-600 border-slate-200',
  dot: 'bg-slate-400',
};

const CANCELLABLE_STATUSES = new Set([
  'REQUESTED',
  'ACCEPTED',
  'CONFIRMED',
  'IN_PROGRESS',
]);

/**
 * Resolve display label and badge styles for a booking object or status string.
 */
export function getBookingStatusMeta(bookingOrStatus) {
  const isObj = bookingOrStatus && typeof bookingOrStatus === 'object';
  const status = isObj ? bookingOrStatus.status : bookingOrStatus;
  const base = BOOKING_STATUS[status] || {
    ...FALLBACK_STATUS,
    label: status || FALLBACK_STATUS.label,
  };

  if (status === 'WORK_ACCEPTED' && isObj && bookingOrStatus.autoAccepted) {
    return { ...base, label: 'Tự động nghiệm thu' };
  }

  if (status === 'CANCELLED' && isObj && bookingOrStatus.cancelledBy === 'SYSTEM') {
    return { ...base, label: 'Hết hạn (chưa đặt cọc)' };
  }

  return base;
}

/**
 * Compute remaining time until the acceptance deadline.
 * @returns {{ expired: boolean, hours: number, minutes: number }}
 */
export function acceptanceRemaining(deadlineIso, nowMs = Date.now()) {
  if (!deadlineIso) {
    return { expired: true, hours: 0, minutes: 0 };
  }
  const deadlineMs = typeof deadlineIso === 'number' ? deadlineIso : Date.parse(deadlineIso);
  if (Number.isNaN(deadlineMs)) {
    return { expired: true, hours: 0, minutes: 0 };
  }
  const diffMs = deadlineMs - nowMs;
  if (diffMs <= 0) {
    return { expired: true, hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  return {
    expired: false,
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

/**
 * A booking can only be cancelled before its event starts while in an active pre-completion status.
 */
export function canCancel(booking, nowMs = Date.now()) {
  if (!booking || !CANCELLABLE_STATUSES.has(booking.status) || !booking.eventStartAt) {
    return false;
  }
  const startMs = typeof booking.eventStartAt === 'number'
    ? booking.eventStartAt
    : Date.parse(booking.eventStartAt);
  if (Number.isNaN(startMs)) {
    return false;
  }
  return startMs > nowMs;
}

/**
 * True when a booking has an unpaid shortfall balance.
 */
export function hasOpenShortfall(booking) {
  if (!booking) return false;
  return Number(booking.shortfallAmount) > 0 && !booking.shortfallPaidAt;
}

const DEPOSIT_PAID_STATUSES = new Set([
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'WORK_ACCEPTED',
  'DISPUTED',
  'REFUNDED',
]);

/**
 * True only when the booking deposit has actually been paid.
 */
export function isDepositPaid(booking) {
  if (!booking) return false;
  if (booking.depositPaidAt) return true;
  const status = typeof booking.status === 'string' ? booking.status.toUpperCase() : '';
  return DEPOSIT_PAID_STATUSES.has(status);
}

const VN_DATETIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Format an ISO timestamp in Vietnam time (UTC+7) as "HH:mm DD/MM/YYYY".
 * Non-date strings (e.g. "Theo thỏa thuận") are preserved as-is.
 */
export function formatBookingDateTime(value, fallback = '') {
  if (!value) return fallback;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return String(value);
  }
  const parts = VN_DATETIME_FORMATTER.formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${pick('hour')}:${pick('minute')} ${pick('day')}/${pick('month')}/${pick('year')}`;
}

function formatCompactDecimal(num) {
  return Number(num.toFixed(2)).toString();
}

/**
 * Format a chart y-axis currency tick using a unit chosen by magnitude (đ / k / M)
 * so small amounts never collapse to repeated "0M" labels.
 */
export function formatChartAxisAmount(value, maxValue = value) {
  const num = Number(value) || 0;
  const scale = Math.max(Math.abs(Number(maxValue) || 0), Math.abs(num));

  if (scale < 1000) {
    return `${Math.round(num).toLocaleString('vi-VN')} đ`;
  }
  if (num === 0) {
    return '0';
  }
  if (scale < 1_000_000) {
    return `${formatCompactDecimal(num / 1000)}k`;
  }
  return `${formatCompactDecimal(num / 1_000_000)}M`;
}

/**
 * Normalize booking payment kind query param to 'deposit' | 'shortfall'.
 */
export function normalizeBookingPaymentKind(kind) {
  return String(kind || '').toLowerCase() === 'shortfall' ? 'shortfall' : 'deposit';
}

/**
 * Build the in-app organizer booking checkout route.
 */
export function buildBookingCheckoutPath(bookingId, kind = 'deposit') {
  const normalizedKind = normalizeBookingPaymentKind(kind);
  return `/organizer/services/bookings/${encodeURIComponent(String(bookingId || ''))}/pay?kind=${normalizedKind}`;
}

/**
 * True when the booking has completed payment for the requested kind ('deposit' | 'shortfall').
 */
export function isBookingPaymentCompleted(booking, kind = 'deposit') {
  if (!booking) return false;
  if (normalizeBookingPaymentKind(kind) === 'shortfall') {
    return Boolean(booking.shortfallPaidAt);
  }
  return Boolean(booking.depositPaidAt);
}

/**
 * Compute remaining countdown seconds from an epoch-seconds `expiredAt` value.
 */
export function computeRemainingSeconds(expiredAtEpochSec, nowMs = Date.now(), fallbackSeconds = 30 * 60) {
  const parsed = Number(expiredAtEpochSec);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.max(0, Math.floor(parsed - nowMs / 1000));
  }
  return Math.max(0, Math.floor(Number(fallbackSeconds) || 0));
}

/**
 * Format remaining seconds as MM:SS.
 */
export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
