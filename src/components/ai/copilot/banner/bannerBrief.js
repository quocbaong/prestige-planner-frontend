import { VN_TIMEZONE, vnWallTimeToMs } from '../../../../lib/vnTime.js';
/**
 * Pure helper to build BANNER generation brief and constraints from CreateEventPage form state.
 *
 * Decision 30a: There is NO prompt/brief input for banners. The brief is built
 * automatically from existing Event form fields and trimmed to 8,000 chars.
 * Constraints only use fields from the BANNER allowlist:
 * audience, eventFormat, city, tone, existingContent (string).
 */

export const BANNER_BRIEF_MAX_CHARS = 8000;
export const BANNER_IMAGE_PROMPT_MAX_CHARS = 500;
export const BANNER_MISSING_TITLE_HINT = 'Nhập tên sự kiện trước';

const CATEGORY_LABELS = Object.freeze({
  MUSIC: 'Âm nhạc',
  TECH: 'Công nghệ',
  FOOD: 'Ẩm thực',
  ART: 'Nghệ thuật',
  BUSINESS: 'Doanh nghiệp',
  SPORTS: 'Thể thao',
  EDUCATION: 'Giáo dục',
  ENTERTAINMENT: 'Giải trí',
  OTHER: 'Khác',
});

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function formatBriefDate(value) {
  const raw = cleanText(value);
  if (!raw) return '';
  const ms = vnWallTimeToMs(raw);
  if (ms === null) return raw;
  const parsed = new Date(ms);
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: VN_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toISOString();
  }
}

export function canGenerateBanner(form) {
  return cleanText(form?.title).length > 0;
}

/**
 * Banner-only runs have no AI draft yet: keep the organizer's whole brief as the description
 * so the banner sees every fact (dates, venue, audience), not just a 100-char title.
 */
export function bannerFormFromBrief(form = {}, brief = '') {
  const text = cleanText(brief);
  const next = { ...(form || {}) };
  if (!cleanText(next.title)) next.title = text.slice(0, 100) || 'Sự kiện';
  if (!cleanText(next.description) && text) next.description = text;
  return next;
}

export function buildBannerBrief(form = {}, imagePrompt = '') {
  const title = cleanText(form?.title);
  if (!title) {
    return '';
  }

  const parts = [`Tên sự kiện: ${title}`];

  const category = cleanText(form?.category).toUpperCase();
  if (category) {
    const categoryLabel = CATEGORY_LABELS[category] || category;
    parts.push(`Hạng mục: ${categoryLabel}`);
  }

  const eventFormat = cleanText(form?.eventFormat).toUpperCase();
  if (eventFormat === 'ONLINE') {
    parts.push('Hình thức: Trực tuyến (Online)');
    const platform = cleanText(form?.onlinePlatform);
    if (platform) {
      parts.push(`Nền tảng: ${platform}`);
    }
  } else if (eventFormat === 'OFFLINE') {
    parts.push('Hình thức: Trực tiếp (Offline)');
    const venue = cleanText(form?.venue);
    const city = cleanText(form?.city);
    if (venue && city) {
      parts.push(`Địa điểm: ${venue}, ${city}`);
    } else if (venue) {
      parts.push(`Địa điểm: ${venue}`);
    } else if (city) {
      parts.push(`Thành phố: ${city}`);
    }
  }

  const startFormatted = formatBriefDate(form?.startDate);
  const endFormatted = formatBriefDate(form?.endDate);
  if (startFormatted && endFormatted) {
    parts.push(`Thời gian: ${startFormatted} - ${endFormatted}`);
  } else if (startFormatted) {
    parts.push(`Thời gian bắt đầu: ${startFormatted}`);
  }

  const maxAttendees = parseInt(form?.maxAttendees, 10);
  if (Number.isInteger(maxAttendees) && maxAttendees > 0) {
    parts.push(`Quy mô dự kiến: ${maxAttendees} người tham dự`);
  }

  const description = cleanText(form?.description);
  if (description) {
    parts.push(`Mô tả: ${description}`);
  }

  const trimmedPrompt = cleanText(imagePrompt).slice(0, BANNER_IMAGE_PROMPT_MAX_CHARS);
  if (trimmedPrompt) {
    const promptLine = `Yêu cầu hình ảnh: ${trimmedPrompt}`;
    const maxBodyLen = Math.max(0, BANNER_BRIEF_MAX_CHARS - promptLine.length - 1);
    const body = parts.join('\n').slice(0, maxBodyLen).trimEnd();
    return body ? `${body}\n${promptLine}` : promptLine;
  }

  return parts.join('\n').slice(0, BANNER_BRIEF_MAX_CHARS).trim();
}

export function buildBannerConstraints(form = {}) {
  const constraints = {};

  const eventFormat = cleanText(form?.eventFormat).toUpperCase();
  if (eventFormat === 'ONLINE' || eventFormat === 'OFFLINE') {
    constraints.eventFormat = eventFormat;
  }

  if (eventFormat !== 'ONLINE') {
    const city = cleanText(form?.city);
    if (city) {
      constraints.city = city;
    }
  }

  const existingParts = [cleanText(form?.title), cleanText(form?.description)].filter(Boolean);
  if (existingParts.length > 0) {
    constraints.existingContent = existingParts.join('\n\n').slice(0, BANNER_BRIEF_MAX_CHARS);
  }

  return Object.keys(constraints).length > 0 ? constraints : undefined;
}
