import { draftTickets } from './eventFacts.js';
import { toVnWallTime, vnParts, vnWallTimeToIso, vnWallTimeToMs } from '../../../lib/vnTime.js';
import {
  EVENT_FACTS_MAX_CHARS,
  formatVnClockTime,
  formatVnFactTime,
  stripContactData,
} from './marketing/marketingDraft.js';
/**
 * Pure preview, validation, form-revision hashing, and merge helpers for Organizer Copilot.
 *
 * Keeps all logic pure (no DOM, no Vite aliases, no network calls) so it runs
 * identically in the browser and under `node --test`.
 *
 * References:
 * - Business Spec §9 (UC-06), AC-21, AC-23
 * - API Contract §6 (CreateGeneration, Artifact schemas, formRevision, missingFields)
 * - Decision 22i (SCHEDULE_OVERLAP is a warning, not an error)
 */

export const COPILOT_FORM_TYPES = Object.freeze([
  'EVENT_DRAFT',
  'DESCRIPTION',
  'SCHEDULE',
  'TIMELINE',
  'CHECKLIST',
]);

export const EVENT_TITLE_MAX_LENGTH = 100;
export const GENERIC_MISSING_MESSAGE = 'Một số thông tin còn thiếu';

export const FIELD_LABELS = Object.freeze({
  title: 'Tên sự kiện',
  description: 'Mô tả chi tiết',
  shortDesc: 'Mô tả ngắn',
  category: 'Hạng mục',
  tags: 'Thẻ (Tags)',
  eventFormat: 'Hình thức tổ chức',
  venue: 'Địa điểm',
  address: 'Địa chỉ',
  city: 'Thành phố',
  onlinePlatform: 'Nền tảng trực tuyến',
  meetingUrl: 'Đường dẫn tham gia',
  startDate: 'Thời gian bắt đầu',
  endDate: 'Thời gian kết thúc',
  registrationDeadline: 'Hạn đăng ký',
  maxAttendees: 'Số người tham gia tối đa',
  timezone: 'Múi giờ',
});

const ITEM_FIELD_LABELS = Object.freeze({
  title: 'tiêu đề',
  description: 'mô tả',
  startTime: 'giờ bắt đầu',
  endTime: 'giờ kết thúc',
  dueAt: 'hạn hoàn thành',
  dueDate: 'hạn hoàn thành',
  speaker: 'diễn giả',
  location: 'phòng/khu vực',
  category: 'nhóm công việc',
  assigneeSuggestion: 'người phụ trách',
  assignee: 'người phụ trách',
  note: 'ghi chú',
});

export const MISSING_FIELD_ALLOWLIST = Object.freeze([
  'title',
  'description',
  'category',
  'eventFormat',
  'venue',
  'address',
  'city',
  'startDate',
  'endDate',
  'registrationDeadline',
  'maxAttendees',
]);

export const MISSING_FIELD_LABELS = Object.freeze({
  title: 'Tên sự kiện',
  description: 'Mô tả chi tiết',
  category: 'Hạng mục',
  eventFormat: 'Hình thức tổ chức',
  venue: 'Địa điểm',
  address: 'Địa chỉ',
  city: 'Thành phố',
  startDate: 'Thời gian bắt đầu',
  endDate: 'Thời gian kết thúc',
  registrationDeadline: 'Hạn đăng ký',
  maxAttendees: 'Số người tham gia tối đa',
});

const FIELD_ORDER = Object.freeze([
  'title',
  'description',
  'category',
  'eventFormat',
  'venue',
  'address',
  'city',
  'startDate',
  'endDate',
  'registrationDeadline',
]);

const TECHNICAL_PATTERNS = [
  /[A-Za-z_]\w*\[[^\]]+\]/,
  /\b[a-z][A-Za-z0-9_]+\.[a-z][A-Za-z0-9_]+\b/,
  /\bUTC\b/i,
  /\bRFC\s*3339\b/i,
  /\bISO\s*8601\b/i,
  /\bresourceRef\b/i,
  /\bclientItemId\b/i,
  /\bformRevision\b/i,
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/,
  /^[A-Z][A-Z0-9_]{2,}$/,
  /^[a-z]+[A-Z][A-Za-z0-9]*$/,
  /^[a-z]+_[a-z0-9_]+$/,
];

/**
 * Returns true if text looks like a technical path, format spec, internal identifier, or CJK leak.
 */
