const pad2 = (value) => String(value).padStart(2, '0');

export function formatCheckinTime(checkedInAt) {
  if (checkedInAt == null || checkedInAt === '') return '--:--';
  const date = checkedInAt instanceof Date ? checkedInAt : new Date(checkedInAt);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const dd = pad2(date.getDate());
  const mo = pad2(date.getMonth() + 1);
  return `${hh}:${mm} ${dd}/${mo}`;
}

export function resolveTicketCheckinStatus(ticketStatus, eventEndDate, now = new Date()) {
  if (ticketStatus === 'USED') {
    return 'Đã Check-in';
  }
  if (ticketStatus === 'ACTIVE') {
    if (eventEndDate) {
      const endMs = eventEndDate instanceof Date ? eventEndDate.getTime() : Date.parse(eventEndDate);
      const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
      if (Number.isFinite(endMs) && Number.isFinite(nowMs) && nowMs > endMs) {
        return 'Vắng mặt';
      }
    }
    return 'Chưa Check-in';
  }
  if (ticketStatus === 'CANCELLED' || ticketStatus === 'REVOKED') {
    return 'Đã huỷ';
  }
  return 'Chưa Check-in';
}

function toInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'KH';
  return parts
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function buildAttendeeRows(registrations = [], ticketRows = [], options = {}) {
  if (!Array.isArray(registrations) || !Array.isArray(ticketRows)) {
    return [];
  }

  const confirmedById = new Map();
  for (const reg of registrations) {
    if (!reg || reg.id == null) continue;
    if (reg.status !== 'CONFIRMED') continue;
    confirmedById.set(String(reg.id), reg);
  }

  const event = options.event || null;
  const eventId = options.eventId ?? event?.id ?? null;
  const eventTitle = options.eventTitle ?? event?.title ?? event?.name ?? '';
  const eventEndDate = options.endDate ?? event?.endDate ?? null;
  const eventCancelled = event?.status === 'CANCELLED';
  const now = options.now ?? new Date();

  const rows = [];
  for (const ticket of ticketRows) {
    if (!ticket || ticket.registrationId == null) continue;
    const reg = confirmedById.get(String(ticket.registrationId));
    if (!reg) continue;

    const buyerName = reg.attendeeName?.trim() || 'Khách mời ẩn danh';
    const buyerEmail = reg.attendeeEmail?.trim() || '';
    const holderName = ticket.holderName?.trim() || '';
    const holderEmail = ticket.holderEmail?.trim() || '';
    const displayName = holderName || buyerName;
    const displayEmail = holderEmail || buyerEmail;
    // Cancelling an event leaves its tickets ACTIVE on the server today, so a cancelled event's unused
    // tickets are shown as cancelled here instead of "not checked in" or "absent".
    const status = eventCancelled && ticket.status !== 'USED'
      ? 'Đã huỷ'
      : resolveTicketCheckinStatus(ticket.status, eventEndDate, now);
    const time = status === 'Đã Check-in' ? formatCheckinTime(ticket.checkedInAt) : '--:--';

    rows.push({
      id: `ticket-${ticket.id}`,
      realId: ticket.id,
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode || '',
      registrationId: reg.id,
      eventId: eventId ?? reg.eventId ?? null,
      event: eventTitle,
      name: displayName,
      email: displayEmail,
      buyerName,
      buyerEmail,
      holderName,
      holderEmail,
      ticketType: ticket.ticketTypeName?.trim() || 'Vé tham dự',
      seatKey: ticket.seatKey?.trim() || '',
      seatLabel: ticket.seatLabel?.trim() || '',
      ticketStatus: ticket.status || 'ACTIVE',
      status,
      time,
      checkedInAt: ticket.checkedInAt || null,
      createdAt: reg.createdAt || null,
      initials: toInitials(displayName),
      avatar: null,
      type: 'ticket',
    });
  }

  return rows;
}

export function applyCheckedInEvent(rows, payload) {
  if (!Array.isArray(rows) || !payload?.ticketId) {
    return Array.isArray(rows) ? rows : [];
  }

  const targetTicketId = String(payload.ticketId);
  const targetEventId = payload.eventId != null ? String(payload.eventId) : null;
  const checkedInAt = payload.checkedInAt || new Date().toISOString();
  const formattedTime = formatCheckinTime(checkedInAt);

  let changed = false;
  const next = rows.map((row) => {
    if (!row || String(row.ticketId) !== targetTicketId) {
      return row;
    }
    if (targetEventId && row.eventId != null && String(row.eventId) !== targetEventId) {
      return row;
    }
    changed = true;
    return {
      ...row,
      ticketStatus: 'USED',
      status: 'Đã Check-in',
      checkedInAt,
      time: formattedTime,
    };
  });

  return changed ? next : rows;
}

const toNonNegativeInt = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

export function sumTicketMetrics(metricsList = []) {
  const totals = {
    soldTickets: 0,
    activeTickets: 0,
    checkedInTickets: 0,
    cancelledTickets: 0,
    checkinRate: 0,
  };

  if (!Array.isArray(metricsList)) return totals;

  for (const m of metricsList) {
    if (!m) continue;
    totals.soldTickets += toNonNegativeInt(m.soldTickets);
    totals.activeTickets += toNonNegativeInt(m.activeTickets);
    totals.checkedInTickets += toNonNegativeInt(m.checkedInTickets);
    totals.cancelledTickets += toNonNegativeInt(m.cancelledTickets);
  }

  totals.checkinRate = totals.soldTickets > 0
    ? Math.round((totals.checkedInTickets * 10000) / totals.soldTickets) / 100
    : 0;

  return totals;
}

/**
 * Metrics of one event as the attendee page should count them: for a cancelled event the tickets the
 * server still reports as active are counted as cancelled, matching how its rows are shown.
 */
export function metricsForEvent(event, metrics) {
  if (!metrics) return null;
  if (event?.status !== 'CANCELLED') return metrics;
  const active = toNonNegativeInt(metrics.activeTickets);
  return {
    ...metrics,
    activeTickets: 0,
    cancelledTickets: toNonNegativeInt(metrics.cancelledTickets) + active,
  };
}

/** Draft events cannot have registrations, so the attendee page does not query them. */
export function eventCanHaveAttendees(event) {
  return Boolean(event) && event.status !== 'DRAFT';
}

const RATE_LIMIT_FALLBACK_WAIT_MS = 5000;
const RATE_LIMIT_MAX_WAIT_MS = 30000;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs a request and, when the gateway answers 429, waits for its Retry-After (capped) and tries once more.
 * Any other failure, or a second 429, is thrown so the caller can say the data is incomplete.
 */
export async function withRateLimitRetry(request, { sleep = defaultSleep, maxWaitMs = RATE_LIMIT_MAX_WAIT_MS } = {}) {
  try {
    return await request();
  } catch (err) {
    const status = err?.response?.status ?? err?.apiError?.status;
    if (status !== 429) throw err;
    const retryAfterSec = Number(err?.response?.headers?.['retry-after']);
    const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
      ? Math.min(maxWaitMs, retryAfterSec * 1000)
      : RATE_LIMIT_FALLBACK_WAIT_MS;
    await sleep(waitMs);
    return request();
  }
}
