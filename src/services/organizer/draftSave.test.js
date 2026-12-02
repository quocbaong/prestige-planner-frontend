import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSaveSession,
  prepareSaveSession,
  canRekeySaveSession,
  isSessionLocked,
  isUnknownCreateOutcomeError,
  executeDraftSave,
  getPartialSaveMessage,
  retryBannerUpload,
  resolvePostSaveBannerState,
  applyBannerRetrySuccess,
} from './draftSave.js';
import { buildBannerUploadFile } from '../../components/ai/copilot/banner/bannerState.js';

function makeEventPayload() {
  return {
    title: 'Hội thảo AI 2026',
    description: 'Mô tả sự kiện',
    category: 'TECH',
    venue: 'Hội trường A',
    address: '12 Nguyễn Huệ',
    city: 'TP.HCM',
    startDate: '2026-12-05T02:00:00.000Z',
    endDate: '2026-12-05T10:00:00.000Z',
    timezone: 'Asia/Ho_Chi_Minh',
  };
}

test('createSaveSession builds deterministic keys per session and maps schedule/timeline/checklist payloads', () => {
  const session = createSaveSession({
    sessionId: 'sess123',
    eventDateStr: '2026-12-05',
    schedules: [
      {
        clientItemId: 'sch-1',
        title: 'Khai mạc',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
        sortOrder: 0,
      },
    ],
    timelines: [
      {
        clientItemId: 'tl-1',
        title: 'Chốt địa điểm',
        description: 'Ký hợp đồng',
        startTime: '2026-12-01T02:00:00.000Z',
        endTime: '2026-12-02T02:00:00.000Z',
      },
    ],
    checklistItems: [
      {
        clientItemId: 'chk-1',
        title: 'Kiểm tra âm thanh',
        dueAt: '2026-12-04T08:00:00.000Z',
        category: 'Kỹ thuật',
      },
    ],
  });

  assert.equal(session.eventKey, 'create:sess123');
  assert.equal(session.eventId, null);
  assert.equal(session.items.length, 3);

  assert.deepEqual(
    session.items.map((i) => ({ kind: i.kind, key: i.key, status: i.status })),
    [
      { kind: 'schedule', key: 'schedule:sess123:sch-1', status: 'pending' },
      { kind: 'timeline', key: 'timeline:sess123:tl-1', status: 'pending' },
      { kind: 'checklist', key: 'checklist:sess123:chk-1', status: 'pending' },
    ]
  );

  assert.deepEqual(session.items[1].payload, {
    title: 'Chốt địa điểm',
    description: 'Ký hợp đồng',
    dueDate: '2026-12-02T02:00:00.000Z',
    status: 'PENDING',
    progress: 0,
  });

  assert.deepEqual(session.items[2].payload, {
    title: 'Kiểm tra âm thanh',
    dueDate: '2026-12-04T08:00:00.000Z',
    note: 'Nhóm: Kỹ thuật',
  });
});

test('Decision 35d-5: createSaveSession preserves checklist assigneeSuggestion, category, note and converts dueAt via vnTime', () => {
  const session = createSaveSession({
    sessionId: 'chk35d5',
    checklistItems: [
      {
        clientItemId: 'chk-full',
        title: 'Kiểm tra micro',
        dueAt: '2026-12-04T09:00',
        assigneeSuggestion: 'Nguyễn Văn A',
        category: 'Âm thanh',
        note: 'Chuẩn bị 4 micro không dây',
      },
      {
        clientItemId: 'chk-due-fallback',
        title: 'In thẻ khách mời',
        dueAt: '',
        dueDate: '2026-12-03T17:30',
        assigneeSuggestion: 'Ban lễ tân',
      },
    ],
  });

  assert.deepEqual(session.items[0].payload, {
    title: 'Kiểm tra micro',
    dueDate: '2026-12-04T02:00:00.000Z',
    note: 'Chuẩn bị 4 micro không dây · Phụ trách: Nguyễn Văn A · Nhóm: Âm thanh',
  });
  assert.deepEqual(session.items[1].payload, {
    title: 'In thẻ khách mời',
    dueDate: '2026-12-03T10:30:00.000Z',
    note: 'Phụ trách: Ban lễ tân',
  });
});