export function isTechnicalString(value) {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return TECHNICAL_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function getItemTitle(entry) {
  const title = entry?.item?.title ?? entry?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : '';
}

function findItemTitleById(items, clientItemId) {
  if (!Array.isArray(items) || !clientItemId) return '';
  const match = items.find(
    (entry) =>
      entry?.clientItemId === clientItemId || entry?.item?.clientItemId === clientItemId
  );
  return getItemTitle(match);
}

/**
 * Translates a raw missingFields entry into user-facing Vietnamese,
 * falling back to GENERIC_MISSING_MESSAGE if it still looks technical.
 */
export function formatMissingField(raw, items = []) {
  const text =
    typeof raw === 'string'
      ? raw.trim()
      : raw && typeof raw === 'object' && typeof raw.field === 'string'
      ? raw.field.trim()
      : '';
  if (!text) return '';

  const topKey = text.startsWith('artifact.') ? text.slice('artifact.'.length) : text;
  if (Object.prototype.hasOwnProperty.call(FIELD_LABELS, topKey)) {
    return FIELD_LABELS[topKey];
  }

  const byIdMatch = text.match(
    /^(?:artifact\.)?items\[clientItemId=['"]?([^'"\]]+)['"]?\](?:\.([A-Za-z0-9_]+))?$/
  );
  if (byIdMatch) {
    const [, itemId, subField] = byIdMatch;
    const itemTitle = findItemTitleById(items, itemId);
    if (subField) {
      const subLabel = ITEM_FIELD_LABELS[subField];
      if (!subLabel) return GENERIC_MISSING_MESSAGE;
      return itemTitle ? `Mục '${itemTitle}': ${subLabel}` : `Mục trong danh sách: ${subLabel}`;
    }
    return itemTitle ? `Mục '${itemTitle}'` : GENERIC_MISSING_MESSAGE;
  }

  const byIdxMatch = text.match(/^(?:artifact\.)?items\[(\d+)\](?:\.([A-Za-z0-9_]+))?$/);
  if (byIdxMatch) {
    const idx = Number(byIdxMatch[1]);
    const subField = byIdxMatch[2];
    const itemTitle = Array.isArray(items) ? getItemTitle(items[idx]) : '';
    if (subField) {
      const subLabel = ITEM_FIELD_LABELS[subField];
      if (!subLabel) return GENERIC_MISSING_MESSAGE;
      return itemTitle ? `Mục '${itemTitle}': ${subLabel}` : `Mục #${idx + 1}: ${subLabel}`;
    }
    return itemTitle ? `Mục '${itemTitle}'` : GENERIC_MISSING_MESSAGE;
  }

  return isTechnicalString(text) ? GENERIC_MISSING_MESSAGE : text;
}

/**
 * Formats an assumption string for display; hides technical leaks behind GENERIC_MISSING_MESSAGE.
 */
export function formatAssumption(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  return isTechnicalString(text) ? GENERIC_MISSING_MESSAGE : text;
}

/**
 * Formats a Copilot warning object or string into user-facing Vietnamese,
 * mapping schedule item IDs to item titles and hiding technical strings.
 */
export function formatCopilotWarning(warning, items = []) {
  if (warning && typeof warning === 'object') {
    const code = typeof warning.code === 'string' ? warning.code.trim() : '';
    if (code === 'SCHEDULE_OVERLAP') {
      const titles = (Array.isArray(warning.clientItemIds) ? warning.clientItemIds : [])
        .map((id) => findItemTitleById(items, typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean);
      const suffix = titles.length > 0 ? ` (${titles.join(', ')})` : '';
      return `Có các mục lịch trình trùng khung giờ${suffix}. Nếu sự kiện có nhiều phòng song song, bạn vẫn có thể áp dụng và lưu bình thường.`;
    }
    if (code === 'SAFETY_FILTERED') {
      return 'Một phần nội dung đã được bộ lọc an toàn điều chỉnh hoặc lược bỏ.';
    }
    const rawMsg =
      typeof warning.message === 'string' && warning.message.trim()
        ? warning.message.trim()
        : code;
    if (!rawMsg) return GENERIC_MISSING_MESSAGE;
    return isTechnicalString(rawMsg) ? GENERIC_MISSING_MESSAGE : rawMsg;
  }

  if (typeof warning === 'string') {
    const trimmed = warning.trim();
    if (!trimmed) return '';
    return isTechnicalString(trimmed) ? GENERIC_MISSING_MESSAGE : trimmed;
  }

  return warning == null ? '' : GENERIC_MISSING_MESSAGE;
}

const QUALIFIER_SUFFIX =
  /^(?:cụ thể|chi tiết|tổ chức|chính xác|đầy đủ|rõ ràng|dự kiến|sự kiện)$/;

/**
 * Deduplicates display messages (exact case/whitespace-insensitive).
 * When `mergeQualifiedPrefix` is true (for missingFields), also merges a shorter label
 * into a longer one when the longer entry starts with it followed by a qualifier word
 * (e.g. "Địa điểm" -> "Địa điểm cụ thể"), without merging unrelated meanings like
 * "Địa chỉ" vs "Địa chỉ email liên hệ".
 */
export function dedupeDisplayMessages(messages = [], { mergeQualifiedPrefix = false } = {}) {
  if (!Array.isArray(messages)) return [];
  const unique = [];
  const seenNorm = new Set();
  for (const raw of messages) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const norm = trimmed.replace(/\s+/g, ' ').toLowerCase();
    if (seenNorm.has(norm)) continue;
    seenNorm.add(norm);
    unique.push({ text: trimmed, norm });
  }
  if (!mergeQualifiedPrefix) {
    return unique.map((entry) => entry.text);
  }
  return unique
    .filter(
      (entry, idx) =>
        !unique.some((other, otherIdx) => {
          if (otherIdx === idx || !other.norm.startsWith(`${entry.norm} `)) return false;
          const tail = other.norm.slice(entry.norm.length + 1).trim();
          return QUALIFIER_SUFFIX.test(tail);
        })
    )
    .map((entry) => entry.text);
}

/**
 * Maps an allowlisted missingFields code to its Vietnamese label.
 * Returns null for any non-allowlisted code, prose, or items[...] path.
 */
export function mapMissingFieldCode(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const key = trimmed.startsWith('artifact.') ? trimmed.slice('artifact.'.length) : trimmed;
  return Object.prototype.hasOwnProperty.call(MISSING_FIELD_LABELS, key)
    ? MISSING_FIELD_LABELS[key]
    : null;
}

/**
 * Maps and deduplicates allowlisted missingFields codes to Vietnamese labels,
 * ignoring unknown codes, prose, and items[...] paths.
 */
export function formatAllowlistedMissingFields(missingFields = []) {
  if (!Array.isArray(missingFields)) return [];
  return dedupeDisplayMessages(
    missingFields.map((code) => mapMissingFieldCode(code)).filter(Boolean)
  );
}

/**
 * Deduplicates suggestions across one or more parts (case/whitespace-insensitive),
 * preserving first-seen order and dropping empty or technical strings.
 */
export function dedupeSuggestions(suggestionsList = []) {
  if (!Array.isArray(suggestionsList)) return [];
  const flat = [];
  for (const entry of suggestionsList) {
    if (Array.isArray(entry)) {
      flat.push(...entry);
    } else if (typeof entry === 'string') {
      flat.push(entry);
    }
  }
  return dedupeDisplayMessages(
    flat.filter((s) => typeof s === 'string' && s.trim() && !isTechnicalString(s))
  );
}

/**
 * Deduplicates assumptions across one or more parts (case/whitespace-insensitive),
 * formatting each entry and dropping empty strings.
 */
export function dedupeAssumptions(assumptionsList = [], { filterVagueTime = false } = {}) {
  if (!Array.isArray(assumptionsList)) return [];
  const flat = [];
  for (const entry of assumptionsList) {
    if (Array.isArray(entry)) {
      flat.push(...entry);
    } else if (typeof entry === 'string') {
      flat.push(entry);
    }
  }
  return dedupeDisplayMessages(
    flat
      .filter((a) => typeof a === 'string' && a.trim() && !(filterVagueTime && isVagueTimeAssumption(a)))
      .map((a) => formatAssumption(a))
  );
}

const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Parses a local HH:MM clock string into minutes since midnight, or null if invalid.
 */
export function parseClockMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(CLOCK_TIME_PATTERN);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Extracts YYYY-MM-DD in Asia/Ho_Chi_Minh from a date-only, datetime-local, or ISO string.
 */
export function extractVnDatePart(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parts = vnParts(trimmed);
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : '';
}

/**
 * Anchors an HH:MM local VN clock string onto a date (YYYY-MM-DD, datetime-local, or ISO)
 * and returns the resulting ISO timestamp, or null when either input is invalid.
 */
export function anchorClockToVnIso(dateValue, clockValue, dayOffset = 0) {
  if (parseClockMinutes(clockValue) === null) return null;
  const ymd = addDaysToYmd(extractVnDatePart(dateValue), normalizeDayOffset(dayOffset));
  if (!ymd) return null;
  return vnWallTimeToIso(`${ymd}T${clockValue.trim()}`) ?? null;
}

/** SCHEDULE item day index (0 = first event day); anything invalid means the first day. */
export function normalizeDayOffset(value) {
  return Number.isInteger(value) && value >= 0 && value <= 29 ? value : 0;
}

/** Adds whole calendar days to a YYYY-MM-DD string (pure date math, no timezone involved). */
export function addDaysToYmd(ymd, days = 0) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  if (!days) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Resolves a SCHEDULE item's startClock/endClock and startTime/endTime.
 * Uses startTime/endTime when present; otherwise anchors startClock/endClock onto anchorDate.
 */
export function resolveScheduleItemTimes(item, anchorDate = '') {
  const rawStartClock =
    typeof item?.startClock === 'string' && parseClockMinutes(item.startClock) !== null
      ? item.startClock.trim()
      : '';
  const rawEndClock =
    typeof item?.endClock === 'string' && parseClockMinutes(item.endClock) !== null
      ? item.endClock.trim()
      : '';

  const hasStartTime = parseDateMs(item?.startTime) !== null;
  const hasEndTime = parseDateMs(item?.endTime) !== null;

  const startClock = rawStartClock || (hasStartTime ? formatVnClockTime(item.startTime) : '');
  const endClock = rawEndClock || (hasEndTime ? formatVnClockTime(item.endTime) : '');
  const dayOffset = normalizeDayOffset(item?.dayOffset);

  if (hasStartTime && hasEndTime) {
    return {
      startTime: item.startTime,
      endTime: item.endTime,
      startClock,
      endClock,
      dayOffset,
      anchored: true,
    };
  }

  const anchoredStart = startClock ? anchorClockToVnIso(anchorDate, startClock, dayOffset) : null;
  const anchoredEnd = endClock ? anchorClockToVnIso(anchorDate, endClock, dayOffset) : null;
  if (anchoredStart && anchoredEnd) {
    return {
      startTime: anchoredStart,
      endTime: anchoredEnd,
      startClock,
      endClock,
      dayOffset,
      anchored: true,
    };
  }

  return {
    startTime: null,
    endTime: null,
    startClock,
    endClock,
    dayOffset,
    anchored: false,
  };
}

/**
 * Formats a schedule item's clock range as "HH:MM–HH:MM" (or single clock if only one exists).
 */
export function formatScheduleClockRange(item, { multiDay = false } = {}) {
  const { startClock, endClock, dayOffset } = resolveScheduleItemTimes(item);
  const range = startClock && endClock ? `${startClock}–${endClock}` : startClock || endClock || '';
  if (!range) return '';
  return multiDay || dayOffset > 0 ? `Ngày ${dayOffset + 1} · ${range}` : range;
}

/** True when the SCHEDULE items fall on more than one event day. */
export function scheduleSpansDays(items = []) {
  if (!Array.isArray(items)) return false;
  const days = new Set();
  for (const item of items) {
    const ymd = extractVnDatePart(item?.startTime || '');
    days.add(ymd || `offset-${normalizeDayOffset(item?.dayOffset)}`);
    if (days.size > 1) return true;
  }
  return false;
}

/**
 * Day label for one schedule item inside a list: "" for single-day lists, "DD/MM" once the
 * item has a real date, otherwise "Ngày N" from dayOffset.
 */
export function formatScheduleDayLabel(item, items = [], showDate = false) {
  const offset = normalizeDayOffset(item?.dayOffset);
  if (!showDate && !scheduleSpansDays(items) && offset === 0) return '';
  const ymd = extractVnDatePart(item?.startTime || '');
  if (ymd) return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
  return `Ngày ${offset + 1}`;
}

/**
 * Re-anchors unedited AI schedule items when the organizer changes the event start date.
 * User-added items and AI items edited by the organizer are left untouched.
 */
export function reanchorAiScheduleItems(schedules = [], nextStartDate = '') {
  if (!Array.isArray(schedules)) return [];
  const ymd = extractVnDatePart(nextStartDate);
  return schedules.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const isAiItem = item.fromAi === true || item.generationId != null;
    if (!isAiItem || item.userEdited === true) return item;

    const startClock =
      typeof item.startClock === 'string' && parseClockMinutes(item.startClock) !== null
        ? item.startClock.trim()
        : formatVnClockTime(item.startTime);
    const endClock =
      typeof item.endClock === 'string' && parseClockMinutes(item.endClock) !== null
        ? item.endClock.trim()
        : formatVnClockTime(item.endTime);

    if (!startClock || !endClock) return item;

    if (!ymd) {
      return {
        ...item,
        startClock,
        endClock,
        endsNextDay: item.endsNextDay || (endClock < startClock && Boolean(item.endTime)),
        startTime: null,
        endTime: null,
      };
    }

    const startTime = anchorClockToVnIso(ymd, startClock, item.dayOffset);
    const overnight = endClock < startClock && (
      item.endsNextDay || (item.startTime && item.endTime &&
        extractVnDatePart(item.startTime) !== extractVnDatePart(item.endTime))
    );
    const endTime = anchorClockToVnIso(ymd, endClock, normalizeDayOffset(item.dayOffset) + (overnight ? 1 : 0));
    if (!startTime || !endTime) return item;

    return {
      ...item,
      startClock,
      endClock,
      startTime,
      endTime,
    };
  });
}

/**
 * Fetches generations by ID for URL reload hydration.
 * Returns null if cancelled before completion so callers never apply aborted StrictMode runs.
 */
export async function hydrateGenerationsFromIds({
  ids = [],
  fetchGeneration,
  isCancelled = () => false,
} = {}) {
  if (!Array.isArray(ids) || ids.length === 0 || typeof fetchGeneration !== 'function') {
    return null;
  }
  const results = await Promise.allSettled(ids.map((id) => fetchGeneration(id)));
  if (isCancelled()) {
    return null;
  }
  const generationsByType = {};
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value?.type) {
      generationsByType[res.value.type] = res.value;
    }
  }
  return generationsByType;
}

