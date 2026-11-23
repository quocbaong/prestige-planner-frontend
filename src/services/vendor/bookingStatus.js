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
