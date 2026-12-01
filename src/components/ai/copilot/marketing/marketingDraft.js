import { vnParts } from '../../../../lib/vnTime.js';
/**
 * Pure helpers for Organizer Copilot marketing draft generation and plain-text copy formatting.
 *
 * No React, DOM, or network dependencies so this module runs under both Vite and node --test.
 *
 * References:
 * - Business Spec §10 UC-07, §17 Marketing panel, AC-26, AC-27
 * - Implementation Plan §8.2 (Content marketing)
 * - API Contract §6, §15.4
 * - Decision 21c, Decision 23
 */

export const MARKETING_CHANNELS = Object.freeze({
  EMAIL: Object.freeze({
    id: 'EMAIL',
    type: 'MARKETING_EMAIL',
    label: 'Email',
  }),
  SOCIAL: Object.freeze({
    id: 'SOCIAL',
    type: 'MARKETING_SOCIAL',
    label: 'Mạng xã hội',
  }),
  ANNOUNCEMENT: Object.freeze({
    id: 'ANNOUNCEMENT',
    type: 'ANNOUNCEMENT',
    label: 'Thông báo sự kiện',
  }),
});

export const MARKETING_CHANNEL_LIST = Object.freeze([
  MARKETING_CHANNELS.EMAIL,
  MARKETING_CHANNELS.SOCIAL,
  MARKETING_CHANNELS.ANNOUNCEMENT,
]);

export const CHANNEL_TO_GENERATION_TYPE = Object.freeze({
  EMAIL: 'MARKETING_EMAIL',
  SOCIAL: 'MARKETING_SOCIAL',
  ANNOUNCEMENT: 'ANNOUNCEMENT',
});

export const GENERATION_TYPE_TO_CHANNEL = Object.freeze({
  MARKETING_EMAIL: 'EMAIL',
  MARKETING_SOCIAL: 'SOCIAL',
  ANNOUNCEMENT: 'ANNOUNCEMENT',
});

export const MARKETING_TONE_OPTIONS = Object.freeze([
  'Chuyên nghiệp',
  'Thân thiện, gần gũi',
  'Năng động, hào hứng',
  'Trang trọng',
]);

export const MARKETING_SEND_DISABLED_TOOLTIP =
  'Chưa hỗ trợ gửi trực tiếp — hãy sao chép nội dung';

function toPlainString(value) {
  return typeof value === 'string' ? value : '';
}

/**
 * Resolves a channel ('EMAIL' | 'SOCIAL' | 'ANNOUNCEMENT') or generation type
 * to the canonical channel key.
 */
export function resolveMarketingChannel(channelOrType) {
  if (typeof channelOrType !== 'string') return null;
  const normalized = channelOrType.trim().toUpperCase();
  if (CHANNEL_TO_GENERATION_TYPE[normalized]) {
    return normalized;
  }
  if (GENERATION_TYPE_TO_CHANNEL[normalized]) {
    return GENERATION_TYPE_TO_CHANNEL[normalized];
  }
  return null;
}

/**
 * Maps a UI marketing channel ('EMAIL' | 'SOCIAL' | 'ANNOUNCEMENT')
 * to its Contract §6 generation type.
 */
export function getGenerationTypeForChannel(channel) {
  const resolved = resolveMarketingChannel(channel);
  return resolved ? CHANNEL_TO_GENERATION_TYPE[resolved] : null;
}

/**
 * Builds the Contract §6 CreateGeneration payload for marketing content.
 * Only forwards allowlisted CopyConstraints ({ tone?, audience?, existingContent? })
 * and never attaches attendee lists or contact data (AC-26).
 */
export const EVENT_FACTS_MAX_CHARS = 6000;
// Statuses whose public event page accepts registrations, so its link can go into the copy.
export const PUBLIC_EVENT_STATUSES = Object.freeze(['PUBLISHED', 'ON_SALE', 'ONGOING']);

const CONTACT_EMAIL = /[^\s@<>()]+@[^\s@<>().]+(?:\.[^\s@<>().]+)+/g;
// Vietnamese phone numbers: 0 or +84 followed by 8-10 digits with optional spaces, dots or dashes.
const CONTACT_PHONE = /(?<![\d/])(?:\+84|\b0)(?:[\s.-]?\d){8,10}(?![\d/])/g;

/** ai-service refuses any email or phone number, so they are removed before sending. */
export function stripContactData(text) {
  if (typeof text !== 'string') return '';
  return text.replace(CONTACT_EMAIL, '').replace(CONTACT_PHONE, '').replace(/[ \t]{2,}/g, ' ').trim();
}

