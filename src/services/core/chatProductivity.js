export const DEFAULT_AUTO_AWAY_FORM = {
  enabled: false,
  scheduleEnabled: false,
  startTime: '22:00',
  endTime: '07:30',
  timezone: 'Asia/Ho_Chi_Minh',
  messageBody: '',
};

/**
 * Normalize response from chatService.getQuickReplies() or raw backend payload
 * Supports both { quickReplies, suggestedDefaults } and { items, suggestedDefaults }
 */
export function normalizeQuickRepliesPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { quickReplies: [], suggestedDefaults: [] };
  }
  const list = Array.isArray(payload.quickReplies)
    ? payload.quickReplies
    : Array.isArray(payload.items)
    ? payload.items
    : [];
  const suggestedDefaults = Array.isArray(payload.suggestedDefaults)
    ? payload.suggestedDefaults
    : [];
  return { quickReplies: list, suggestedDefaults };
}

/**
 * Normalize response from chatService.seedDefaultQuickReplies()
 * Supports direct array return or { quickReplies } / { items }
 */
export function normalizeSeededQuickReplies(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.quickReplies)) return payload.quickReplies;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

/**
 * Normalize response from chatService.createQuickReply() / updateQuickReply()
 * Supports direct record object or { quickReply } / { item }
 */
export function normalizeSingleQuickReply(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const record = payload.quickReply || payload.item || payload;
  if (!record || typeof record !== 'object' || !record.id) return null;
  return record;
}

/**
 * Normalize response from chatService.getAutoAwaySettings() / updateAutoAwaySettings()
 * Supports direct settings object or { settings }
 */
export function normalizeAutoAwaySettings(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const settings = payload.settings && typeof payload.settings === 'object' ? payload.settings : payload;
  if (
    settings.enabled === undefined &&
    settings.schedule_enabled === undefined &&
    settings.message_body === undefined
  ) {
    return null;
  }
  return settings;
}

/**
 * Convert normalized Auto-away settings object into form state for the modal
 */
export function autoAwaySettingsToForm(settings) {
  const normalized = normalizeAutoAwaySettings(settings);
  if (!normalized) return { ...DEFAULT_AUTO_AWAY_FORM };
  return {
    enabled: Boolean(normalized.enabled),
    scheduleEnabled: Boolean(normalized.schedule_enabled),
    startTime: normalized.start_time || DEFAULT_AUTO_AWAY_FORM.startTime,
    endTime: normalized.end_time || DEFAULT_AUTO_AWAY_FORM.endTime,
    timezone: normalized.timezone || DEFAULT_AUTO_AWAY_FORM.timezone,
    messageBody: normalized.message_body || '',
  };
}

function parseTimeHHMM(value) {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return {
    hours,
    minutes,
    totalMinutes: hours * 60 + minutes,
  };
}

function isValidTimezone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function getCurrentMinutesInTimezone(timezone, nowDate) {
  const safeTz = isValidTimezone(timezone) ? timezone : DEFAULT_AUTO_AWAY_FORM.timezone;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(nowDate);
  const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minutePart = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return Number(hourPart) * 60 + Number(minutePart);
}

/**
 * Check if `nowInput` falls within [startTime, endTime) in `timezone`.
 * Supports both same-day (start < end) and overnight (start > end) windows.
 */
export function isWithinScheduleWindow(
  startTime,
  endTime,
  timezone = DEFAULT_AUTO_AWAY_FORM.timezone,
  nowInput = Date.now()
) {
  const start = parseTimeHHMM(startTime);
  const end = parseTimeHHMM(endTime);
  if (!start || !end) return false;
  if (start.totalMinutes === end.totalMinutes) return false;

  const nowDate = nowInput instanceof Date ? nowInput : new Date(nowInput);
  if (Number.isNaN(nowDate.getTime())) return false;

  const currentMinutes = getCurrentMinutesInTimezone(timezone, nowDate);
  if (start.totalMinutes < end.totalMinutes) {
    return currentMinutes >= start.totalMinutes && currentMinutes < end.totalMinutes;
  }
  // Overnight window (e.g. 22:00 -> 07:30)
  return currentMinutes >= start.totalMinutes || currentMinutes < end.totalMinutes;
}

/**
 * Evaluate whether Auto-away is currently active at `nowInput` (timestamp or Date)
 * matching Backend formula: enabled === true || (schedule_enabled === true && in [start, end))
 */
export function isAutoAwayCurrentlyActive(settings, nowInput = Date.now()) {
  const normalized = normalizeAutoAwaySettings(settings);
  if (!normalized) return false;
  if (normalized.enabled === true) return true;
  const scheduleEnabled =
    normalized.schedule_enabled === true || normalized.scheduleEnabled === true;
  if (scheduleEnabled) {
    return isWithinScheduleWindow(
      normalized.start_time || normalized.startTime,
      normalized.end_time || normalized.endTime,
      normalized.timezone || DEFAULT_AUTO_AWAY_FORM.timezone,
      nowInput
    );
  }
  return false;
}

