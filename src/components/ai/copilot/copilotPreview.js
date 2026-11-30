import { toVnWallTime, vnWallTimeToIso, vnWallTimeToMs } from '../../../lib/vnTime.js';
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

const FIELD_ORDER = Object.freeze([
  'title',
  'description',
  'category',
  'venue',
  'address',
  'city',
  'startDate',
  'endDate',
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

function formatFieldDisplayValue(key, value) {
  if (value === null || value === undefined) return '';
  if (key === 'tags' && Array.isArray(value)) {
    return value.join(', ');
  }
  if (key === 'startDate' || key === 'endDate') {
    const local = toDatetimeLocalValue(value);
    return local ? local.replace('T', ' ') : String(value);
  }
  return String(value);
}

function resolveEventWindow(form = {}, eventWindow = {}) {
  const rawStart = eventWindow?.startDate ?? form?.startDate ?? null;
  const rawEnd = eventWindow?.endDate ?? form?.endDate ?? null;
  return {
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
  const startMs = parseDateMs(item?.startTime);
  const endMs = parseDateMs(item?.endTime);

  let valid = true;
  let invalidReason = null;

  if (!item || typeof item.title !== 'string' || !item.title.trim()) {
    valid = false;
    invalidReason = 'MISSING_TITLE';
  } else if (startMs === null || endMs === null) {
    valid = false;
    invalidReason = 'INVALID_DATE';
  } else if (endMs <= startMs) {
    valid = false;
    invalidReason = 'END_BEFORE_OR_EQUAL_START';
  } else if (
    (window.startMs !== null && startMs < window.startMs) ||
    (window.endMs !== null && endMs > window.endMs)
  ) {
    valid = false;
    invalidReason = 'OUTSIDE_EVENT_WINDOW';
  }

  const clientItemId = typeof item?.clientItemId === 'string' ? item.clientItemId : '';
  const warnings = [];
  if (clientItemId && overlapIds.has(clientItemId)) {
    warnings.push('SCHEDULE_OVERLAP');
  }

  return { valid, invalidReason, warnings };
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
    const deadlineMs = parseDateMs(form.registrationDeadline);

    const hasStart = artifact.startDate !== undefined && artifact.startDate !== null;
    const hasEnd = artifact.endDate !== undefined && artifact.endDate !== null;

    const startInvalidFormat = hasStart && parseDateMs(artifact.startDate) === null;
    const endInvalidFormat = hasEnd && parseDateMs(artifact.endDate) === null;
    const rangeInvalid =
      effectiveStartMs !== null && effectiveEndMs !== null && effectiveEndMs <= effectiveStartMs;
    const deadlineInvalid =
      hasStart && effectiveStartMs !== null && deadlineMs !== null && deadlineMs > effectiveStartMs;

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
      } else if (key === 'startDate') {
        if (startInvalidFormat) {
          valid = false;
          invalidReason = 'INVALID_DATE';
        } else if (rangeInvalid) {
          valid = false;
          invalidReason = 'END_BEFORE_OR_EQUAL_START';
        } else if (deadlineInvalid) {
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

      items.push({
        clientItemId,
        item: { ...item, clientItemId },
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
      key === 'startDate' || key === 'endDate'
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
  const origStart = currentForm.startDate;
  const origEnd = currentForm.endDate;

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

    if (field.key === 'startDate' || field.key === 'endDate') {
      const localVal = toDatetimeLocalValue(field.value);
      if (!localVal) {
        excludedInvalidKeys.push(field.key);
        continue;
      }
      baseForm[field.key] = localVal;
      if (field.key === 'startDate') appliedStartFromAi = true;
      if (field.key === 'endDate') appliedEndFromAi = true;
    } else if (field.key === 'category') {
      baseForm.category = String(field.value).trim().toUpperCase();
    } else {
      baseForm[field.key] = field.value;
    }
    appliedFieldKeys.push(field.key);
  }

  // AC-23: Re-validate merged date constraints after selection and editedKeys filtering
  if (appliedStartFromAi || appliedEndFromAi) {
    const rejectAppliedDate = (key) => {
      if (key === 'startDate') {
        if (hasOrigStart) baseForm.startDate = origStart;
        else delete baseForm.startDate;
        appliedStartFromAi = false;
      } else if (key === 'endDate') {
        if (hasOrigEnd) baseForm.endDate = origEnd;
        else delete baseForm.endDate;
        appliedEndFromAi = false;
      }
      const idx = appliedFieldKeys.indexOf(key);
      if (idx !== -1) appliedFieldKeys.splice(idx, 1);
      if (!excludedInvalidKeys.includes(key)) excludedInvalidKeys.push(key);
    };

    const deadlineMs = parseDateMs(baseForm.registrationDeadline);
    const mergedStartBeforeDeadlineCheck = parseDateMs(baseForm.startDate);
    if (
      appliedStartFromAi &&
      mergedStartBeforeDeadlineCheck !== null &&
      deadlineMs !== null &&
      deadlineMs > mergedStartBeforeDeadlineCheck
    ) {
      rejectAppliedDate('startDate');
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
    const mapped = acceptedItems.map((it, idx) => ({
      id: it.clientItemId,
      clientItemId: it.clientItemId,
      sourceClientItemId: it.clientItemId,
      generationId: preview.generationId ?? null,
      title: it.title,
      description: it.description ?? '',
      speaker: it.speaker ?? '',
      location: it.location ?? '',
      startTime: it.startTime,
      endTime: it.endTime,
      sortOrder: Number.isInteger(it.sortOrder) ? it.sortOrder : idx,
      icon: 'schedule',
    }));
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