export function eventRegistrationUrl(event, origin) {
  const status = String(event?.status || '').toUpperCase();
  if (!event?.id || !origin || !PUBLIC_EVENT_STATUSES.includes(status)) return '';
  return `${origin}/events/${event.id}${event.slug ? `/${event.slug}` : ''}`;
}

/** Contact lines added by the page after generation; they never reach the model. */
export function buildContactBlock({ name, email, phone, website } = {}) {
  const lines = [
    ['Ban tổ chức', name],
    ['Email', email],
    ['Điện thoại', phone],
    ['Website', website],
  ]
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([label, value]) => `${label}: ${value.trim()}`);
  return lines.length > 0 ? `Thông tin liên hệ\n${lines.join('\n')}` : '';
}

/** The model may invent links; only the real registration page survives. */
export function dropUnknownLinks(draft, allowedUrl = '') {
  if (!draft) return draft;
  const keep = (url) => {
    const trail = url.match(/[.,;:!?]+$/)?.[0] || '';
    return allowedUrl && url.slice(0, url.length - trail.length) === allowedUrl ? url : trail;
  };
  const clean = (text) => {
    if (typeof text !== 'string') return text;
    return text
      .split('\n')
      .flatMap((line) => {
        const cleaned = line.replace(/https?:\/\/[^\s)>\]]+/g, keep);
        // A line that held only an invented link disappears; real blank lines stay.
        return cleaned.trim() === '' && line.trim() !== '' ? [] : [cleaned];
      })
      .join('\n');
  };
  return Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, clean(value)]));
}

export function appendContactBlock(draft, contactBlock) {
  if (!draft || !contactBlock || typeof draft.bodyText !== 'string') return draft;
  if (draft.bodyText.includes(contactBlock)) return draft;
  return { ...draft, bodyText: `${draft.bodyText.trimEnd()}\n\n${contactBlock}` };
}

const PLACEHOLDER_USER_NAMES = new Set([
  'Prestige Events JSC',
  'Đối Tác Cung Cấp Vendor',
  'Quản Trị Viên Hệ Thống',
  'Khách Hàng Tham Gia',
]);

/**
 * Resolves the organizer display name for marketing facts and contact blocks,
 * ignoring the fallback placeholder names that AuthContext.sanitizeUser assigns.
 */
export function resolveOrganizerName(user, event) {
  const candidates = [
    user?.companyName,
    user?.businessName,
    event?.organizerName,
    user?.fullName,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (trimmed && !PLACEHOLDER_USER_NAMES.has(trimmed)) {
      return trimmed;
    }
  }
  return '';
}

// Event facts read in Vietnam time whatever timezone the browser is in.
export function formatVnFactTime(value) {
  const p = value ? vnParts(value) : null;
  return p ? `${p.hour}:${p.minute} ngày ${p.day}/${p.month}/${p.year}` : '';
}

export function formatVnClockTime(value) {
  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{2}:\d{2})(?::\d{2})?$/);
    if (m) return m[1];
  }
  const p = value ? vnParts(value) : null;
  return p ? `${p.hour}:${p.minute}` : '';
}

/**
 * Plain-text facts of the organizer's saved event, sent as constraints.existingContent so the
 * marketing copy names the real event, time and place instead of asking for them.
 */
export function buildEventFacts(event, schedules = [], { registrationUrl = '', organizerName = '' } = {}) {
  if (!event) return '';
  const lines = [];
  const add = (label, value) => {
    const text = typeof value === 'string' ? value.trim() : value;
    if (text !== undefined && text !== null && text !== '') lines.push(`${label}: ${text}`);
  };
  add('Tên sự kiện', event.title);
  add('Ban tổ chức', organizerName);
  const start = formatVnFactTime(event.startDate);
  const end = formatVnFactTime(event.endDate);
  add('Thời gian', start && end ? `từ ${start} đến ${end}` : start);
  add('Hình thức', event.isOnline
    ? `Trực tuyến${event.onlinePlatform ? ` (${event.onlinePlatform})` : ''}`
    : 'Trực tiếp');
  if (!event.isOnline) {
    add('Địa điểm', [event.venue, event.address, event.city].filter(Boolean).join(', '));
  }
  if (Number(event.maxAttendees) > 0) add('Số chỗ', `tối đa ${event.maxAttendees} người`);
  add('Hạn đăng ký', formatVnFactTime(event.registrationDeadline));
  add('Trang đăng ký', registrationUrl);
  add('Mô tả', stripContactData(event.description));
  const agenda = (Array.isArray(schedules) ? schedules : [])
    .filter((item) => item && typeof item.title === 'string' && item.title.trim())
    .map((item) => {
      const from = formatVnClockTime(item.startTime);
      const to = formatVnClockTime(item.endTime);
      const time = from && to ? `${from}–${to} ` : from ? `${from} ` : '';
      const speaker = typeof item.speaker === 'string' && item.speaker.trim()
        ? ` (Diễn giả: ${item.speaker.trim()})` : '';
      return `- ${time}${item.title.trim()}${speaker}`;
    });
  if (agenda.length > 0) lines.push(`Lịch trình:\n${agenda.join('\n')}`);
  return lines.join('\n').slice(0, EVENT_FACTS_MAX_CHARS);
}