/**
 * Builds plain-text facts from the create/edit event form and current schedules,
 * sent as constraints.existingContent for the 5 Copilot form types.
 */
export function buildFormFacts(form, schedules = []) {
  const lines = [];
  const add = (label, value) => {
    const text = typeof value === 'string' ? value.trim() : value;
    if (text !== undefined && text !== null && text !== '') {
      lines.push(`${label}: ${text}`);
    }
  };

  if (form && typeof form === 'object') {
    add('Tên sự kiện', form.title);
    add('Mô tả', stripContactData(form.description));

    const isOnline = form.eventFormat === 'ONLINE';
    const isOffline = form.eventFormat === 'OFFLINE';
    if (isOnline) {
      const platform =
        typeof form.onlinePlatform === 'string' && form.onlinePlatform.trim()
          ? ` (${form.onlinePlatform.trim()})`
          : '';
      add('Hình thức', `Trực tuyến${platform}`);
    } else if (isOffline) {
      add('Hình thức', 'Trực tiếp');
    }

    if (!isOnline) {
      const location = [form.venue, form.address, form.city]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean)
        .join(', ');
      add('Địa điểm', location);
    }

    const start = formatVnFactTime(form.startDate);
    const end = formatVnFactTime(form.endDate);
    add('Thời gian', start && end ? `từ ${start} đến ${end}` : start);

    const maxAtt = parseInt(form.maxAttendees, 10);
    if (Number.isInteger(maxAtt) && maxAtt >= 1) {
      add('Số người tối đa', maxAtt);
    }

    add('Hạn đăng ký', formatVnFactTime(form.registrationDeadline));
  }

  const agenda = (Array.isArray(schedules) ? schedules : [])
    .filter((item) => item && typeof item.title === 'string' && item.title.trim())
    .map((item) => {
      const from = formatVnClockTime(item.startTime);
      const to = formatVnClockTime(item.endTime);
      const time = from && to ? `${from}–${to} ` : from ? `${from} ` : '';
      return `- ${time}${item.title.trim()}`;
    });
  if (agenda.length > 0) {
    lines.push(`Lịch trình hiện có:\n${agenda.join('\n')}`);
  }

  return lines.join('\n').slice(0, EVENT_FACTS_MAX_CHARS);
}

/**
 * Builds the Contract §6 constraints object for each of the 5 Copilot form types,
 * keeping existing structured constraints and populating existingContent with form facts.
 */
export function buildConstraintsForType(type, form, schedules = []) {
  const constraints = {};
  const startMs = parseDateMs(form?.startDate);
  const endMs = parseDateMs(form?.endDate);
  const hasValidRange = startMs !== null && endMs !== null && endMs > startMs;

  const existingContent = buildFormFacts(form, schedules);

  const maxAtt = parseInt(form?.maxAttendees, 10);
  const hasValidAttendees = Number.isInteger(maxAtt) && maxAtt >= 1;

  if (type === 'EVENT_DRAFT') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (form?.eventFormat === 'OFFLINE') {
      if (form.venue?.trim()) constraints.venue = form.venue.trim();
      if (form.address?.trim()) constraints.address = form.address.trim();
      if (form.city?.trim()) constraints.city = form.city.trim();
    }
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (hasValidAttendees) {
      constraints.maxAttendees = maxAtt;
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'DESCRIPTION') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'SCHEDULE') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'TIMELINE') {
    if (hasValidRange) {
      constraints.startDate = new Date(startMs).toISOString();
      constraints.endDate = new Date(endMs).toISOString();
    }
    if (existingContent) constraints.existingContent = existingContent;
  } else if (type === 'CHECKLIST') {
    if (form?.eventFormat === 'OFFLINE' || form?.eventFormat === 'ONLINE') {
      constraints.eventFormat = form.eventFormat;
    }
    if (startMs !== null) {
      constraints.startDate = new Date(startMs).toISOString();
    }
    if (hasValidAttendees) {
      constraints.maxAttendees = maxAtt;
    }
    if (existingContent) constraints.existingContent = existingContent;
  }

  return Object.keys(constraints).length > 0 ? constraints : undefined;
}

/**
 * Parses a date string into epoch milliseconds, or returns null if missing/invalid.
 */
export function parseDateMs(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }
  return vnWallTimeToMs(value);
}

/**
 * Formats an ISO/date string to `YYYY-MM-DDTHH:mm` in local time for datetime-local inputs.
 * Returns empty string when invalid.
 */
export function toDatetimeLocalValue(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '';
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return toVnWallTime(trimmed);
}

/**
 * Computes a deterministic non-negative integer hash of the current form state.
 * Matches OpenAPI `formRevision` (integer >= 0).
 */
