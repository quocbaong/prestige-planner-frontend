import { attendeeEventPath } from '../../../lib/eventPath.js';

/**
 * Masks an email address as `<firstChar>***@<domain>` (e.g. `b***@gmail.com`).
 * Returns null if the value is not a valid email string.
 */
export function maskEmail(email) {
  if (typeof email !== 'string') return null;
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return null;
  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);
  if (!domainPart.includes('.')) return null;
  return `${localPart[0]}***@${domainPart}`;
}

/**
 * Returns true when an API error represents missing or unauthorized access (403/404),
 * which must collapse into a single generic not-found state without existence leaks.
 */
export function isNotFoundOrderError(error) {
  const status = Number(
    error?.response?.status ?? error?.apiError?.status ?? error?.status ?? 0
  );
  return status === 403 || status === 404;
}

export function formatOrderAmount(amount, currency = 'VND') {
  if (amount === null || amount === undefined || amount === '') return '--';
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) return '--';
  const safeCurrency = typeof currency === 'string' && currency.trim() ? currency.trim() : 'VND';
  try {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: safeCurrency,
    }).format(numeric);
  } catch {
    return `${new Intl.NumberFormat('vi-VN').format(numeric)} ${safeCurrency}`;
  }
}

export function formatOrderDateTime(dateValue) {
  if (!dateValue) return '--';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '--';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time} - ${day}`;
}

function buildTicketTransferViewModel(ticket, buyerEmailNormalized) {
  if (!ticket || typeof ticket !== 'object') {
    return {
      isTransferred: false,
      recipientName: null,
      recipientEmailMasked: null,
      transferredAt: null,
    };
  }

  const holderEmail = typeof ticket.holderEmail === 'string' ? ticket.holderEmail.trim() : '';
  const holderDiffersFromBuyer = Boolean(
    holderEmail &&
      buyerEmailNormalized &&
      holderEmail.toLowerCase() !== buyerEmailNormalized
  );

  const hasExplicitTransfer = Boolean(
    ticket.transferredAt ||
      ticket.recipientEmailMasked ||
      ticket.recipientName ||
      holderDiffersFromBuyer
  );

  if (!hasExplicitTransfer) {
    return {
      isTransferred: false,
      recipientName: null,
      recipientEmailMasked: null,
      transferredAt: null,
    };
  }

  const recipientName =
    (typeof ticket.recipientName === 'string' && ticket.recipientName.trim()) ||
    (typeof ticket.holderName === 'string' && ticket.holderName.trim()) ||
    null;

  const recipientEmailMasked =
    (typeof ticket.recipientEmailMasked === 'string' && ticket.recipientEmailMasked.trim()) ||
    maskEmail(holderEmail) ||
    null;

  return {
    isTransferred: true,
    recipientName,
    recipientEmailMasked,
    transferredAt: ticket.transferredAt || null,
  };
}

/**
 * Builds the view model for AttendeeOrderDetailPage from an owner-checked registration DTO.
 * Keeps owner statuses verbatim and never exposes QR payloads, ticket codes, or payment links.
 */
export function buildOrderDetailViewModel(registration) {
  if (!registration || typeof registration !== 'object' || !registration.id) {
    return null;
  }

  const eventObj = registration.event && typeof registration.event === 'object' ? registration.event : {};
  const eventId = registration.eventId ?? eventObj.id ?? null;
  const eventSlug = registration.eventSlug ?? eventObj.slug ?? null;
  const eventTitle = registration.eventTitle ?? eventObj.title ?? 'Sự kiện Prestige Planner';
  const eventStartDate =
    registration.eventStartDate ?? eventObj.startDate ?? eventObj.startTime ?? null;
  const eventEndDate =
    registration.eventEndDate ?? eventObj.endDate ?? eventObj.endTime ?? null;
  const eventVenue = registration.eventVenue ?? registration.venue ?? eventObj.venue ?? null;

  const buyerEmailNormalized = (
    registration.attendeeEmail ||
    registration.userEmail ||
    ''
  )
    .toLowerCase()
    .trim();

  const rawTickets = Array.isArray(registration.tickets) ? registration.tickets : [];
  const tickets = rawTickets.map((ticket, index) => ({
    id: ticket?.id ?? `ticket-${index}`,
    ticketTypeName:
      ticket?.ticketTypeName ||
      ticket?.typeName ||
      registration.ticketTypeName ||
      'Vé tham dự',
    status: typeof ticket?.status === 'string' ? ticket.status : '',
    seatNumber: ticket?.seatNumber || null,
    checkedInAt: ticket?.checkedInAt || null,
    transfer: buildTicketTransferViewModel(ticket, buyerEmailNormalized),
  }));

  const currency = registration.currency || 'VND';
  const quantity =
    registration.quantity !== undefined && registration.quantity !== null
      ? Number(registration.quantity)
      : tickets.length;

  return {
    id: String(registration.id),
    orderNumber: registration.orderNumber || String(registration.id),
    status: typeof registration.status === 'string' ? registration.status : '',
    event: {
      id: eventId ? String(eventId) : null,
      title: eventTitle,
      startDate: eventStartDate,
      endDate: eventEndDate,
      venue: eventVenue,
      path: eventId ? attendeeEventPath({ id: eventId, slug: eventSlug }) : null,
    },
    amounts: {
      totalAmount: registration.totalAmount ?? null,
      discountAmount: registration.discountAmount ?? null,
      finalAmount: registration.finalAmount ?? registration.totalAmount ?? null,
      currency,
      quantity: Number.isNaN(quantity) ? 0 : quantity,
    },
    timestamps: {
      createdAt: registration.createdAt || null,
      confirmedAt: registration.confirmedAt || null,
      cancelledAt: registration.cancelledAt || null,
    },
    tickets,
    ticketsPath: `/attendee/tickets?registrationId=${encodeURIComponent(String(registration.id))}`,
  };
}