export function buildMarketingGenerationInput({
  channel,
  brief,
  tone,
  audience,
  eventId,
  eventFacts,
  locale = 'vi-VN',
  timezone,
} = {}) {
  const type = getGenerationTypeForChannel(channel);
  if (!type) {
    throw new Error(`Unsupported marketing channel: ${String(channel)}`);
  }

  const constraints = {};
  if (typeof tone === 'string' && tone.trim().length > 0) {
    constraints.tone = tone.trim();
  }
  if (typeof audience === 'string' && audience.trim().length > 0) {
    constraints.audience = audience.trim();
  }
  if (typeof eventFacts === 'string' && eventFacts.trim().length > 0) {
    constraints.existingContent = eventFacts.trim();
  }

  const input = {
    type,
    brief: typeof brief === 'string' ? brief.trim() : '',
    locale,
    constraints,
  };

  if (typeof timezone === 'string' && timezone.trim().length > 0) {
    input.timezone = timezone.trim();
  }

  if (eventId !== undefined && eventId !== null && String(eventId).trim().length > 0) {
    input.eventId = String(eventId).trim();
  }

  return input;
}

/**
 * Creates editable plain-text preview fields from a SUCCEEDED generation artifact.
 */
export function createEditableDraftFromArtifact(channelOrType, artifact) {
  const channel = resolveMarketingChannel(channelOrType);
  if (channel === 'EMAIL') {
    return {
      subject: toPlainString(artifact?.subject),
      preheader: toPlainString(artifact?.preheader),
      bodyText: toPlainString(artifact?.bodyText),
    };
  }

  return {
    headline: toPlainString(artifact?.headline),
    bodyText: toPlainString(artifact?.bodyText),
  };
}

/**
 * Formats edited preview fields into plain text for clipboard copy.
 * Output reflects only the edited fields and never claims the content was sent.
 */
export function formatMarketingCopyText(channelOrType, fields = {}) {
  const channel = resolveMarketingChannel(channelOrType);
  if (!channel || !fields || typeof fields !== 'object') {
    return '';
  }

  if (channel === 'EMAIL') {
    const subject = toPlainString(fields.subject).trim();
    const preheader = toPlainString(fields.preheader).trim();
    const bodyText = toPlainString(fields.bodyText).trim();

    const headerLines = [];
    if (subject) {
      headerLines.push(`Tiêu đề: ${subject}`);
    }
    if (preheader) {
      headerLines.push(`Mô tả ngắn: ${preheader}`);
    }

    const sections = [];
    if (headerLines.length > 0) {
      sections.push(headerLines.join('\n'));
    }
    if (bodyText) {
      sections.push(bodyText);
    }

    return sections.join('\n\n');
  }

  const headline = toPlainString(fields.headline).trim();
  const bodyText = toPlainString(fields.bodyText).trim();

  const sections = [];
  if (headline) {
    sections.push(headline);
  }
  if (bodyText) {
    sections.push(bodyText);
  }

  return sections.join('\n\n');
}

const MARKETING_WARNING_LABELS = Object.freeze({
  SAFETY_FILTERED: 'Một phần nội dung đã được bộ lọc an toàn điều chỉnh hoặc lược bỏ.',
  SCHEDULE_OVERLAP: 'Có các mục lịch trình trùng khung giờ.',
});

/**
 * Formats a GenerationWarning object (Contract §6) or string into plain text for safe React rendering.
 */
export function formatMarketingWarning(warning) {
  if (typeof warning === 'string') {
    return warning.trim();
  }
  if (!warning || typeof warning !== 'object') {
    return warning == null ? '' : String(warning);
  }
  const code = typeof warning.code === 'string' ? warning.code.trim() : '';
  if (code && MARKETING_WARNING_LABELS[code]) {
    if (
      code === 'SCHEDULE_OVERLAP' &&
      Array.isArray(warning.clientItemIds) &&
      warning.clientItemIds.length > 0
    ) {
      return `${MARKETING_WARNING_LABELS[code]} (${warning.clientItemIds.join(', ')})`;
    }
    return MARKETING_WARNING_LABELS[code];
  }
  if (typeof warning.message === 'string' && warning.message.trim()) {
    return warning.message.trim();
  }
  if (code) {
    return code;
  }
  return JSON.stringify(warning);
}