export function computeFormRevision(state = {}) {
  const form = state?.form && typeof state.form === 'object' ? state.form : state || {};
  const schedules = Array.isArray(state?.schedules) ? state.schedules : [];
  const timelines = Array.isArray(state?.timelines) ? state.timelines : [];
  const checklistItems = Array.isArray(state?.checklistItems) ? state.checklistItems : [];

  const canonical = JSON.stringify({
    form: {
      title: form.title ?? '',
      description: form.description ?? '',
      category: form.category ?? '',
      eventFormat: form.eventFormat ?? '',
      tags: Array.isArray(form.tags) ? form.tags : [],
      venue: form.venue ?? '',
      address: form.address ?? '',
      city: form.city ?? '',
      onlinePlatform: form.onlinePlatform ?? '',
      meetingUrl: form.meetingUrl ?? '',
      meetingId: form.meetingId ?? '',
      meetingPassword: form.meetingPassword ?? '',
      accessInstructions: form.accessInstructions ?? '',
      startDate: form.startDate ?? '',
      endDate: form.endDate ?? '',
      registrationDeadline: form.registrationDeadline ?? '',
      maxAttendees: form.maxAttendees ?? '',
    },
    schedules: schedules.map((s) => ({
      clientItemId: s?.clientItemId ?? s?.id ?? '',
      title: s?.title ?? '',
      startTime: s?.startTime ?? '',
      endTime: s?.endTime ?? '',
      description: s?.description ?? '',
      speaker: s?.speaker ?? '',
      location: s?.location ?? '',
    })),
    timelines: timelines.map((t) => ({
      clientItemId: t?.clientItemId ?? t?.id ?? '',
      title: t?.title ?? '',
      startTime: t?.startTime ?? '',
      endTime: t?.endTime ?? '',
    })),
    checklistItems: checklistItems.map((c) => ({
      clientItemId: c?.clientItemId ?? c?.id ?? '',
      title: c?.title ?? '',
      dueAt: c?.dueAt ?? '',
      category: c?.category ?? '',
    })),
  });

  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Same labels as the category cards on the event form.
const CATEGORY_LABELS = {
  MUSIC: 'Âm nhạc',
  TECH: 'Công nghệ',
  FOOD: 'Ẩm thực',
  ART: 'Nghệ thuật',
  BUSINESS: 'Doanh nghiệp',
  SPORTS: 'Thể thao',
  EDUCATION: 'Giáo dục',
  ENTERTAINMENT: 'Giải trí',
  OTHER: 'Khác',
};

const EVENT_FORMAT_LABELS = {
  OFFLINE: 'Trực tiếp',
  ONLINE: 'Trực tuyến',
};

function formatFieldDisplayValue(key, value) {
  if (value === null || value === undefined) return '';
  if (key === 'tags' && Array.isArray(value)) {
    return value.join(', ');
  }
  if (key === 'category') {
    return CATEGORY_LABELS[String(value).trim().toUpperCase()] || String(value);
  }
  if (key === 'eventFormat') {
    return EVENT_FORMAT_LABELS[String(value).trim().toUpperCase()] || String(value);
  }
  if (key === 'startDate' || key === 'endDate' || key === 'registrationDeadline') {
    const local = toDatetimeLocalValue(value);
    return local ? local.replace('T', ' ') : String(value);
  }
  return String(value);
}

function resolveEventWindow(form = {}, eventWindow = {}) {
  const rawStart = eventWindow?.startDate ?? form?.startDate ?? null;
  const rawEnd = eventWindow?.endDate ?? form?.endDate ?? null;
  return {
    startDate: rawStart,
    endDate: rawEnd,
    startMs: parseDateMs(rawStart),
    endMs: parseDateMs(rawEnd),
  };
}

function extractOverlapIds(warnings) {
  const overlapIds = new Set();
  if (!Array.isArray(warnings)) return overlapIds;
  for (const w of warnings) {
    if (w && typeof w === 'object' && w.code === 'SCHEDULE_OVERLAP' && Array.isArray(w.clientItemIds)) {
      for (const id of w.clientItemIds) {
        if (typeof id === 'string' && id.trim()) {
          overlapIds.add(id.trim());
        }
      }
    }
  }
  return overlapIds;
}

function validateScheduleItem(item, window, overlapIds) {
  const resolved = resolveScheduleItemTimes(item, window.startDate);
  const startMs = parseDateMs(resolved.startTime);
  const endMs = parseDateMs(resolved.endTime);
  const startClockMins = parseClockMinutes(resolved.startClock);
  const endClockMins = parseClockMinutes(resolved.endClock);

  let valid = true;
  let invalidReason = null;

  if (!item || typeof item.title !== 'string' || !item.title.trim()) {
    valid = false;
    invalidReason = 'MISSING_TITLE';
  } else if (startMs !== null && endMs !== null) {
    if (endMs <= startMs) {
      valid = false;
      invalidReason = 'END_BEFORE_OR_EQUAL_START';
    } else if (
      (window.startMs !== null && startMs < window.startMs) ||
      (window.endMs !== null && endMs > window.endMs)
    ) {
      valid = false;
      invalidReason = 'OUTSIDE_EVENT_WINDOW';
    }
  } else if (startClockMins !== null && endClockMins !== null) {
    if (endClockMins <= startClockMins) {
      valid = false;
      invalidReason = 'END_BEFORE_OR_EQUAL_START';
    }
  } else {
    valid = false;
    invalidReason = 'INVALID_DATE';
  }

  const clientItemId = typeof item?.clientItemId === 'string' ? item.clientItemId : '';
  const warnings = [];
  if (clientItemId && overlapIds.has(clientItemId)) {
    warnings.push('SCHEDULE_OVERLAP');
  }

  return { valid, invalidReason, warnings, resolved };
}

function validateTimelineItem(item) {
  const startMs = parseDateMs(item?.startTime);
  const hasEnd = item?.endTime !== null && item?.endTime !== undefined && item?.endTime !== '';
  const endMs = hasEnd ? parseDateMs(item.endTime) : null;

  let valid = true;
  let invalidReason = null;

  if (!item || typeof item.title !== 'string' || !item.title.trim()) {
    valid = false;
    invalidReason = 'MISSING_TITLE';
  } else if (startMs === null) {
    valid = false;
    invalidReason = 'INVALID_DATE';
  } else if (hasEnd && endMs === null) {
    valid = false;
    invalidReason = 'INVALID_DATE';
  } else if (hasEnd && endMs <= startMs) {
    valid = false;
    invalidReason = 'END_BEFORE_OR_EQUAL_START';
  }

  return { valid, invalidReason, warnings: [] };
}

function validateChecklistItem(item) {
  const hasDue = item?.dueAt !== null && item?.dueAt !== undefined && item?.dueAt !== '';
  const dueMs = hasDue ? parseDateMs(item.dueAt) : null;

  let valid = true;
  let invalidReason = null;

  if (!item || typeof item.title !== 'string' || !item.title.trim()) {
    valid = false;
    invalidReason = 'MISSING_TITLE';
  } else if (hasDue && dueMs === null) {
    valid = false;
    invalidReason = 'INVALID_DATE';
  }

  return { valid, invalidReason, warnings: [] };
}

/**
 * Builds a structured preview model from a SUCCEEDED Copilot generation response.
 * Keeps `missingFields`, `assumptions`, and `warnings` separate from verified field content.
 * Marks invalid dates/items (AC-23) while keeping `SCHEDULE_OVERLAP` as a warning (Decision 22i).
 */
export function buildCopilotPreview(generation, context = {}) {
  if (!generation || typeof generation !== 'object') {
    return null;
  }

  const type = generation.type;
  const artifact = generation.artifact && typeof generation.artifact === 'object' ? generation.artifact : null;
  const form = context?.form && typeof context.form === 'object' ? context.form : {};
  const window = resolveEventWindow(form, context?.eventWindow);

  const missingFields = Array.isArray(generation.missingFields)
    ? generation.missingFields.map((f) => String(f))
    : [];
  const suggestions = Array.isArray(generation.suggestions)
    ? generation.suggestions
        .filter((s) => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const assumptions = Array.isArray(generation.assumptions)
    ? generation.assumptions.map((a) => String(a))
    : [];
  const warnings = Array.isArray(generation.warnings) ? generation.warnings : [];
  const overlapIds = extractOverlapIds(warnings);

  const fields = [];
  const items = [];
  let invalidCount = 0;

  if (artifact && (type === 'EVENT_DRAFT' || type === 'DESCRIPTION')) {
    const effectiveStartMs = parseDateMs(artifact.startDate ?? form.startDate);
    const effectiveEndMs = parseDateMs(artifact.endDate ?? form.endDate);
    const hasDeadline =
      artifact.registrationDeadline !== undefined && artifact.registrationDeadline !== null;
    const effectiveDeadlineMs = parseDateMs(
      artifact.registrationDeadline ?? form.registrationDeadline
    );

    const hasStart = artifact.startDate !== undefined && artifact.startDate !== null;
    const hasEnd = artifact.endDate !== undefined && artifact.endDate !== null;

    const startInvalidFormat = hasStart && parseDateMs(artifact.startDate) === null;
    const endInvalidFormat = hasEnd && parseDateMs(artifact.endDate) === null;
    const deadlineInvalidFormat =
      hasDeadline && parseDateMs(artifact.registrationDeadline) === null;
    const rangeInvalid =
      effectiveStartMs !== null && effectiveEndMs !== null && effectiveEndMs <= effectiveStartMs;
    const deadlineInvalid =
      effectiveStartMs !== null &&
      effectiveDeadlineMs !== null &&
      effectiveDeadlineMs > effectiveStartMs;

    for (const key of FIELD_ORDER) {
      if (!Object.prototype.hasOwnProperty.call(artifact, key)) continue;
      const rawValue = artifact[key];
      if (rawValue === null || rawValue === undefined) continue;
      if (Array.isArray(rawValue) && rawValue.length === 0) continue;
      if (typeof rawValue === 'string' && !rawValue.trim()) continue;

      let valid = true;
      let invalidReason = null;

      if (key === 'title') {
        if (typeof rawValue !== 'string' || rawValue.length > EVENT_TITLE_MAX_LENGTH) {
          valid = false;
          invalidReason = 'TITLE_TOO_LONG';
        }
      } else if (key === 'eventFormat') {
        const normalizedFormat = typeof rawValue === 'string' ? rawValue.trim().toUpperCase() : '';
        if (normalizedFormat !== 'OFFLINE' && normalizedFormat !== 'ONLINE') {
          valid = false;
          invalidReason = 'INVALID_EVENT_FORMAT';
        }
      } else if (key === 'startDate') {
        if (startInvalidFormat) {
          valid = false;
          invalidReason = 'INVALID_DATE';
        } else if (rangeInvalid) {
          valid = false;
          invalidReason = 'END_BEFORE_OR_EQUAL_START';
        } else if (!hasDeadline && deadlineInvalid) {
          valid = false;
          invalidReason = 'DEADLINE_NOT_BEFORE_START';
        }
      } else if (key === 'endDate') {
        if (endInvalidFormat) {
          valid = false;
          invalidReason = 'INVALID_DATE';
        } else if (rangeInvalid) {
          valid = false;
          invalidReason = 'END_BEFORE_OR_EQUAL_START';
        }
      } else if (key === 'registrationDeadline') {
        if (deadlineInvalidFormat) {
          valid = false;
          invalidReason = 'INVALID_DATE';
        } else if (deadlineInvalid) {
          valid = false;
          invalidReason = 'DEADLINE_NOT_BEFORE_START';
        }
      }

      if (!valid) {
        invalidCount += 1;
      }

      fields.push({
        key,
        label: FIELD_LABELS[key] || key,
        value: rawValue,
        displayValue: formatFieldDisplayValue(key, rawValue),
        valid,
        invalidReason,
        checked: valid,
      });
    }
  }

  if (artifact && (type === 'SCHEDULE' || type === 'TIMELINE' || type === 'CHECKLIST')) {
    const rawItems = Array.isArray(artifact.items) ? artifact.items : [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const item = rawItems[i];
      const clientItemId =
        typeof item?.clientItemId === 'string' && item.clientItemId.trim()
          ? item.clientItemId.trim()
          : `item-${i}`;

      let validation;
      if (type === 'SCHEDULE') {
        validation = validateScheduleItem(item, window, overlapIds);
      } else if (type === 'TIMELINE') {
        validation = validateTimelineItem(item);
      } else {
        validation = validateChecklistItem(item);
      }

      if (!validation.valid) {
        invalidCount += 1;
      }

      const normalizedItem =
        type === 'SCHEDULE' && validation.resolved
          ? {
              ...item,
              clientItemId,
              startClock: validation.resolved.startClock,
              endClock: validation.resolved.endClock,
              dayOffset: validation.resolved.dayOffset,
              startTime: validation.resolved.startTime,
              endTime: validation.resolved.endTime,
            }
          : { ...item, clientItemId };

      items.push({
        clientItemId,
        item: normalizedItem,
        valid: validation.valid,
        invalidReason: validation.invalidReason,
        warnings: validation.warnings,
        checked: validation.valid,
      });
    }
  }

  return {
    generationId: generation.id ?? null,
    type,
    status: generation.status ?? null,
    formRevision: generation.formRevision ?? null,
    fields,
    items,
    missingFields,
    suggestions,
    assumptions,
    warnings,
    hasScheduleOverlapWarning: overlapIds.size > 0,
    invalidCount,
  };
}

/**
 * Detects whether the form changed since submission and which selected fields
 * would overwrite values the user edited or already entered.
 */
export function detectFormDiff({
  currentState,
  submittedFormRevision,
  submittedFormSnapshot = {},
  selectedFieldKeys = [],
  previewFields = [],
}) {
  const currentRevision = computeFormRevision(currentState);
  const hasFormChanged =
    submittedFormRevision !== null &&
    submittedFormRevision !== undefined &&
    currentRevision !== submittedFormRevision;

  const selectedSet = new Set(selectedFieldKeys);
  const currentForm = currentState?.form || {};
  const editedKeys = [];
  const conflictingFields = [];

  for (const field of previewFields) {
    const key = field.key;
    const currVal = JSON.stringify(currentForm[key] ?? '');
    const snapVal = JSON.stringify(submittedFormSnapshot?.[key] ?? '');
    const wasEditedAfterSubmit = currVal !== snapVal;
    if (wasEditedAfterSubmit) {
      editedKeys.push(key);
    }

    if (!selectedSet.has(key) || !field.valid) continue;

    const incomingVal =
      key === 'startDate' || key === 'endDate' || key === 'registrationDeadline'
        ? toDatetimeLocalValue(field.value)
        : field.value;

    const hasNonEmptyCurrent =
      Array.isArray(currentForm[key])
        ? currentForm[key].length > 0
        : Boolean(String(currentForm[key] ?? '').trim());

    if (
      wasEditedAfterSubmit &&
      hasNonEmptyCurrent &&
      JSON.stringify(currentForm[key]) !== JSON.stringify(incomingVal)
    ) {
      conflictingFields.push({
        key,
        label: field.label,
        currentValue: Array.isArray(currentForm[key])
          ? currentForm[key].join(', ')
          : String(currentForm[key] ?? ''),
        incomingValue: field.displayValue,
        editedAfterSubmit: wasEditedAfterSubmit,
      });
    }
  }

  return {
    hasFormChanged,
    editedKeys,
    conflictingFields,
  };
}

const IDENTITY_METADATA_KEYS = new Set([
  'id',
  'clientItemId',
  'sourceClientItemId',
  'generationId',
]);

function areItemContentsEqual(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = new Set([
    ...Object.keys(a).filter((k) => !IDENTITY_METADATA_KEYS.has(k)),
    ...Object.keys(b).filter((k) => !IDENTITY_METADATA_KEYS.has(k)),
  ]);
  for (const key of keys) {
    if (JSON.stringify(a[key] ?? null) !== JSON.stringify(b[key] ?? null)) {
      return false;
    }
  }
  return true;
}

function allocateScopedClientItemId(rawId, generationId, usedIds) {
  const base = generationId ? `${generationId}:${rawId}` : `${rawId}-2`;
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${base}-${counter}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    counter += 1;
  }
  return base;
}

function mergeByClientItemId(existingList, incomingItems) {
  const existing = Array.isArray(existingList) ? [...existingList] : [];
  const usedIds = new Set();
  const indexById = new Map();
  existing.forEach((item, idx) => {
    const key = item?.clientItemId || item?.id;
    if (key) {
      const strKey = String(key);
      usedIds.add(strKey);
      indexById.set(strKey, idx);
    }
  });

  for (const nextItem of incomingItems) {
    const rawId = String(nextItem.sourceClientItemId || nextItem.clientItemId);
    const nextGen = nextItem.generationId ?? null;

    if (nextGen !== null) {
      const sameGenIdx = existing.findIndex(
        (it) =>
          it?.generationId === nextGen &&
          String(it?.sourceClientItemId || it?.clientItemId || it?.id || '') === rawId
      );
      if (sameGenIdx !== -1) {
        const prev = existing[sameGenIdx];
        const keptId = prev.clientItemId || prev.id || rawId;
        existing[sameGenIdx] = {
          ...nextItem,
          clientItemId: keptId,
          ...(Object.prototype.hasOwnProperty.call(nextItem, 'id') ? { id: keptId } : {}),
        };
        continue;
      }
    }

    if (indexById.has(rawId)) {
      const existingIdx = indexById.get(rawId);
      const existingItem = existing[existingIdx];
      if (areItemContentsEqual(existingItem, nextItem)) {
        continue;
      }
      // Decision 32c: never silently overwrite a different item from an earlier generation
      const scopedId = allocateScopedClientItemId(rawId, nextGen, usedIds);
      indexById.set(scopedId, existing.length);
      existing.push({
        ...nextItem,
        clientItemId: scopedId,
        ...(Object.prototype.hasOwnProperty.call(nextItem, 'id') ? { id: scopedId } : {}),
      });
    } else {
      usedIds.add(rawId);
      indexById.set(rawId, existing.length);
      existing.push(nextItem);
    }
  }

  return existing;
}

/**
 * Purely merges checked and valid preview fields/items into CreateEventPage state.
 * Never makes any API call (AC-21) and always excludes invalid items (AC-23).
 */
export function applyCopilotPreview({
  preview,
  selectedFieldKeys,
  selectedItemIds,
  currentState = {},
  editedKeys = [],
  allowOverwriteEdited = false,
}) {
  const currentForm = currentState.form || {};
  const baseForm = { ...currentForm };
  const hasOrigStart = Object.prototype.hasOwnProperty.call(currentForm, 'startDate');
  const hasOrigEnd = Object.prototype.hasOwnProperty.call(currentForm, 'endDate');
  const hasOrigDeadline = Object.prototype.hasOwnProperty.call(currentForm, 'registrationDeadline');
  const origStart = currentForm.startDate;
  const origEnd = currentForm.endDate;
  const origDeadline = currentForm.registrationDeadline;

  const baseSchedules = Array.isArray(currentState.schedules) ? [...currentState.schedules] : [];
  const baseTimelines = Array.isArray(currentState.timelines) ? [...currentState.timelines] : [];
  const baseChecklistItems = Array.isArray(currentState.checklistItems)
    ? [...currentState.checklistItems]
    : [];

  if (!preview || typeof preview !== 'object') {
    return {
      form: baseForm,
      schedules: baseSchedules,
      timelines: baseTimelines,
      checklistItems: baseChecklistItems,
      appliedFieldKeys: [],
      appliedItemIds: [],
      excludedInvalidKeys: [],
      excludedInvalidItemIds: [],
    };
  }

  const selectedFieldSet = new Set(
    selectedFieldKeys || preview.fields.filter((f) => f.checked).map((f) => f.key)
  );
  const selectedItemSet = new Set(
    selectedItemIds || preview.items.filter((it) => it.checked).map((it) => it.clientItemId)
  );
  const editedSet = new Set(editedKeys);

  const appliedFieldKeys = [];
  const excludedInvalidKeys = [];
  let appliedStartFromAi = false;
  let appliedEndFromAi = false;
  let appliedDeadlineFromAi = false;

  for (const field of preview.fields || []) {
    if (field.key === 'shortDesc' || field.key === 'tags') continue;
    if (!selectedFieldSet.has(field.key)) continue;
    if (!field.valid) {
      excludedInvalidKeys.push(field.key);
      continue;
    }
    if (
      field.key === 'title' &&
      (typeof field.value !== 'string' || field.value.length > EVENT_TITLE_MAX_LENGTH)
    ) {
      excludedInvalidKeys.push(field.key);
      continue;
    }
    if (!allowOverwriteEdited && editedSet.has(field.key)) {
      continue;
    }

    if (
      field.key === 'startDate' ||
      field.key === 'endDate' ||
      field.key === 'registrationDeadline'
    ) {
      const localVal = toDatetimeLocalValue(field.value);
      if (!localVal) {
        excludedInvalidKeys.push(field.key);
        continue;
      }
      baseForm[field.key] = localVal;
      if (field.key === 'startDate') appliedStartFromAi = true;
      if (field.key === 'endDate') appliedEndFromAi = true;
      if (field.key === 'registrationDeadline') appliedDeadlineFromAi = true;
    } else if (field.key === 'category') {
      baseForm.category = String(field.value).trim().toUpperCase();
    } else if (field.key === 'eventFormat') {
      const normalizedFormat = String(field.value).trim().toUpperCase();
      if (normalizedFormat !== 'OFFLINE' && normalizedFormat !== 'ONLINE') {
        excludedInvalidKeys.push(field.key);
        continue;
      }
      baseForm.eventFormat = normalizedFormat;
    } else {
      baseForm[field.key] = field.value;
    }
    appliedFieldKeys.push(field.key);
  }

  // AC-23: Re-validate merged date constraints after selection and editedKeys filtering
  if (appliedStartFromAi || appliedEndFromAi || appliedDeadlineFromAi) {
    const rejectAppliedDate = (key) => {
      if (key === 'startDate') {
        if (hasOrigStart) baseForm.startDate = origStart;
        else delete baseForm.startDate;
        appliedStartFromAi = false;
      } else if (key === 'endDate') {
        if (hasOrigEnd) baseForm.endDate = origEnd;
        else delete baseForm.endDate;
        appliedEndFromAi = false;
      } else if (key === 'registrationDeadline') {
        if (hasOrigDeadline) baseForm.registrationDeadline = origDeadline;
        else delete baseForm.registrationDeadline;
        appliedDeadlineFromAi = false;
      }
      const idx = appliedFieldKeys.indexOf(key);
      if (idx !== -1) appliedFieldKeys.splice(idx, 1);
      if (!excludedInvalidKeys.includes(key)) excludedInvalidKeys.push(key);
    };

    const deadlineMs = parseDateMs(baseForm.registrationDeadline);
    const mergedStartBeforeDeadlineCheck = parseDateMs(baseForm.startDate);
    if (
      mergedStartBeforeDeadlineCheck !== null &&
      deadlineMs !== null &&
      deadlineMs > mergedStartBeforeDeadlineCheck
    ) {
      if (appliedDeadlineFromAi) rejectAppliedDate('registrationDeadline');
      else if (appliedStartFromAi) rejectAppliedDate('startDate');
    }

    const mergedStartMs = parseDateMs(baseForm.startDate);
    const mergedEndMs = parseDateMs(baseForm.endDate);
    if (
      (appliedStartFromAi || appliedEndFromAi) &&
      mergedStartMs !== null &&
      mergedEndMs !== null &&
      mergedEndMs <= mergedStartMs
    ) {
      if (appliedStartFromAi) rejectAppliedDate('startDate');
      if (appliedEndFromAi) rejectAppliedDate('endDate');
    }
  }

  const appliedItemIds = [];
  const excludedInvalidItemIds = [];
  const acceptedItems = [];

  for (const entry of preview.items || []) {
    if (!selectedItemSet.has(entry.clientItemId)) continue;
    if (!entry.valid) {
      excludedInvalidItemIds.push(entry.clientItemId);
      continue;
    }
    acceptedItems.push(entry.item);
    appliedItemIds.push(entry.clientItemId);
  }

  let nextSchedules = baseSchedules;
  let nextTimelines = baseTimelines;
  let nextChecklistItems = baseChecklistItems;

  if (preview.type === 'SCHEDULE' && acceptedItems.length > 0) {
    const mapped = acceptedItems.map((it, idx) => {
      const resolved = resolveScheduleItemTimes(it, baseForm.startDate);
      return {
        id: it.clientItemId,
        clientItemId: it.clientItemId,
        sourceClientItemId: it.clientItemId,
        generationId: preview.generationId ?? null,
        fromAi: true,
        userEdited: false,
        title: it.title,
        description: it.description ?? '',
        speaker: it.speaker ?? '',
        location: it.location ?? '',
        startClock: resolved.startClock,
        endClock: resolved.endClock,
        dayOffset: resolved.dayOffset,
        startTime: resolved.startTime,
        endTime: resolved.endTime,
        sortOrder: Number.isInteger(it.sortOrder) ? it.sortOrder : idx,
        icon: 'schedule',
      };
    });
    nextSchedules = mergeByClientItemId(baseSchedules, mapped);
  } else if (preview.type === 'TIMELINE' && acceptedItems.length > 0) {
    const mapped = acceptedItems.map((it) => ({
      clientItemId: it.clientItemId,
      sourceClientItemId: it.clientItemId,
      generationId: preview.generationId ?? null,
      title: it.title,
      description: it.description ?? '',
      startTime: it.startTime,
      endTime: it.endTime ?? null,
      resourceRef: it.resourceRef ?? null,
    }));
    nextTimelines = mergeByClientItemId(baseTimelines, mapped);
  } else if (preview.type === 'CHECKLIST' && acceptedItems.length > 0) {
    const mapped = acceptedItems.map((it) => ({
      clientItemId: it.clientItemId,
      sourceClientItemId: it.clientItemId,
      generationId: preview.generationId ?? null,
      title: it.title,
      dueAt: it.dueAt ? (vnWallTimeToIso(it.dueAt) ?? it.dueAt) : null,
      assigneeSuggestion: it.assigneeSuggestion ?? null,
      category: it.category ?? null,
      ...(it.note ? { note: it.note } : {}),
    }));
    nextChecklistItems = mergeByClientItemId(baseChecklistItems, mapped);
  }

  return {
    form: baseForm,
    schedules: nextSchedules,
    timelines: nextTimelines,
    checklistItems: nextChecklistItems,
    appliedFieldKeys,
    appliedItemIds,
    excludedInvalidKeys,
    excludedInvalidItemIds,
  };
}

/**
 * Rebases the submit baseline only for fields/lists that were actually applied,
 * preserving original snapshot values for any user-edited fields that were kept
 * so subsequent apply attempts still detect those edits and ask for confirmation.
 */
export function rebaseBaselineAfterApply({
  submittedFormSnapshot = {},
  currentState = {},
  applyResult,
}) {
  const nextSnapshot = { ...(submittedFormSnapshot || {}) };
  const appliedKeys = Array.isArray(applyResult?.appliedFieldKeys)
    ? applyResult.appliedFieldKeys
    : [];

  for (const key of appliedKeys) {
    if (key === 'tags') {
      nextSnapshot.tags = Array.isArray(applyResult?.form?.tags)
        ? [...applyResult.form.tags]
        : [];
    } else if (applyResult?.form && Object.prototype.hasOwnProperty.call(applyResult.form, key)) {
      nextSnapshot[key] = applyResult.form[key];
    }
  }

  const nextRevision = computeFormRevision({
    form: nextSnapshot,
    schedules: applyResult?.schedules ?? currentState?.schedules ?? [],
    timelines: applyResult?.timelines ?? currentState?.timelines ?? [],
    checklistItems: applyResult?.checklistItems ?? currentState?.checklistItems ?? [],
  });

  return {
    submittedFormRevision: nextRevision,
    submittedFormSnapshot: nextSnapshot,
  };
}

export const AI_CREATE_TYPES = Object.freeze([
  'EVENT_DRAFT',
  'SCHEDULE',
  'TIMELINE',
  'CHECKLIST',
  'BANNER',
]);

export const AI_TEXT_DAILY_LIMIT = 30;
export const AI_BANNER_DAILY_LIMIT = 5;

const WAVE_GROUPS = Object.freeze([
  Object.freeze({ wave: 1, types: Object.freeze(['EVENT_DRAFT']) }),
  Object.freeze({ wave: 2, types: Object.freeze(['SCHEDULE', 'TIMELINE']) }),
  Object.freeze({ wave: 3, types: Object.freeze(['CHECKLIST', 'BANNER']) }),
]);

/**
 * Plans execution waves respecting the backend limit of 2 concurrent text generations per user:
 * Resolve the event window before requesting an agenda.
 */
export function planAiCreateWaves(selectedTypes = []) {
  const selected = new Set(Array.isArray(selectedTypes) ? selectedTypes : []);
  const waves = [];
  for (const group of WAVE_GROUPS) {
    const types = group.types.filter((t) => selected.has(t));
    if (types.length > 0) {
      waves.push({ wave: group.wave, types });
    }
  }
  return waves;
}

/**
 * Counts how many daily text uses (limit 30) and banner uses (limit 5) the selected types will spend.
 */
export function countAiCreateUses(selectedTypes = []) {
  const selected = new Set(Array.isArray(selectedTypes) ? selectedTypes : []);
  let textUses = 0;
  let bannerUses = 0;
  for (const type of AI_CREATE_TYPES) {
    if (!selected.has(type)) continue;
    if (type === 'BANNER') bannerUses += 1;
    else textUses += 1;
  }
  return {
    textUses,
    bannerUses,
    textDailyLimit: AI_TEXT_DAILY_LIMIT,
    bannerDailyLimit: AI_BANNER_DAILY_LIMIT,
  };
}

function formatQuotaReset(resetAt) {
  const parts = resetAt ? vnParts(resetAt) : null;
  if (!parts) return 'nửa đêm';
  return `${parts.hour}:${parts.minute} ngày ${parts.day}/${parts.month}/${parts.year}`;
}

function isQuotaBucket(bucket) {
  return Boolean(bucket) && Number.isFinite(bucket.limit) && Number.isFinite(bucket.remaining);
}

/**
 * Builds the quota pill text for the AI create page from the selected uses and the server quota
 * (GET /ai/organizer/generations/quota). With no quota (call failed) it falls back to the static
 * limits and never blocks — the backend still enforces quotas.
 */
export function buildAiQuotaStatus(uses, quota) {
  const { textUses = 0, bannerUses = 0 } = uses || {};
  const parts = [];
  if (textUses > 0) parts.push(`${textUses} lượt văn bản`);
  if (bannerUses > 0) parts.push(`${bannerUses} lượt banner`);
  const head = parts.length ? `Lần này dùng ${parts.join(' và ')}` : 'Chưa chọn phần nào';

  if (!quota || !isQuotaBucket(quota.text) || !isQuotaBucket(quota.banner)) {
    const textLimit = uses?.textDailyLimit ?? AI_TEXT_DAILY_LIMIT;
    const bannerLimit = uses?.bannerDailyLimit ?? AI_BANNER_DAILY_LIMIT;
    return {
      label: `${head} — giới hạn ${textLimit} lượt văn bản và ${bannerLimit} lượt banner/ngày`,
      blocked: false,
      reason: '',
    };
  }

  const { text, banner } = quota;
  const remainingParts = [];
  const showAll = parts.length === 0;
  if (showAll || textUses > 0) remainingParts.push(`${text.remaining}/${text.limit} lượt văn bản`);
  if (showAll || bannerUses > 0) remainingParts.push(`${banner.remaining}/${banner.limit} lượt banner`);
  const label = `${head} · hôm nay còn ${remainingParts.join(' và ')}`;

  const reset = formatQuotaReset(quota.resetAt);
  let reason = '';
  if (bannerUses > banner.remaining) {
    reason = `Hôm nay đã hết lượt banner — bỏ chọn Banner hoặc thử lại sau ${reset}`;
  } else if (textUses > text.remaining) {
    reason = text.remaining > 0
      ? `Hôm nay chỉ còn ${text.remaining} lượt văn bản (cần ${textUses}) — bỏ bớt phần hoặc thử lại sau ${reset}`
      : `Hôm nay đã hết lượt văn bản — thử lại sau ${reset}`;
  }
  return { label, blocked: Boolean(reason), reason };
}

/**
 * Encodes an array of generation IDs into a compact comma-separated URL query value for `?g=...`.
 */
export function encodeGenerationIdsParam(ids = []) {
  if (!Array.isArray(ids)) return '';
  const seen = new Set();
  const clean = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
  }
  return clean.join(',');
}

