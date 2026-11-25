/**
 * Pure validation and allowlisted deep-link mapping for AI chat resource cards.
 *
 * Enforces API Contract §2 (ResourceCard), §10 (deep-link map), Business Spec §20.2,
 * and Owner Decisions 18a, 19d, 19e:
 * - Only EVENT | ORDER | TICKET types and EVENT_DETAILS | MY_TICKETS | ORDER_DETAILS routeKeys.
 * - routeParams values must match ^[A-Za-z0-9-]{1,64}$; never arbitrary URLs.
 * - title <= 255 characters; at most 10 cards.
 * - No QR, ticket code, or payment link fields ever preserved or rendered.
 *
 * No '@/' or React/browser-only imports so this module works under both Vite and node --test.
 */

export const CARD_TYPES = Object.freeze(['EVENT', 'ORDER', 'TICKET']);
export const CARD_ROUTE_KEYS = Object.freeze(['EVENT_DETAILS', 'MY_TICKETS', 'ORDER_DETAILS']);
export const MAX_RESOURCE_CARDS = 10;
export const MAX_CARD_TITLE_LENGTH = 255;
export const ROUTE_PARAM_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

const CARD_TYPE_SET = new Set(CARD_TYPES);
const CARD_ROUTE_KEY_SET = new Set(CARD_ROUTE_KEYS);

const REQUIRED_ROUTE_PARAMS = Object.freeze({
  EVENT_DETAILS: ['eventId'],
  MY_TICKETS: ['registrationId'],
  ORDER_DETAILS: ['registrationId'],
});

const ALLOWED_ROUTE_PARAMS = Object.freeze({
  EVENT_DETAILS: ['eventId'],
  MY_TICKETS: ['registrationId', 'ticketId'],
  ORDER_DETAILS: ['registrationId'],
});

function isValidRouteParamValue(value) {
  return typeof value === 'string' && ROUTE_PARAM_PATTERN.test(value);
}

function sanitizeRouteParams(routeKey, rawParams) {
  if (!rawParams || typeof rawParams !== 'object' || Array.isArray(rawParams)) {
    return null;
  }

  for (const [, value] of Object.entries(rawParams)) {
    if (value !== undefined && !isValidRouteParamValue(value)) {
      return null;
    }
  }

  const requiredKeys = REQUIRED_ROUTE_PARAMS[routeKey];
  if (!requiredKeys) return null;

  for (const key of requiredKeys) {
    if (!isValidRouteParamValue(rawParams[key])) {
      return null;
    }
  }

  const allowedKeys = ALLOWED_ROUTE_PARAMS[routeKey];
  const cleanParams = {};
  for (const key of allowedKeys) {
    if (rawParams[key] !== undefined) {
      cleanParams[key] = rawParams[key];
    }
  }

  return cleanParams;
}

/**
 * Validates and normalizes an array of server-built resource cards.
 * Drops invalid cards, unknown routeKeys, URL-like params, and trims to <= 10 cards.
 */
export function validateCards(cards) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return [];
  }

  const valid = [];
  for (const raw of cards) {
    if (valid.length >= MAX_RESOURCE_CARDS) {
      break;
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      continue;
    }

    const { type, resourceId, title, status, asOf, routeKey, routeParams } = raw;

    if (!CARD_TYPE_SET.has(type)) {
      continue;
    }
    if (!CARD_ROUTE_KEY_SET.has(routeKey)) {
      continue;
    }
    if (typeof title !== 'string' || title.trim().length === 0 || title.length > MAX_CARD_TITLE_LENGTH) {
      continue;
    }
    if (typeof status !== 'string' || status.trim().length === 0) {
      continue;
    }
    if (typeof resourceId !== 'string' || resourceId.trim().length === 0) {
      continue;
    }

    const cleanParams = sanitizeRouteParams(routeKey, routeParams);
    if (!cleanParams) {
      continue;
    }

    valid.push({
      type,
      resourceId,
      title,
      status,
      asOf: typeof asOf === 'string' && asOf.trim().length > 0 ? asOf : null,
      routeKey,
      routeParams: cleanParams,
    });
  }

  return valid;
}

/**
 * Maps a validated ResourceCard to an allowlisted internal frontend route.
 * Returns null if the card or its routeKey/routeParams are invalid.
 */
export function toRoute(card) {
  if (!card || typeof card !== 'object') {
    return null;
  }

  const { routeKey, routeParams } = card;
  if (!CARD_ROUTE_KEY_SET.has(routeKey)) {
    return null;
  }

  const cleanParams = sanitizeRouteParams(routeKey, routeParams);
  if (!cleanParams) {
    return null;
  }

  switch (routeKey) {
    case 'EVENT_DETAILS':
      return `/attendee/events/${cleanParams.eventId}`;
    case 'MY_TICKETS': {
      const base = `/attendee/tickets?registrationId=${cleanParams.registrationId}`;
      return cleanParams.ticketId ? `${base}&ticketId=${cleanParams.ticketId}` : base;
    }
    case 'ORDER_DETAILS':
      return `/attendee/orders/${cleanParams.registrationId}`;
    default:
      return null;
  }
}

const KIND_LABELS = Object.freeze({ EVENT: 'Sự kiện', ORDER: 'Đơn hàng', TICKET: 'Vé' });

// Owner status codes (event/order/ticket services). PENDING means different things per kind.
const STATUS_LABELS = Object.freeze({
  EVENT: {
    DRAFT: 'Bản nháp', PUBLISHED: 'Đã công bố', ON_SALE: 'Đang mở bán', SOLD_OUT: 'Hết vé',
    ONGOING: 'Đang diễn ra', COMPLETED: 'Đã kết thúc', CANCELLED: 'Đã huỷ',
  },
  ORDER: {
    PENDING: 'Chờ thanh toán', CONFIRMED: 'Đã xác nhận', CANCELLED: 'Đã huỷ',
    REFUNDED: 'Đã hoàn tiền',
  },
  TICKET: {
    PENDING: 'Chờ xác nhận', ACTIVE: 'Còn hiệu lực', USED: 'Đã sử dụng', CANCELLED: 'Đã huỷ',
    REFUNDED: 'Đã hoàn tiền',
  },
});

/** Display labels for a card: what it is, and its status in Vietnamese (unknown codes kept). */
export function cardLabels(card) {
  const type = card?.type;
  const status = card?.status;
  return {
    kind: KIND_LABELS[type] || type,
    status: STATUS_LABELS[type]?.[status] || status,
  };
}

/**
 * Formats card.asOf ISO timestamp in vi-VN locale for display after "Cập nhật lúc".
 */
export function formatCardAsOf(asOf) {
  if (!asOf || typeof asOf !== 'string') {
    return '';
  }
  const date = new Date(asOf);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Turns the Markdown subset the AI answer may use into tags, on text that is ALREADY HTML-escaped.
 * Markers never span lines and never start on a third "*", so a masked email such as
 * "c***@example.test" stays literal. Mobile's answerSegments follows the same rules.
 */
export function answerMarkup(escaped) {
  return String(escaped)
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/(^|[^*])\*\*(?!\*)([^*\n]+)\*\*(?!\*)/gm, '$1<strong>$2</strong>')
    .replace(/(^|[^*])\*(?![*\s])([^*\n]+)\*(?!\*)/gm, '$1<em>$2</em>');
}

