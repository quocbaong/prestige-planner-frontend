import { vnToday, vnWallTimeToIso, vnWallTimeToMs } from '../../lib/vnTime.js';
/**
 * Pure planner and executor for idempotent CreateEventPage draft saving.
 *
 * Keeps all logic pure (no DOM, no React, no Vite aliases) so it runs
 * identically in the browser and under `node --test`.
 *
 * References:
 * - Business Spec §9 step 5, §19.2, AC-24, AC-25
 * - Plan §8.2 (partial save + retry missing items)
 * - API Contract §16 (event-owner-save.openapi.json)
 */

const KEY_MAX_LENGTH = 64;

function generateSessionId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 8);
  return `${timePart}${randPart}`.slice(0, 12);
}

function sanitizeKeySegment(value) {
  const cleaned = String(value ?? '').replace(/[^A-Za-z0-9._:-]/g, '_');
  return cleaned || 'item';
}

function hashShort(value) {
  let hash = 2166136261;
  const str = String(value ?? '');
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildEventIdempotencyKey(sessionId) {
  const safeSession = sanitizeKeySegment(sessionId).slice(0, 50);
  return `create:${safeSession}`.slice(0, KEY_MAX_LENGTH);
}

export function buildItemIdempotencyKey(kind, sessionId, clientItemId) {
  const safeKind = sanitizeKeySegment(kind);
  const safeSession = sanitizeKeySegment(sessionId);
  const prefix = `${safeKind}:${safeSession}:`;
  const rawSegment = sanitizeKeySegment(clientItemId);
  const maxSegmentLen = Math.max(1, KEY_MAX_LENGTH - prefix.length);

  if (rawSegment.length <= maxSegmentLen) {
    return `${prefix}${rawSegment}`;
  }

  const suffix = `-${hashShort(clientItemId)}`;
  const headLen = Math.max(1, maxSegmentLen - suffix.length);
  return `${prefix}${rawSegment.slice(0, headLen)}${suffix}`.slice(0, KEY_MAX_LENGTH);
}

function toIsoOrUndefined(value) {
  return vnWallTimeToIso(value);
}

function resolveScheduleWindow(item, eventDateStr) {
  // A clock-only AI item belongs to start day + dayOffset (0 = first event day).
  const offset = Number.isInteger(item?.dayOffset) && item.dayOffset > 0 ? item.dayOffset : 0;
  const baseDate = eventDateStr || vnToday();
  const fallbackDate = offset
    ? (() => {
        const [y, m, d] = baseDate.slice(0, 10).split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
      })()
    : baseDate;

  const parseEndpoint = (raw, defaultTime) => {
    if (typeof raw === 'string' && raw.includes('T')) {
      const ms = vnWallTimeToMs(raw);
      if (ms !== null) return new Date(ms).toISOString();
    }
    const timePart = typeof raw === 'string' && raw.trim() ? raw.trim() : defaultTime;
    return vnWallTimeToIso(`${fallbackDate}T${timePart}`) || vnWallTimeToIso(`${fallbackDate}T${defaultTime}`);
  };

  const startIso = parseEndpoint(item?.startTime || item?.startClock, '08:00');
  let endIso = parseEndpoint(item?.endTime || item?.endClock, '09:00');
  if (new Date(startIso) >= new Date(endIso)) {
    endIso = new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();
  }

  return { startIso, endIso };
}

function ensureUniqueKey(baseKey, usedKeys) {
  if (!usedKeys.has(baseKey)) {
    usedKeys.add(baseKey);
    return baseKey;
  }
  let counter = 2;
  while (counter < 1000) {
    const suffix = `-${counter}`;
    const candidate = `${baseKey.slice(0, KEY_MAX_LENGTH - suffix.length)}${suffix}`;
    if (!usedKeys.has(candidate)) {
      usedKeys.add(candidate);
      return candidate;
    }
    counter += 1;
  }
  return baseKey;
}

function clonePayload(payload) {
  if (!payload || typeof payload !== 'object') return payload ?? null;
  if (typeof globalThis.structuredClone === 'function') {
    try {
      return globalThis.structuredClone(payload);
    } catch {
      // fall through to JSON clone
    }
  }
  return JSON.parse(JSON.stringify(payload));
}

/**
 * Creates a deterministic save session containing stable Idempotency-Keys
 * for the Event and every schedule, timeline, and checklist item.
 */
export function createSaveSession({
  sessionId = generateSessionId(),
  schedules = [],
  timelines = [],
  checklistItems = [],
  ticketTypes = [],
  eventDateStr,
} = {}) {
  const normalizedSessionId = sanitizeKeySegment(sessionId).slice(0, 24) || generateSessionId();
  const eventKey = buildEventIdempotencyKey(normalizedSessionId);
  const usedKeys = new Set([eventKey]);
  const items = [];

  (Array.isArray(schedules) ? schedules : []).forEach((s, idx) => {
    if (!s || typeof s.title !== 'string' || !s.title.trim()) return;
    const clientItemId = String(s.clientItemId || s.id || `sch-${idx}`);
    const key = ensureUniqueKey(
      buildItemIdempotencyKey('schedule', normalizedSessionId, clientItemId),
      usedKeys
    );
    const { startIso, endIso } = resolveScheduleWindow(s, eventDateStr);
    const payload = {
      title: s.title.trim(),
      icon: s.icon || 'schedule',
      startTime: startIso,
      endTime: endIso,
      sortOrder: Number.isInteger(s.sortOrder) ? s.sortOrder : idx,
    };
    if (s.description?.trim()) payload.description = s.description.trim();
    if (s.speaker?.trim()) payload.speaker = s.speaker.trim();
    if (s.location?.trim()) payload.location = s.location.trim();

    items.push({
      kind: 'schedule',
      clientItemId,
      key,
      status: 'pending',
      ownerId: null,
      payload,
      error: null,
    });
  });

  (Array.isArray(timelines) ? timelines : []).forEach((t, idx) => {
    if (!t || typeof t.title !== 'string' || !t.title.trim()) return;
    const clientItemId = String(t.clientItemId || t.id || `tl-${idx}`);
    const key = ensureUniqueKey(
      buildItemIdempotencyKey('timeline', normalizedSessionId, clientItemId),
      usedKeys
    );
    const dueDate = toIsoOrUndefined(t.endTime ?? t.startTime ?? t.dueDate);
    const payload = {
      title: t.title.trim(),
      status: 'PENDING',
      progress: 0,
    };
    if (t.description?.trim()) payload.description = t.description.trim();
    if (dueDate) payload.dueDate = dueDate;

    items.push({
      kind: 'timeline',
      clientItemId,
      key,
      status: 'pending',
      ownerId: null,
      payload,
      error: null,
    });
  });

  (Array.isArray(checklistItems) ? checklistItems : []).forEach((c, idx) => {
    if (!c || typeof c.title !== 'string' || !c.title.trim()) return;
    const clientItemId = String(c.clientItemId || c.id || `chk-${idx}`);
    const key = ensureUniqueKey(
      buildItemIdempotencyKey('checklist', normalizedSessionId, clientItemId),
      usedKeys
    );
    const dueDate = toIsoOrUndefined(c.dueAt || c.dueDate);
    const noteParts = [];
    if (typeof c.note === 'string' && c.note.trim()) {
      noteParts.push(c.note.trim());
    }
    const assignee =
      typeof c.assigneeSuggestion === 'string' && c.assigneeSuggestion.trim()
        ? c.assigneeSuggestion.trim()
        : typeof c.assignee === 'string' && c.assignee.trim()
        ? c.assignee.trim()
        : '';
    if (assignee) {
      noteParts.push(`Phụ trách: ${assignee}`);
    }
    if (typeof c.category === 'string' && c.category.trim()) {
      noteParts.push(`Nhóm: ${c.category.trim()}`);
    }
    const note = noteParts.length > 0 ? noteParts.join(' · ') : undefined;
    const payload = {
      title: c.title.trim(),
    };
    if (dueDate) payload.dueDate = dueDate;
    if (note) payload.note = note;

    items.push({
      kind: 'checklist',
      clientItemId,
      key,
      status: 'pending',
      ownerId: null,
      payload,
      error: null,
    });
  });

  (Array.isArray(ticketTypes) ? ticketTypes : []).forEach((tt, idx) => {
    if (!tt || typeof tt.name !== 'string' || !tt.name.trim()) return;
    const totalQuantity = parseInt(tt.totalQuantity, 10);
    if (!Number.isFinite(totalQuantity) || totalQuantity <= 0) return;
    const clientItemId = String(tt.clientItemId || tt.id || `tt-${idx}`);
    const key = ensureUniqueKey(
      buildItemIdempotencyKey('ticket', normalizedSessionId, clientItemId),
      usedKeys
    );
    const payload = {
      name: tt.name.trim(),
      price: Number(tt.price) || 0,
      totalQuantity,
      maxPerOrder: Math.max(1, parseInt(tt.maxPerOrder || 5, 10) || 5),
    };
    if (tt.description?.trim()) payload.description = tt.description.trim();
    if (tt.saleStartDate) payload.saleStartDate = tt.saleStartDate;
    if (tt.saleEndDate) payload.saleEndDate = tt.saleEndDate;

    items.push({
      kind: 'ticketType',
      clientItemId,
      key,
      status: 'pending',
      ownerId: null,
      payload,
      error: null,
    });
  });

  return {
    sessionId: normalizedSessionId,
    eventKey,
    eventId: null,
    eventVersion: null,
    createOutcome: 'idle',
    eventPayload: null,
    bannerMissing: false,
    items,
  };
}

export function isNetworkOrTimeoutError(err) {
  if (!err || typeof err !== 'object') return false;
  const status = err.response?.status;
  if (status === 408 || status === 504) return true;
  if (status !== undefined && status !== null) return false;
  return (
    err.code === 'ECONNABORTED' ||
    err.code === 'ERR_NETWORK' ||
    err.code === 'ETIMEDOUT' ||
    err.isNetworkError === true ||
    !err.response
  );
}

/**
 * Returns true when an error from createEvent leaves the server outcome unknown
 * (network error, timeout, 408, or any 5xx). In this state the client MUST NOT
 * generate a new Idempotency-Key and must retry with the exact same key & payload.
 */
export function isUnknownCreateOutcomeError(err) {
  if (isNetworkOrTimeoutError(err)) return true;
  const status = err?.response?.status;
  return typeof status === 'number' && status >= 500 && status < 600;
}

/**
 * Returns true only when it is safe to discard the current session and generate
 * a new Idempotency-Key (i.e. no session yet, never attempted, or definitively
 * rejected by a non-408/non-409 4xx proving nothing was created).
 */
export function canRekeySaveSession(session) {
  if (!session) return true;
  if (session.eventId) return false;
  const outcome = session.createOutcome || 'idle';
  return outcome === 'idle' || outcome === 'rejected';
}

/**
 * Returns true when form/schedule/timeline/checklist edits must be locked
 * (either the Event already exists or a create request has an unknown/conflict outcome).
 */
export function isSessionLocked(session) {
  if (!session) return false;
  if (session.eventId) return true;
  return session.createOutcome === 'unknown' || session.createOutcome === 'conflict';
}

/**
 * Resolves the session to use for a submit/retry attempt.
 * - Preserves the existing session (key, eventPayload snapshot, items, eventId)
 *   whenever the Event was already created or the create outcome is unknown/conflict.
 * - Rebuilds a fresh session & item list from current state when no session exists
 *   or after a definitive rejection (so removed/added items are always up to date).
 */
export function prepareSaveSession({
  currentSession,
  sessionId,
  schedules = [],
  timelines = [],
  checklistItems = [],
  ticketTypes = [],
  eventDateStr,
} = {}) {
  if (currentSession && !canRekeySaveSession(currentSession)) {
    return currentSession;
  }
  return createSaveSession({
    sessionId,
    schedules,
    timelines,
    checklistItems,
    ticketTypes,
    eventDateStr,
  });
}

export function extractOwnerApiError(err) {
  const status = err?.response?.status ?? null;
  const data = err?.response?.data;
  const code = data?.code || err?.apiError?.code || err?.code || null;
  const serverMessage =
    data?.message || data?.error || err?.apiError?.message || err?.message || '';

  let message = serverMessage;
  if (status === 403) {
    message = serverMessage || 'Bạn không có quyền thực hiện thao tác này (403).';
  } else if (status === 404) {
    message = serverMessage || 'Không tìm thấy sự kiện hoặc bạn không phải chủ sở hữu (404).';
  } else if (status === 409 && code === 'IDEMPOTENCY_CONFLICT') {
    message = 'Khóa idempotency đã được dùng cho dữ liệu khác (409).';
  } else if (!message) {
    message = 'Không thể lưu dữ liệu. Vui lòng thử lại.';
  }

  return {
    status,
    code,
    message,
    isPermissionOrNotFound: status === 403 || status === 404,
    isNetworkOrTimeout: isNetworkOrTimeoutError(err),
  };
}

export function countPendingItems(session) {
  if (!session || !Array.isArray(session.items)) return 0;
  return session.items.filter((item) => item.status !== 'saved').length;
}

export function getPartialSaveMessage(pendingCount) {
  return `Đã lưu sự kiện, còn ${pendingCount} mục chưa lưu`;
}

async function sendChildItem(eventId, item, services) {
  if (item.kind === 'schedule') {
    return services.scheduleService.createSchedule(eventId, item.payload, item.key);
  }
  if (item.kind === 'timeline') {
    return services.timelineService.createTimeline(eventId, item.payload, item.key);
  }
  if (item.kind === 'checklist') {
    return services.checklistService.createChecklistItem(eventId, item.payload, item.key);
  }
  if (item.kind === 'ticketType') {
    return services.ticketTypeService.createTicketType(eventId, item.payload, item.key);
  }
  throw new Error(`Unsupported draft item kind: ${item.kind}`);
}

/**
 * Executes or resumes a draft save session.
 *
 * - Creates the Event once using `session.eventKey`. If `session.eventId` is already set,
 *   never creates a second Event.
 * - Sends only items whose status is not `'saved'`, each with its own stable `item.key`.
 * - Never retries 403/404 or switches credentials.
 * - Returns `{ session, status, eventCreatedNow, savedCount, failedCount, pendingCount, error }`.
 */
export async function executeDraftSave({
  session,
  eventPayload,
  services,
  bannerMissing = false,
}) {
  const previousCreateOutcome = session?.createOutcome || 'idle';
  const useStoredSnapshot =
    !session?.eventId &&
    (previousCreateOutcome === 'unknown' || previousCreateOutcome === 'conflict') &&
    Boolean(session?.eventPayload);

  let nextSession = {
    ...session,
    bannerMissing:
      session?.eventId || useStoredSnapshot
        ? Boolean(session?.bannerMissing)
        : Boolean(bannerMissing),
    items: (session.items || []).map((item) => ({ ...item })),
  };

  let eventCreatedNow = false;

  if (!nextSession.eventId) {
    const payloadToSend = useStoredSnapshot
      ? nextSession.eventPayload
      : clonePayload(eventPayload);

    if (!useStoredSnapshot && payloadToSend) {
      nextSession.eventPayload = payloadToSend;
    }

    try {
      const res = await services.eventService.createEvent(payloadToSend, nextSession.eventKey);
      const createdId = res?.data?.id ?? res?.id ?? null;
      if (!createdId) {
        nextSession.createOutcome = 'unknown';
        return {
          session: nextSession,
          status: 'failed',
          eventCreatedNow: false,
          savedCount: 0,
          failedCount: 0,
          pendingCount: countPendingItems(nextSession),
          error: {
            status: null,
            code: 'MISSING_EVENT_ID',
            message: 'Không nhận được mã sự kiện từ máy chủ.',
            isPermissionOrNotFound: false,
            isNetworkOrTimeout: false,
          },
        };
      }
      const createdVersion = res?.data?.version ?? res?.version ?? 0;
      nextSession.eventId = createdId;
      nextSession.eventVersion = createdVersion;
      nextSession.createOutcome = 'created';
      eventCreatedNow = true;
    } catch (err) {
      const errInfo = extractOwnerApiError(err);
      if (errInfo.status === 409 && errInfo.code === 'IDEMPOTENCY_CONFLICT') {
        nextSession.createOutcome = 'conflict';
      } else if (previousCreateOutcome === 'unknown' || previousCreateOutcome === 'conflict') {
        nextSession.createOutcome = previousCreateOutcome;
      } else if (isUnknownCreateOutcomeError(err)) {
        nextSession.createOutcome = 'unknown';
      } else {
        nextSession.createOutcome = 'rejected';
      }
      return {
        session: nextSession,
        status: 'failed',
        eventCreatedNow: false,
        savedCount: 0,
        failedCount: 0,
        pendingCount: countPendingItems(nextSession),
        error: errInfo,
      };
    }
  }

  let firstItemError = null;

  for (let i = 0; i < nextSession.items.length; i += 1) {
    const item = nextSession.items[i];
    if (item.status === 'saved') {
      continue;
    }

    try {
      const res = await sendChildItem(nextSession.eventId, item, services);
      const ownerId = res?.data?.id ?? res?.id ?? null;
      nextSession.items[i] = {
        ...item,
        status: 'saved',
        ownerId,
        error: null,
      };
    } catch (err) {
      const errInfo = extractOwnerApiError(err);
      if (!firstItemError) {
        firstItemError = errInfo;
      }
      nextSession.items[i] = {
        ...item,
        status: 'failed',
        error: errInfo,
      };
    }
  }

  const savedCount = nextSession.items.filter((item) => item.status === 'saved').length;
  const failedCount = nextSession.items.filter((item) => item.status === 'failed').length;
  const pendingCount = countPendingItems(nextSession);

  return {
    session: nextSession,
    status: pendingCount === 0 ? 'completed' : 'partial',
    eventCreatedNow,
    savedCount,
    failedCount,
    pendingCount,
    error: firstItemError,
  };
}

/**
 * Retries uploading a composited banner file and attaching it to an already-created Event
 * via PUT /organizer/events/{id} { bannerUrl, expectedVersion }.
 */
export async function retryBannerUpload({
  eventId,
  expectedVersion = 0,
  bannerFile,
  includeThumbnail = false,
  services,
}) {
  if (!eventId || !bannerFile) {
    return {
      ok: false,
      error: {
        status: null,
        code: 'MISSING_BANNER_RETRY_INPUT',
        message: 'Thiếu mã sự kiện hoặc tệp banner để tải lại.',
        isPermissionOrNotFound: false,
        isNetworkOrTimeout: false,
      },
    };
  }

  try {
    const uploadRes = await services.eventService.uploadEventMedia(bannerFile);
    const rawUrl = uploadRes?.data?.url ?? uploadRes?.url;
    if (!rawUrl) {
      return {
        ok: false,
        error: {
          status: null,
          code: 'MISSING_MEDIA_URL',
          message: 'Không nhận được đường dẫn banner sau khi tải lên.',
          isPermissionOrNotFound: false,
          isNetworkOrTimeout: false,
        },
      };
    }

    const bannerUrl =
      typeof services.eventService.resolveMediaUrl === 'function'
        ? services.eventService.resolveMediaUrl(rawUrl)
        : rawUrl;

    const updatePayload = {
      bannerUrl,
      expectedVersion: expectedVersion ?? 0,
    };
    if (includeThumbnail) {
      updatePayload.thumbnailUrl = bannerUrl;
    }

    const updateRes = await services.eventService.updateEvent(eventId, updatePayload);
    const nextVersion =
      updateRes?.data?.version ?? updateRes?.version ?? (expectedVersion ?? 0) + 1;

    return {
      ok: true,
      bannerUrl,
      eventVersion: nextVersion,
    };
  } catch (err) {
    return {
      ok: false,
      error: extractOwnerApiError(err),
    };
  }
}

/**
 * Resolves whether the UI must still offer 'Thử tải banner lại' after a save attempt.
 * Uses `session.bannerMissing` as the single source of truth so stale React state
 * from the same submit handler or a subsequent child-item retry never triggers false retries.
 */
export function resolvePostSaveBannerState({
  session,
  hasAppliedBanner = false,
} = {}) {
  const isBannerMissing = Boolean(session?.bannerMissing);
  return {
    isBannerMissing,
    shouldOfferBannerRetry: Boolean(session?.eventId && hasAppliedBanner && isBannerMissing),
  };
}

/**
 * Applies a successful banner upload retry to the save session and reports
 * whether the entire draft save (event + banner + all child items) is now complete.
 */
export function applyBannerRetrySuccess(session, { eventVersion } = {}) {
  if (!session) {
    return {
      session: null,
      pendingCount: 0,
      isCompleted: false,
    };
  }
  const nextSession = {
    ...session,
    eventVersion: eventVersion ?? session.eventVersion,
    bannerMissing: false,
  };
  const pendingCount = countPendingItems(nextSession);
  return {
    session: nextSession,
    pendingCount,
    isCompleted: Boolean(nextSession.eventId) && pendingCount === 0,
  };
}