/**
 * Decodes generation IDs from either a URL search string (`?g=id1,id2&...`) or a raw `id1,id2` value.
 */
export function decodeGenerationIdsParam(searchOrValue = '') {
  if (typeof searchOrValue !== 'string' || !searchOrValue.trim()) return [];
  let raw = searchOrValue.trim();
  if (raw.startsWith('?') || /(?:^|&)g=/.test(raw)) {
    const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
    raw = params.get('g') || '';
  }
  if (!raw.trim()) return [];
  const seen = new Set();
  const out = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id || !/^[A-Za-z0-9._-]+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Merges wave-1 EVENT_DRAFT output into the base form without mutating baseForm
 * or overwriting non-empty user inputs, so wave 2 (TIMELINE/CHECKLIST) and wave 3 (BANNER)
 * receive the generated title and description.
 */
export function mergeWave1Form(baseForm = {}, draftGeneration = null) {
  const next = { ...(baseForm || {}) };
  const artifact =
    draftGeneration &&
    draftGeneration.status === 'SUCCEEDED' &&
    draftGeneration.artifact &&
    typeof draftGeneration.artifact === 'object'
      ? draftGeneration.artifact
      : null;
  if (!artifact) return next;

  const fillIfEmpty = (key, value) => {
    const curr = typeof next[key] === 'string' ? next[key].trim() : next[key];
    if (curr) return;
    if (typeof value === 'string' && value.trim()) {
      next[key] = value.trim();
    }
  };

  if (typeof artifact.title === 'string' && artifact.title.trim().length <= EVENT_TITLE_MAX_LENGTH) {
    fillIfEmpty('title', artifact.title);
  }
  fillIfEmpty('description', artifact.description);
  if (typeof artifact.category === 'string' && artifact.category.trim()) {
    fillIfEmpty('category', artifact.category.trim().toUpperCase());
  }
  if (typeof artifact.eventFormat === 'string') {
    const normalizedFormat = artifact.eventFormat.trim().toUpperCase();
    if (normalizedFormat === 'OFFLINE' || normalizedFormat === 'ONLINE') {
      fillIfEmpty('eventFormat', normalizedFormat);
    }
  }
  if (next.eventFormat !== 'ONLINE') {
    fillIfEmpty('venue', artifact.venue);
    fillIfEmpty('address', artifact.address);
    fillIfEmpty('city', artifact.city);
  }
  if (!next.startDate && artifact.startDate) {
    const local = toDatetimeLocalValue(artifact.startDate);
    if (local) next.startDate = local;
  }
  if (!next.endDate && artifact.endDate) {
    const local = toDatetimeLocalValue(artifact.endDate);
    if (local) next.endDate = local;
  }
  if (!next.registrationDeadline && artifact.registrationDeadline) {
    const local = toDatetimeLocalValue(artifact.registrationDeadline);
    if (local) next.registrationDeadline = local;
  }

  return next;
}

const VAGUE_TIME_PATTERN =
  /(?:(?:sáng|trưa|chiều|tối|đêm)\s+(?:thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s*nhật|cuối\s*tuần|hôm\s*nay|ngày\s*mai)|(?:cuối\s*tuần|tuần\s*sau|tháng\s*sau|chưa\s*(?:có|rõ|xác\s*định)\s*ngày|không\s*có\s*ngày\s*cụ\s*thể|giả\s*định\s*(?:ngày|thời\s*gian)))/i;

export function isVagueTimeAssumption(text) {
  return typeof text === 'string' && VAGUE_TIME_PATTERN.test(text);
}

// Same rule as ai-service validation._CAPACITY, so a headcount read here is never listed as missing.
// A number right before a people noun ("200 người", "khoảng 1.000 khách", "50-80 sinh viên" → 80)
// or after capacity wording ("quy mô 250", "sức chứa 500"). Speakers, days and sessions never count.
const HEADCOUNT_COUNT = String.raw`\d{1,3}(?:[.,]\d{3})+|\d+`;
const HEADCOUNT_NOUNS = String.raw`người(?:\s+tham\s+(?:dự|gia))?|khách(?:\s+mời)?|sinh\s+viên|học\s+sinh|học\s+viên|giáo\s+viên|giảng\s+viên|đại\s+biểu|thành\s+viên|phụ\s+huynh|nhân\s+viên|vận\s+động\s+viên|bạn\s+trẻ|chỗ(?:\s+ngồi)?|attendees?|people|guests?|participants?|students?|teachers?|delegates?|members?|seats?`;
const HEADCOUNT_PATTERN = new RegExp(
  String.raw`(?<![\p{L}\d/.:,-])(?:(?:${HEADCOUNT_COUNT})\s*(?:-|–|đến|to)\s*)?(${HEADCOUNT_COUNT})\s+(?:${HEADCOUNT_NOUNS})(?![\p{L}])` +
    String.raw`|(?<![\p{L}])(?:quy\s+mô|tối\s+đa|sức\s+chứa|capacity|up\s+to)\s*(?:khoảng\s+|about\s+)?:?\s*(${HEADCOUNT_COUNT})(?![\d\p{L}]|[.,]\d|\s*(?:vé|tickets?)(?!\p{L}))`,
  'iu'
);

/** Returns the headcount the organizer wrote in the brief, or null when there is none. */
export function extractHeadcountFromBrief(brief) {
  if (typeof brief !== 'string') return null;
  const match = brief.match(HEADCOUNT_PATTERN);
  if (!match) return null;
  const value = parseInt((match[1] || match[2]).replace(/[.,]/g, ''), 10);
  return Number.isInteger(value) && value >= 1 && value <= 1000000 ? value : null;
}

/**
 * Treats a headcount stated in the brief as given (notes 35c): fills maxAttendees only when the
 * organizer left it empty, so a value typed in the field always wins.
 */
export function fillHeadcountFromBrief(form = {}, brief = '') {
  const current = parseInt(form?.maxAttendees, 10);
  if (Number.isInteger(current) && current >= 1) return form;
  const headcount = extractHeadcountFromBrief(brief);
  return headcount ? { ...form, maxAttendees: String(headcount) } : form;
}

/**
 * Returns a step-2 hint when the draft has no concrete date and the brief or AI assumptions only
 * mention a vague time. A phrase from the brief is quoted so the organizer sees it was understood.
 */
export function detectVagueTimeHint({ form = {}, brief = '', assumptions = [] } = {}) {
  const hasStart = Boolean(typeof form?.startDate === 'string' && form.startDate.trim());
  const hasEnd = Boolean(typeof form?.endDate === 'string' && form.endDate.trim());
  if (hasStart && hasEnd) return '';

  const briefMatch = typeof brief === 'string' ? brief.match(VAGUE_TIME_PATTERN) : null;
  if (briefMatch) {
    return `Mô tả ghi "${briefMatch[0]}" — chọn ngày cụ thể ở bước 2`;
  }
  if (Array.isArray(assumptions) && assumptions.some((a) => isVagueTimeAssumption(a))) {
    return 'Chọn ngày ở bước 2';
  }
  return '';
}

/**
 * Builds the handoff payload for navigating from /organizer/events/create/ai to
 * /organizer/events/create without performing any network calls or saves.
 */
export function buildAiHandoffDraft({
  baseForm = {},
  generationsByType = {},
  selectedFieldKeys,
  selectedItemIdsByType = {},
  chosenBanner = null,
  brief = '',
} = {}) {
  let state = {
    form: {
      title: '',
      description: '',
      category: 'TECH',
      eventFormat: '',
      tags: [],
      venue: '',
      address: '',
      city: '',
      onlinePlatform: 'ZOOM',
      meetingUrl: '',
      meetingId: '',
      meetingPassword: '',
      accessInstructions: '',
      startDate: '',
      endDate: '',
      registrationDeadline: '',
      maxAttendees: '',
      ...fillHeadcountFromBrief(baseForm || {}, brief),
    },
    schedules: [],
    timelines: [],
    checklistItems: [],
  };

  const allAssumptions = [];
  let aiPrefilledFields = [];

  const draftGen = generationsByType?.EVENT_DRAFT;
  if (draftGen && draftGen.status === 'SUCCEEDED' && draftGen.artifact) {
    if (Array.isArray(draftGen.assumptions)) allAssumptions.push(...draftGen.assumptions);
    const preview = buildCopilotPreview(draftGen, { form: state.form });
    const applied = applyCopilotPreview({
      preview,
      selectedFieldKeys,
      currentState: state,
    });
    aiPrefilledFields = applied.appliedFieldKeys;
    state = { ...state, form: applied.form };
  }

  // Older artifacts did not include eventFormat. Respect an explicit null or a deselection.
  if (!state.form.eventFormat && draftGen?.artifact && !('eventFormat' in draftGen.artifact)
      && (state.form.venue || state.form.address)) {
    state.form.eventFormat = 'OFFLINE';
  }
  for (const listType of ['SCHEDULE', 'TIMELINE', 'CHECKLIST']) {
    const gen = generationsByType?.[listType];
    if (!gen || gen.status !== 'SUCCEEDED' || !gen.artifact) continue;
    if (Array.isArray(gen.assumptions)) allAssumptions.push(...gen.assumptions);
    const preview = buildCopilotPreview(gen, { form: state.form });
    const selectedIds = selectedItemIdsByType?.[listType];
    const applied = applyCopilotPreview({
      preview,
      selectedItemIds: selectedIds,
      currentState: state,
    });
    state = {
      ...state,
      schedules: applied.schedules,
      timelines: applied.timelines,
      checklistItems: applied.checklistItems,
    };
  }

  const vagueTimeHint = detectVagueTimeHint({
    form: state.form,
    brief,
    assumptions: allAssumptions,
  });

  const assumptions = dedupeAssumptions(allAssumptions);

  return {
    form: state.form,
    schedules: state.schedules,
    timelines: state.timelines,
    checklistItems: state.checklistItems,
    ticketTypes: draftTickets(draftGen),
    chosenBanner: chosenBanner || null,
    fromAi: true,
    vagueTimeHint,
    aiPrefilledFields,
    assumptions,
  };
}

/**
 * Detects required event form fields that are still empty after AI handoff,
 * returning step numbers and one-line Vietnamese hints for the "Cần bạn điền" UI.
 */
export function detectFieldsNeedingInput(form = {}, { vagueTimeHint = '' } = {}) {
  const missing = [];
  const isBlank = (v) => typeof v !== 'string' || !v.trim();

  if (isBlank(form?.title)) {
    missing.push({
      key: 'title',
      label: 'Tên sự kiện',
      step: 1,
      hint: 'Nhập tên sự kiện ở bước 1',
    });
  }
  if (isBlank(form?.description)) {
    missing.push({
      key: 'description',
      label: 'Mô tả sự kiện',
      step: 1,
      hint: 'Nhập mô tả chi tiết sự kiện ở bước 1',
    });
  }
  if (form?.eventFormat !== 'OFFLINE' && form?.eventFormat !== 'ONLINE') {
    missing.push({
      key: 'eventFormat',
      label: 'Hình thức tổ chức',
      step: 1,
      hint: 'Chọn hình thức Trực tiếp hoặc Trực tuyến ở bước 1',
    });
  }

  if (form?.eventFormat !== 'ONLINE') {
    if (isBlank(form?.venue)) {
      missing.push({
        key: 'venue',
        label: 'Tên địa điểm tổ chức',
        step: 2,
        hint: 'Nhập tên địa điểm tổ chức ở bước 2',
      });
    }
    if (isBlank(form?.city)) {
      missing.push({
        key: 'city',
        label: 'Thành phố',
        step: 2,
        hint: 'Nhập thành phố tổ chức ở bước 2',
      });
    }
    if (isBlank(form?.address)) {
      missing.push({
        key: 'address',
        label: 'Địa chỉ chi tiết',
        step: 2,
        hint: 'Nhập địa chỉ chi tiết ở bước 2',
      });
    }
  }

  const maxAtt = parseInt(form?.maxAttendees, 10);
  if (!Number.isInteger(maxAtt) || maxAtt <= 0) {
    missing.push({
      key: 'maxAttendees',
      label: 'Số lượng người tham gia tối đa',
      step: 2,
      hint: 'Nhập số người tham gia tối đa ở bước 2',
    });
  }
  if (isBlank(form?.startDate)) {
    missing.push({
      key: 'startDate',
      label: 'Thời gian bắt đầu',
      step: 2,
      hint: vagueTimeHint || 'Chọn ngày ở bước 2',
    });
  }
  if (isBlank(form?.endDate)) {
    missing.push({
      key: 'endDate',
      label: 'Thời gian kết thúc',
      step: 2,
      hint: vagueTimeHint || 'Chọn ngày ở bước 2',
    });
  }

  return missing;
}

export const AI_CREATE_SNAPSHOT_PREFIX = 'prestige:aiCreateDraft:';

export function getAiCreateSnapshotKey(gParam = '') {
  const normalized = encodeGenerationIdsParam(decodeGenerationIdsParam(gParam));
  return normalized ? `${AI_CREATE_SNAPSHOT_PREFIX}${normalized}` : '';
}

function normalizeDeselectedItemsMap(raw) {
  const result = { SCHEDULE: [], TIMELINE: [], CHECKLIST: [] };
  if (!raw || typeof raw !== 'object') return result;
  for (const type of ['SCHEDULE', 'TIMELINE', 'CHECKLIST']) {
    const val = raw[type];
    const arr = Array.isArray(val) ? val : val instanceof Set ? Array.from(val) : [];
    result[type] = arr.filter((id) => typeof id === 'string' && id.trim());
  }
  return result;
}

// Matches the 24 h lifetime of generation results, after which ?g= cannot be rebuilt anyway.
export const AI_CREATE_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;

const defaultSnapshotStorage = () =>
  typeof globalThis !== 'undefined' ? globalThis.localStorage : null;

function isSnapshotExpired(savedAt, now) {
  return typeof savedAt !== 'number' || now - savedAt > AI_CREATE_SNAPSHOT_TTL_MS;
}

function pruneExpiredSnapshots(storage, now) {
  if (typeof storage.key !== 'function' || typeof storage.removeItem !== 'function') return;
  const stale = [];
  for (let i = 0; i < (storage.length || 0); i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(AI_CREATE_SNAPSHOT_PREFIX)) continue;
    try {
      if (isSnapshotExpired(JSON.parse(storage.getItem(key))?.savedAt, now)) stale.push(key);
    } catch {
      stale.push(key);
    }
  }
  stale.forEach((key) => storage.removeItem(key));
}

