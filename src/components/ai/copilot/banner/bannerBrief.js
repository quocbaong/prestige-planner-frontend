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

export function formatBannerVenue(venue, city) {
  const place = cleanText(venue);
  const region = cleanText(city);
  const key = value => value.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[^a-z0-9]/g, '')
    .replace(/(?:thanhpho|tp)?(?:hochiminh|hcm)$/, 'hcm');
  if (!region || (key(region) && key(place).endsWith(key(region)))) return place;
  return [place, region].filter(Boolean).join(', ');
}

function formatBriefDate(value) {
  const raw = cleanText(value);
  if (!raw) return '';
  const ms = vnWallTimeToMs(raw);
  if (ms === null) return raw;
  const parsed = new Date(ms);
  try {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: VN_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(parsed);
    const fields = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return `${fields.hour}:${fields.minute} ${fields.day}/${fields.month}/${fields.year}`;
  } catch {
    return parsed.toISOString();
  }
}

export function canGenerateBanner(form) {
  return cleanText(form?.title).length > 0;
}

// Stop at event logistics, not arbitrary commas or numbers in a title (AI 2027, Web 3.0).
const TITLE_BOUNDARIES = [
  /[\r\n;]|\.\s+|[!?]\s+(?=\p{Lu})/u,
  /[\s,|](?:diễn ra|kéo dài|được tổ chức|tổ chức (?:tại|lúc|vào)|vào ngày|với quy mô|quy mô|sức chứa|số lượng|địa điểm|thời gian|giá vé|bắt đầu|khai mạc|khởi tranh|khởi chạy|phát trực tiếp|(?:trực tuyến|online) (?:qua|trên)|(?:qua|trên) (?:zoom|google meet|microsoft teams))(?=[\s:]|$)/iu,
  /(?:^|[\s,|])(?:vào\s+)?(?:ngày|lúc|vào|on|at)\s+\d/iu,
  /[\s,|](?:(?:vào|từ|lúc|ngày|from)\s+)*(?:\d{1,2}:\d{2}|\d{1,2}\s*(?:h(?:\d{2})?|giờ|am|pm)(?![\p{L}\d])|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2})/iu,
  /[\s,|](?:(?:dành cho|cho|với|dự kiến|thu hút)\s+)?(?:(?:khoảng|hơn|gần|tối đa)\s+)?\d[\d.,]*\s*(?:người|sinh viên|học sinh|học viên|khách|đại biểu|vận động viên|đội|thí sinh|vé|chỗ)(?=[\s,.;:]|$)/iu,
];

function standaloneTitle(text, venue) {
  const named = text.match(/(?:^|\n)[ \t]*(?:tên(?: sự kiện| chương trình| workshop| chính thức)?|event title|event name|title)[ \t]*:[ \t]*([^\r\n]+)/iu);
  const source = cleanText(named?.[1] || text);
  // A quoted name can belong to any event genre. Ignore quotations in later prose.
  const quoted = source.match(/["“«]([^"”»\n]+)["”»]/u);
  const prefix = quoted && source.slice(0, quoted.index);
  if (quoted && !/\s+tại\s+/iu.test(prefix) && !TITLE_BOUNDARIES.some(pattern => pattern.test(prefix))) {
    return cleanText(quoted[1]);
  }
  const opening = named ? source : source
    .replace(/^(?:(?:tôi|mình|chúng tôi|bên mình)\s+)?(?:(?:muốn|cần|dự định|dự kiến|sẽ|hãy)\s+)?(?:tổ chức|tạo banner cho|tạo(?=\s+(?:một|1)\s))\s+(?:(?:một|1)\s+)?/iu, '')
    .replace(/^[^,;.\n]+?\s+(?:mang tên|có tên là|tên là)\s+/iu, '');
  let end = opening.length;
  for (const pattern of TITLE_BOUNDARIES) {
    const index = opening.search(pattern);
    if (index >= 0) end = Math.min(end, index);
  }
  if (!named) {
    const location = opening.search(/\s+tại\s+/iu);
    if (location > 0) end = Math.min(end, location);
  }
  // A standalone venue after a comma can precede every date and time in the brief.
  if (cleanText(venue)) {
    const index = opening.toLowerCase().indexOf(venue.trim().toLowerCase());
    if (index > 0 && /[,|–—-]\s*$/u.test(opening.slice(0, index))) end = Math.min(end, index);
  }
  const title = opening.slice(0, end).replace(/[\s,.:|–—-]+$/u, '').trim();
  return opening === source || named ? title : title.charAt(0).toUpperCase() + title.slice(1);
}

// Some briefs list a physical venue as a separate field without a "tại" prefix.
function standaloneVenue(text) {
  return text.match(/[,;|]\s*((?:hội trường|phòng|nhà hát|sân vận động|trung tâm hội nghị|nhà thi đấu|sân khấu|quảng trường|công viên|khách sạn|bảo tàng|nhà văn hóa|nhà văn hoá|trung tâm triển lãm)\s+[^,;|\n]+?)(?=[,;|\n]|\.?$)/iu)?.[1]?.trim();
}

function explicitStartClock(text) {
  const time = text.match(/(?:^|\s)(?:vào\s+)?lúc\s+([01]?\d|2[0-3])(?:h|:)([0-5]\d)?(?=\s+ngày\s+\d)/iu);
  return time ? time[1].padStart(2, '0') + ':' + (time[2] || '00') : '';
}

// Preserve the complete brief as context even when only a short headline is displayed.
export function bannerFormFromBrief(form = {}, brief = '', preview = {}) {
  const text = cleanText(brief);
  const next = { ...(form || {}) };
  if (!cleanText(next.title)) {
    if (!next.venue && !preview.venue && !next.eventFormat && !preview.eventFormat) {
      const venue = standaloneVenue(text);
      if (venue) {
        next.venue = venue;
        next.eventFormat = 'OFFLINE';
      }
    }
    const title = standaloneTitle(text, next.venue || preview.venue);
    next.title = title && title.length <= 300 ? title : 'Sự kiện';
  }
  for (const key of ['eventFormat', 'venue', 'city', 'startDate', 'endDate']) {
    if (!cleanText(next[key]) && cleanText(preview[key])) next[key] = preview[key];
  }
  if (!next.startDate && preview.day) {
    const clock = preview.startClock || explicitStartClock(text);
    if (clock) next.startDate = preview.day + 'T' + clock;
  }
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
      parts.push(`Địa điểm: ${formatBannerVenue(venue, city)}`);
    } else if (venue) {
      parts.push(`Địa điểm: ${venue}`);
    } else if (city) {
      parts.push(`Thành phố: ${city}`);
    }
  }

  const startFormatted = formatBriefDate(form?.startDate);
  const endFormatted = formatBriefDate(form?.endDate);
  if (startFormatted && endFormatted) {
    const [startTime, date] = startFormatted.split(' ');
    const [endTime, endDate] = endFormatted.split(' ');
    parts.push(date && date === endDate
      ? `Thời gian: ${date} · ${startTime}–${endTime}`
      : `Thời gian: ${startFormatted} - ${endFormatted}`);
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
