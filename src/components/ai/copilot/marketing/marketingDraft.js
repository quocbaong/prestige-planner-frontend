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
export function buildMarketingGenerationInput({
  channel,
  brief,
  tone,
  audience,
  eventId,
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