/**
 * Persists user inputs and deselections for an AI-create URL (?g=...) in localStorage so the
 * link also rebuilds fully in another tab. Entries expire after 24 h and expired ones are pruned
 * on every write. Never stores blobs. Swallows storage errors so the page works without storage.
 */
export function writeAiCreateSnapshot(
  gParam,
  snapshot,
  storage = defaultSnapshotStorage(),
  now = Date.now()
) {
  try {
    const key = getAiCreateSnapshotKey(gParam);
    if (!key || !storage || typeof storage.setItem !== 'function') return false;
    pruneExpiredSnapshots(storage, now);
    const payload = {
      savedAt: now,
      ...(snapshot?.bannerSets ? { bannerSets: snapshot.bannerSets } : {}),
      brief: typeof snapshot?.brief === 'string' ? snapshot.brief : '',
      formInputs:
        snapshot?.formInputs && typeof snapshot.formInputs === 'object'
          ? { ...snapshot.formInputs }
          : {},
      bannerImagePrompt:
        typeof snapshot?.bannerImagePrompt === 'string' ? snapshot.bannerImagePrompt : '',
      deselectedFieldKeys: Array.isArray(snapshot?.deselectedFieldKeys)
        ? snapshot.deselectedFieldKeys.filter((k) => typeof k === 'string')
        : snapshot?.deselectedFieldKeys instanceof Set
        ? Array.from(snapshot.deselectedFieldKeys).filter((k) => typeof k === 'string')
        : [],
      deselectedItemsByType: normalizeDeselectedItemsMap(snapshot?.deselectedItemsByType),
      selectedBannerImageId:
        typeof snapshot?.selectedBannerImageId === 'string' ? snapshot.selectedBannerImageId : '',
    };
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads a previously saved AI-create snapshot from localStorage for `?g=...`.
 * Returns null if missing, expired (and removes it), corrupt, or storage throws.
 */
export function readAiCreateSnapshot(
  gParam,
  storage = defaultSnapshotStorage(),
  now = Date.now()
) {
  try {
    const key = getAiCreateSnapshotKey(gParam);
    if (!key || !storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(key);
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (isSnapshotExpired(parsed.savedAt, now)) {
      if (typeof storage.removeItem === 'function') storage.removeItem(key);
      return null;
    }
    return {
      ...(Array.isArray(parsed.bannerSets?.versions) ? { bannerSets: parsed.bannerSets } : {}),
      brief: typeof parsed.brief === 'string' ? parsed.brief : '',
      formInputs:
        parsed.formInputs && typeof parsed.formInputs === 'object' && !Array.isArray(parsed.formInputs)
          ? { ...parsed.formInputs }
          : {},
      bannerImagePrompt:
        typeof parsed.bannerImagePrompt === 'string' ? parsed.bannerImagePrompt : '',
      deselectedFieldKeys: Array.isArray(parsed.deselectedFieldKeys)
        ? parsed.deselectedFieldKeys.filter((k) => typeof k === 'string')
        : [],
      deselectedItemsByType: normalizeDeselectedItemsMap(parsed.deselectedItemsByType),
      selectedBannerImageId:
        typeof parsed.selectedBannerImageId === 'string' ? parsed.selectedBannerImageId : '',
    };
  } catch {
    return null;
  }
}

/**
 * Computes selectedFieldKeys and selectedItemIdsByType from fetched generations + saved deselections.
 */
export function resolveSelectionsFromSnapshot(generationsByType = {}, snapshot = null, baseForm = {}) {
  if (!snapshot) {
    return { selectedFieldKeys: undefined, selectedItemIdsByType: {} };
  }
  const deselectedFields = new Set(snapshot.deselectedFieldKeys || []);
  const draftGen = generationsByType?.EVENT_DRAFT;
  const draftPreview =
    draftGen && draftGen.status === 'SUCCEEDED' && draftGen.artifact
      ? buildCopilotPreview(draftGen, { form: baseForm })
      : null;
  const selectedFieldKeys = draftPreview
    ? draftPreview.fields
        .filter((f) => f.valid && !deselectedFields.has(f.key))
        .map((f) => f.key)
    : undefined;

  const mergedForm = mergeWave1Form(baseForm, draftGen);
  const selectedItemIdsByType = {};
  for (const listType of ['SCHEDULE', 'TIMELINE', 'CHECKLIST']) {
    const gen = generationsByType?.[listType];
    if (!gen || gen.status !== 'SUCCEEDED' || !gen.artifact) continue;
    const preview = buildCopilotPreview(gen, { form: mergedForm });
    const excluded = new Set(snapshot.deselectedItemsByType?.[listType] || []);
    selectedItemIdsByType[listType] = preview.items
      .filter((it) => it.valid && !excluded.has(it.clientItemId))
      .map((it) => it.clientItemId);
  }

  return { selectedFieldKeys, selectedItemIdsByType };
}