test('AC-24: when item 2 of 3 fails, retry sends only item 2 with the same key and never creates a second Event', async () => {
  const session = createSaveSession({
    sessionId: 'ac24',
    schedules: [
      {
        clientItemId: 'item-1',
        title: 'Mục 1',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
      },
    ],
    timelines: [
      {
        clientItemId: 'item-2',
        title: 'Mục 2',
        startTime: '2026-12-01T02:00:00.000Z',
      },
    ],
    checklistItems: [
      {
        clientItemId: 'item-3',
        title: 'Mục 3',
        dueAt: '2026-12-04T02:00:00.000Z',
        category: 'Hậu cần',
      },
    ],
  });

  const calls = [];
  let timelineAttempts = 0;

  const services = {
    eventService: {
      createEvent: async (payload, key) => {
        calls.push({ op: 'createEvent', key });
        return { data: { id: 'evt-999' } };
      },
    },
    scheduleService: {
      createSchedule: async (eventId, payload, key) => {
        calls.push({ op: 'createSchedule', eventId, key, title: payload.title });
        return { data: { id: 'sch-owner-1' } };
      },
    },
    timelineService: {
      createTimeline: async (eventId, payload, key) => {
        timelineAttempts += 1;
        calls.push({ op: 'createTimeline', eventId, key, attempt: timelineAttempts });
        if (timelineAttempts === 1) {
          const err = new Error('Gateway Timeout');
          err.response = { status: 504, data: { message: 'Timeout' } };
          throw err;
        }
        return { data: { id: 'tl-owner-2' } };
      },
    },
    checklistService: {
      createChecklistItem: async (eventId, payload, key) => {
        calls.push({ op: 'createChecklistItem', eventId, key, title: payload.title });
        return { data: { id: 'chk-owner-3' } };
      },
    },
  };

  const firstRun = await executeDraftSave({
    session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(firstRun.status, 'partial');
  assert.equal(firstRun.session.eventId, 'evt-999');
  assert.equal(firstRun.pendingCount, 1);
  assert.equal(getPartialSaveMessage(firstRun.pendingCount), 'Đã lưu sự kiện, còn 1 mục chưa lưu');
  assert.deepEqual(
    firstRun.session.items.map((i) => i.status),
    ['saved', 'failed', 'saved']
  );

  // Clear call log before retry
  calls.length = 0;

  const retryRun = await executeDraftSave({
    session: firstRun.session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(retryRun.status, 'completed');
  assert.equal(retryRun.session.eventId, 'evt-999');
  assert.equal(retryRun.pendingCount, 0);
  assert.deepEqual(calls, [
    {
      op: 'createTimeline',
      eventId: 'evt-999',
      key: 'timeline:ac24:item-2',
      attempt: 2,
    },
  ]);
});

test('network error on createEvent preserves eventKey and retries with identical Idempotency-Key', async () => {
  const session = createSaveSession({
    sessionId: 'net1',
    schedules: [],
    timelines: [],
    checklistItems: [],
  });

  const keysSeen = [];
  let attempts = 0;
  const services = {
    eventService: {
      createEvent: async (_payload, key) => {
        attempts += 1;
        keysSeen.push(key);
        if (attempts === 1) {
          const err = new Error('Network Error');
          err.code = 'ERR_NETWORK';
          throw err;
        }
        return { data: { id: 'evt-created-after-retry' } };
      },
    },
    scheduleService: { createSchedule: async () => ({}) },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  const firstAttempt = await executeDraftSave({
    session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(firstAttempt.status, 'failed');
  assert.equal(firstAttempt.session.eventId, null);
  assert.equal(firstAttempt.session.eventKey, 'create:net1');
  assert.equal(firstAttempt.error.isNetworkOrTimeout, true);

  const secondAttempt = await executeDraftSave({
    session: firstAttempt.session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(secondAttempt.status, 'completed');
  assert.equal(secondAttempt.session.eventId, 'evt-created-after-retry');
  assert.deepEqual(keysSeen, ['create:net1', 'create:net1']);
});

test('AC-25: 403/404 from owner API is returned as an error and never retried with other credentials', async () => {
  const session = createSaveSession({
    sessionId: 'authz1',
    schedules: [
      {
        clientItemId: 'sch-1',
        title: 'Phiên 1',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
      },
    ],
  });

  let createCalls = 0;
  let scheduleCalls = 0;

  const services = {
    eventService: {
      createEvent: async () => {
        createCalls += 1;
        return { data: { id: 'evt-owned' } };
      },
    },
    scheduleService: {
      createSchedule: async () => {
        scheduleCalls += 1;
        const err = new Error('Forbidden');
        err.response = { status: 403, data: { message: 'Không có quyền truy cập sự kiện này' } };
        throw err;
      },
    },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  const result = await executeDraftSave({
    session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(createCalls, 1);
  assert.equal(scheduleCalls, 1);
  assert.equal(result.status, 'partial');
  assert.equal(result.error.status, 403);
  assert.equal(result.error.isPermissionOrNotFound, true);
  assert.equal(result.error.message, 'Không có quyền truy cập sự kiện này');

  // 404 on createEvent also fails immediately without retry
  let event404Calls = 0;
  const session404 = createSaveSession({ sessionId: 'notfound1' });
  const result404 = await executeDraftSave({
    session: session404,
    eventPayload: makeEventPayload(),
    services: {
      ...services,
      eventService: {
        createEvent: async () => {
          event404Calls += 1;
          const err = new Error('Not Found');
          err.response = { status: 404, data: {} };
          throw err;
        },
      },
    },
  });

  assert.equal(event404Calls, 1);
  assert.equal(result404.status, 'failed');
  assert.equal(result404.session.eventId, null);
  assert.equal(result404.error.status, 404);
  assert.equal(result404.error.isPermissionOrNotFound, true);
});

test('unknown outcome on createEvent (timeout/5xx) locks session and retry resends identical key and stored payload snapshot', async () => {
  const initialSession = createSaveSession({
    sessionId: 'unknown1',
    schedules: [
      {
        clientItemId: 'sch-1',
        title: 'Phiên ban đầu',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
      },
    ],
  });

  const originalPayload = {
    ...makeEventPayload(),
    thumbnailUrl: 'https://cdn.example.com/banner-1.png',
    bannerUrl: 'https://cdn.example.com/banner-1.png',
  };

  const calls = [];
  let attempt = 0;
  const services = {
    eventService: {
      createEvent: async (payload, key) => {
        attempt += 1;
        calls.push({ payload, key, attempt });
        if (attempt === 1) {
          const err = new Error('Service Unavailable');
          err.response = { status: 503, data: {} };
          throw err;
        }
        return { data: { id: 'evt-recovered' } };
      },
    },
    scheduleService: {
      createSchedule: async (_eventId, payload, key) => ({ data: { id: `saved-${key}`, payload } }),
    },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  assert.equal(isUnknownCreateOutcomeError({ response: { status: 500 } }), true);
  assert.equal(isUnknownCreateOutcomeError({ response: { status: 408 } }), true);
  assert.equal(isUnknownCreateOutcomeError({ response: { status: 400 } }), false);

  const firstAttempt = await executeDraftSave({
    session: initialSession,
    eventPayload: originalPayload,
    services,
  });

  assert.equal(firstAttempt.status, 'failed');
  assert.equal(firstAttempt.session.eventId, null);
  assert.equal(firstAttempt.session.createOutcome, 'unknown');
  assert.equal(canRekeySaveSession(firstAttempt.session), false);
  assert.equal(isSessionLocked(firstAttempt.session), true);

  // Even if caller attempts prepareSaveSession with changed lists or passes an edited payload,
  // session is preserved and retry sends the exact original key + stored snapshot.
  const nextSession = prepareSaveSession({
    currentSession: firstAttempt.session,
    sessionId: 'should-not-rekey',
    schedules: [],
  });
  assert.equal(nextSession.eventKey, 'create:unknown1');
  assert.equal(nextSession.items.length, 1);

  const editedPayload = {
    ...makeEventPayload(),
    title: 'Tiêu đề đã sửa sau timeout',
    thumbnailUrl: 'https://cdn.example.com/banner-changed.png',
  };

  const retryAttempt = await executeDraftSave({
    session: nextSession,
    eventPayload: editedPayload,
    services,
  });

  assert.equal(retryAttempt.status, 'completed');
  assert.equal(retryAttempt.session.eventId, 'evt-recovered');
  assert.equal(retryAttempt.session.createOutcome, 'created');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, 'create:unknown1');
  assert.equal(calls[1].key, 'create:unknown1');
  assert.deepEqual(calls[1].payload, originalPayload);
});

test('409 IDEMPOTENCY_CONFLICT sets conflict outcome without silent rekeying', async () => {
  const session = createSaveSession({ sessionId: 'conflict1' });
  const services = {
    eventService: {
      createEvent: async () => {
        const err = new Error('Conflict');
        err.response = { status: 409, data: { code: 'IDEMPOTENCY_CONFLICT' } };
        throw err;
      },
    },
    scheduleService: { createSchedule: async () => ({}) },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  const result = await executeDraftSave({
    session,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(result.status, 'failed');
  assert.equal(result.session.createOutcome, 'conflict');
  assert.equal(canRekeySaveSession(result.session), false);
  assert.equal(isSessionLocked(result.session), true);

  const prepared = prepareSaveSession({
    currentSession: result.session,
    sessionId: 'new-session-ignored',
  });
  assert.equal(prepared.eventKey, 'create:conflict1');
});

test('definitive 400 rejection allows rekeying and rebuilds items from current schedules so removed items are never sent', async () => {
  const initialSession = createSaveSession({
    sessionId: 'badreq1',
    schedules: [
      {
        clientItemId: 'sch-old',
        title: 'Mục cũ sẽ bị xóa',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
      },
    ],
  });

  const sentSchedules = [];
  const sentKeys = [];
  let createAttempt = 0;

  const services = {
    eventService: {
      createEvent: async (_payload, key) => {
        createAttempt += 1;
        sentKeys.push(key);
        if (createAttempt === 1) {
          const err = new Error('Bad Request');
          err.response = { status: 400, data: { message: 'Dữ liệu không hợp lệ' } };
          throw err;
        }
        return { data: { id: 'evt-valid' } };
      },
    },
    scheduleService: {
      createSchedule: async (_eventId, payload, key) => {
        sentSchedules.push({ title: payload.title, key });
        return { data: { id: 'sch-saved' } };
      },
    },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  const failedRun = await executeDraftSave({
    session: initialSession,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(failedRun.status, 'failed');
  assert.equal(failedRun.session.createOutcome, 'rejected');
  assert.equal(canRekeySaveSession(failedRun.session), true);
  assert.equal(isSessionLocked(failedRun.session), false);

  // User removes 'sch-old' and adds 'sch-new', then submits again
  const rebuiltSession = prepareSaveSession({
    currentSession: failedRun.session,
    sessionId: 'badreq2',
    schedules: [
      {
        clientItemId: 'sch-new',
        title: 'Mục mới sau khi sửa',
        startTime: '2026-12-05T04:00:00.000Z',
        endTime: '2026-12-05T05:00:00.000Z',
      },
    ],
  });

  assert.equal(rebuiltSession.eventKey, 'create:badreq2');
  assert.equal(rebuiltSession.items.length, 1);
  assert.equal(rebuiltSession.items[0].clientItemId, 'sch-new');

  const retryRun = await executeDraftSave({
    session: rebuiltSession,
    eventPayload: makeEventPayload(),
    services,
  });

  assert.equal(retryRun.status, 'completed');
  assert.deepEqual(sentKeys, ['create:badreq1', 'create:badreq2']);
  assert.deepEqual(sentSchedules, [
    { title: 'Mục mới sau khi sửa', key: 'schedule:badreq2:sch-new' },
  ]);
});

test('partial save with eventId locks session and prepareSaveSession preserves eventId and items', () => {
  const partialSession = {
    sessionId: 'partial1',
    eventKey: 'create:partial1',
    eventId: 'evt-123',
    createOutcome: 'created',
    eventPayload: makeEventPayload(),
    items: [
      { kind: 'schedule', clientItemId: 'sch-1', key: 'schedule:partial1:sch-1', status: 'failed' },
    ],
  };

  assert.equal(isSessionLocked(partialSession), true);
  assert.equal(canRekeySaveSession(partialSession), false);

  const prepared = prepareSaveSession({
    currentSession: partialSession,
    sessionId: 'ignored',
    schedules: [],
  });
  assert.equal(prepared.eventId, 'evt-123');
  assert.equal(prepared.items.length, 1);
});

test('unknown createOutcome stays unknown when retry returns 429 or 403 and third attempt reuses identical key and payload', async () => {
  const initialSession = createSaveSession({ sessionId: 'unknown429' });
  const originalPayload = makeEventPayload();
  const calls = [];
  let attempt = 0;

  const services = {
    eventService: {
      createEvent: async (payload, key) => {
        attempt += 1;
        calls.push({ payload, key, attempt });
        if (attempt === 1) {
          const err = new Error('Timeout');
          err.code = 'ECONNABORTED';
          throw err;
        }
        if (attempt === 2) {
          const err = new Error('Too Many Requests');
          err.response = { status: 429, data: { message: 'Rate limited' } };
          throw err;
        }
        if (attempt === 3) {
          const err = new Error('Forbidden');
          err.response = { status: 403, data: { message: 'Forbidden' } };
          throw err;
        }
        return { data: { id: 'evt-after-429-403' } };
      },
    },
    scheduleService: { createSchedule: async () => ({}) },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  // Attempt 1: timeout -> unknown
  const firstRun = await executeDraftSave({
    session: initialSession,
    eventPayload: originalPayload,
    services,
  });
  assert.equal(firstRun.status, 'failed');
  assert.equal(firstRun.session.createOutcome, 'unknown');
  assert.equal(canRekeySaveSession(firstRun.session), false);
  assert.equal(isSessionLocked(firstRun.session), true);

  // Attempt 2: 429 -> must stay unknown, never downgrade to rejected
  const preparedBefore429 = prepareSaveSession({
    currentSession: firstRun.session,
    sessionId: 'should-not-rekey-429',
  });
  const secondRun = await executeDraftSave({
    session: preparedBefore429,
    eventPayload: { ...originalPayload, title: 'Edited title 1' },
    services,
  });
  assert.equal(secondRun.status, 'failed');
  assert.equal(secondRun.error.status, 429);
  assert.equal(secondRun.session.createOutcome, 'unknown');
  assert.equal(canRekeySaveSession(secondRun.session), false);
  assert.equal(isSessionLocked(secondRun.session), true);

  // Attempt 3: 403 -> must still stay unknown, never downgrade to rejected
  const preparedBefore403 = prepareSaveSession({
    currentSession: secondRun.session,
    sessionId: 'should-not-rekey-403',
  });
  const thirdRun = await executeDraftSave({
    session: preparedBefore403,
    eventPayload: { ...originalPayload, title: 'Edited title 2' },
    services,
  });
  assert.equal(thirdRun.status, 'failed');
  assert.equal(thirdRun.error.status, 403);
  assert.equal(thirdRun.session.createOutcome, 'unknown');
  assert.equal(canRekeySaveSession(thirdRun.session), false);
  assert.equal(isSessionLocked(thirdRun.session), true);

  // Attempt 4: succeeds with the exact same key and original payload snapshot
  const preparedFinal = prepareSaveSession({
    currentSession: thirdRun.session,
    sessionId: 'should-not-rekey-final',
  });
  const fourthRun = await executeDraftSave({
    session: preparedFinal,
    eventPayload: { ...originalPayload, title: 'Edited title 3' },
    services,
  });
  assert.equal(fourthRun.status, 'completed');
  assert.equal(fourthRun.session.eventId, 'evt-after-429-403');
  assert.equal(calls.length, 4);
  for (const call of calls) {
    assert.equal(call.key, 'create:unknown429');
    assert.deepEqual(call.payload, originalPayload);
  }
});

test('retryBannerUpload uploads media and PUTs /organizer/events/{id} with bannerUrl and expectedVersion', async () => {
  const calls = [];
  const fakeFile = { name: 'event-banner.png', size: 1024, type: 'image/png' };

  const services = {
    eventService: {
      uploadEventMedia: async (file) => {
        calls.push({ op: 'uploadEventMedia', file });
        return { data: { url: '/media/banner-123.png' } };
      },
      resolveMediaUrl: (url) => `https://cdn.example.com${url}`,
      updateEvent: async (id, data) => {
        calls.push({ op: 'updateEvent', id, data });
        return { data: { id, version: 1 } };
      },
    },
  };

  const result = await retryBannerUpload({
    eventId: 'evt-banner-1',
    expectedVersion: 0,
    bannerFile: fakeFile,
    includeThumbnail: true,
    services,
  });

  assert.equal(result.ok, true);
  assert.equal(result.bannerUrl, 'https://cdn.example.com/media/banner-123.png');
  assert.equal(result.eventVersion, 1);
  assert.deepEqual(calls, [
    { op: 'uploadEventMedia', file: fakeFile },
    {
      op: 'updateEvent',
      id: 'evt-banner-1',
      data: {
        bannerUrl: 'https://cdn.example.com/media/banner-123.png',
        thumbnailUrl: 'https://cdn.example.com/media/banner-123.png',
        expectedVersion: 0,
      },
    },
  ]);
});

test('retryBannerUpload returns error info without throwing when upload fails', async () => {
  const services = {
    eventService: {
      uploadEventMedia: async () => {
        const err = new Error('Upload timeout');
        err.code = 'ECONNABORTED';
        throw err;
      },
      updateEvent: async () => {
        throw new Error('Should not be called');
      },
    },
  };

  const result = await retryBannerUpload({
    eventId: 'evt-banner-2',
    expectedVersion: 0,
    bannerFile: { name: 'banner.png' },
    services,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.isNetworkOrTimeout, true);
});

test('banner upload failure before unknown create outcome still offers banner retry after retry succeeds', async () => {
  const initialSession = createSaveSession({
    sessionId: 'banner-unknown-retry',
    schedules: [],
    timelines: [],
    checklistItems: [],
  });

  // Upload failed before createEvent, so payload has no AI bannerUrl and bannerMissing is true
  const payloadWithoutAiBanner = makeEventPayload();
  delete payloadWithoutAiBanner.bannerUrl;

  let attempts = 0;
  const calls = [];
  const services = {
    eventService: {
      createEvent: async (payload, key) => {
        attempts += 1;
        calls.push({ payload, key, attempt: attempts });
        if (attempts === 1) {
          const err = new Error('Gateway Timeout');
          err.response = { status: 504, data: { message: 'Timeout' } };
          throw err;
        }
        return { data: { id: 'evt-banner-retry-1', version: 0 } };
      },
    },
    scheduleService: { createSchedule: async () => ({}) },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  // Attempt 1: upload failed, createEvent timed out -> unknown outcome, no eventId yet
  const firstRun = await executeDraftSave({
    session: initialSession,
    eventPayload: payloadWithoutAiBanner,
    services,
    bannerMissing: true,
  });
  assert.equal(firstRun.status, 'failed');
  assert.equal(firstRun.session.createOutcome, 'unknown');
  assert.equal(firstRun.session.eventId, null);
  assert.equal(firstRun.session.bannerMissing, true);

  // Attempt 2: retry reuses stored payload and Idempotency-Key; createEvent succeeds
  const preparedRetry = prepareSaveSession({
    currentSession: firstRun.session,
    sessionId: 'should-not-rekey-banner',
  });
  const secondRun = await executeDraftSave({
    session: preparedRetry,
    eventPayload: makeEventPayload(),
    services,
  });
  assert.equal(secondRun.status, 'completed');
  assert.equal(secondRun.session.eventId, 'evt-banner-retry-1');
  assert.equal(secondRun.session.bannerMissing, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, 'create:banner-unknown-retry');
  assert.equal(calls[1].key, 'create:banner-unknown-retry');
  assert.deepEqual(calls[1].payload, payloadWithoutAiBanner);

  // Even though bannerUploadFailedNow is false on retry, banner retry MUST still be offered
  const postSave = resolvePostSaveBannerState({
    session: secondRun.session,
    hasAppliedBanner: true,
    uploadedBannerUrl: '',
    bannerUploadFailedNow: false,
    bannerUploadPending: true,
  });
  assert.equal(postSave.isBannerMissing, true);
  assert.equal(postSave.shouldOfferBannerRetry, true);
});

test('happy path: banner upload succeeds on first save while caller uploadedBannerUrl is still empty, no banner retry is offered', async () => {
  const session = createSaveSession({
    sessionId: 'banner-happy-1',
    schedules: [],
    timelines: [],
    checklistItems: [],
  });

  const payloadWithAiBanner = {
    ...makeEventPayload(),
    bannerUrl: 'https://cdn.example.com/media/ai-banner-ok.png',
    thumbnailUrl: 'https://cdn.example.com/media/ai-banner-ok.png',
  };

  const services = {
    eventService: {
      createEvent: async () => ({ data: { id: 'evt-banner-happy', version: 0 } }),
    },
    scheduleService: { createSchedule: async () => ({}) },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  const result = await executeDraftSave({
    session,
    eventPayload: payloadWithAiBanner,
    services,
    bannerMissing: false,
  });

  assert.equal(result.status, 'completed');
  assert.equal(result.session.eventId, 'evt-banner-happy');
  assert.equal(result.session.bannerMissing, false);

  // Simulates React state `uploadedBannerUrl` still being '' in the same handleSubmit closure
  const postSave = resolvePostSaveBannerState({
    session: result.session,
    hasAppliedBanner: true,
    uploadedBannerUrl: '',
  });
  assert.equal(postSave.isBannerMissing, false);
  assert.equal(postSave.shouldOfferBannerRetry, false);
});

test('when banner upload fails and one child item fails, banner retry succeeds then item retry completes with shouldOfferBannerRetry=false', async () => {
  const initialSession = createSaveSession({
    sessionId: 'banner-and-item-fail',
    schedules: [
      {
        clientItemId: 'sch-1',
        title: 'Phiên khai mạc',
        startTime: '2026-12-05T02:00:00.000Z',
        endTime: '2026-12-05T03:00:00.000Z',
      },
    ],
  });

  const payloadWithoutAiBanner = makeEventPayload();
  let scheduleAttempts = 0;

  const services = {
    eventService: {
      createEvent: async () => ({ data: { id: 'evt-partial-banner', version: 0 } }),
      uploadEventMedia: async () => ({ data: { url: '/media/retried-banner.png' } }),
      resolveMediaUrl: (url) => `https://cdn.example.com${url}`,
      updateEvent: async (id, data) => ({ data: { id, version: (data.expectedVersion ?? 0) + 1 } }),
    },
    scheduleService: {
      createSchedule: async () => {
        scheduleAttempts += 1;
        if (scheduleAttempts === 1) {
          const err = new Error('Gateway Timeout');
          err.response = { status: 504, data: { message: 'Timeout' } };
          throw err;
        }
        return { data: { id: 'sch-saved-1' } };
      },
    },
    timelineService: { createTimeline: async () => ({}) },
    checklistService: { createChecklistItem: async () => ({}) },
  };

  // 1. Initial save: banner upload failed (bannerMissing=true), schedule item failed -> partial
  const firstRun = await executeDraftSave({
    session: initialSession,
    eventPayload: payloadWithoutAiBanner,
    services,
    bannerMissing: true,
  });
  assert.equal(firstRun.status, 'partial');
  assert.equal(firstRun.session.eventId, 'evt-partial-banner');
  assert.equal(firstRun.session.bannerMissing, true);
  assert.equal(firstRun.pendingCount, 1);

  const afterFirstRun = resolvePostSaveBannerState({
    session: firstRun.session,
    hasAppliedBanner: true,
  });
  assert.equal(afterFirstRun.shouldOfferBannerRetry, true);

  // 2. User retries banner upload first -> succeeds, session.bannerMissing becomes false
  const bannerRetry = await retryBannerUpload({
    eventId: firstRun.session.eventId,
    expectedVersion: firstRun.session.eventVersion,
    bannerFile: { name: 'banner.png', size: 1024, type: 'image/png' },
    includeThumbnail: true,
    services,
  });
  assert.equal(bannerRetry.ok, true);

  const sessionAfterBannerRetry = {
    ...firstRun.session,
    eventVersion: bannerRetry.eventVersion,
    bannerMissing: false,
  };

  // 3. User retries missing child item -> completes, shouldOfferBannerRetry is false
  const itemRetry = await executeDraftSave({
    session: sessionAfterBannerRetry,
    eventPayload: null,
    services,
  });
  assert.equal(itemRetry.status, 'completed');
  assert.equal(itemRetry.pendingCount, 0);
  assert.equal(itemRetry.session.bannerMissing, false);

  const postItemRetry = resolvePostSaveBannerState({
    session: itemRetry.session,
    hasAppliedBanner: true,
  });
  assert.equal(postItemRetry.isBannerMissing, false);
  assert.equal(postItemRetry.shouldOfferBannerRetry, false);
});

test('AC-69 (Decision 33): save path uploads selected AI image bytes unchanged without canvas or text layer', async () => {
  const rawBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 42, 99, 7, 128]);
  const selectedBlob = new Blob([rawBytes], { type: 'image/png' });
  const uploadFile = buildBannerUploadFile(selectedBlob, 'img-raw-1');

  let uploadedFile = null;
  const services = {
    eventService: {
      uploadEventMedia: async (file) => {
        uploadedFile = file;
        return { data: { url: '/media/unchanged-banner.png' } };
      },
      resolveMediaUrl: (url) => `https://cdn.example.com${url}`,
      updateEvent: async (id, data) => ({ data: { id, version: (data.expectedVersion ?? 0) + 1 } }),
    },
  };

  const result = await retryBannerUpload({
    eventId: 'evt-raw-1',
    expectedVersion: 0,
    bannerFile: uploadFile,
    includeThumbnail: true,
    services,
  });

  assert.equal(result.ok, true);
  assert.ok(uploadedFile);
  assert.equal(uploadedFile.size, selectedBlob.size);
  assert.equal(uploadedFile.type, 'image/png');
  const sentBytes = new Uint8Array(await uploadedFile.arrayBuffer());
  assert.deepEqual(sentBytes, rawBytes);
});

test('applyBannerRetrySuccess does not complete when a child item is still pending', () => {
  const sessionWithPendingItem = {
    eventId: 'evt-partial-1',
    eventVersion: 0,
    bannerMissing: true,
    items: [
      { kind: 'schedule', key: 'sch-1', status: 'saved' },
      { kind: 'timeline', key: 'tl-1', status: 'failed' },
    ],
  };

  const pendingOutcome = applyBannerRetrySuccess(sessionWithPendingItem, {
    eventVersion: 1,
  });

  assert.equal(pendingOutcome.isCompleted, false);
  assert.equal(pendingOutcome.pendingCount, 1);
  assert.equal(pendingOutcome.session.bannerMissing, false);
  assert.equal(pendingOutcome.session.eventVersion, 1);
  assert.equal(pendingOutcome.session.items.length, 2);

  const sessionAllSaved = {
    ...pendingOutcome.session,
    items: pendingOutcome.session.items.map((item) => ({ ...item, status: 'saved' })),
  };
  const completeOutcome = applyBannerRetrySuccess(sessionAllSaved, {
    eventVersion: 2,
  });
  assert.equal(completeOutcome.isCompleted, true);
  assert.equal(completeOutcome.pendingCount, 0);

  const noSessionOutcome = applyBannerRetrySuccess(null, { eventVersion: 1 });
  assert.equal(noSessionOutcome.isCompleted, false);
  assert.equal(noSessionOutcome.session, null);
});

test('createSaveSession anchors a clock-only schedule item on start date + dayOffset', () => {
  const session = createSaveSession({
    sessionId: 'multiday',
    eventDateStr: '2027-01-16',
    schedules: [
      { clientItemId: 'd1', title: 'Ngày 1', startClock: '09:00', endClock: '10:00' },
      { clientItemId: 'd2', title: 'Ngày 2', startClock: '09:00', endClock: '10:00', dayOffset: 1 },
    ],
  });
  const byId = Object.fromEntries(session.items.map((it) => [it.clientItemId, it.payload]));
  assert.equal(byId.d1.startTime, '2027-01-16T02:00:00.000Z');
  assert.equal(byId.d2.startTime, '2027-01-17T02:00:00.000Z');
  assert.equal(byId.d2.endTime, '2027-01-17T03:00:00.000Z');
});
