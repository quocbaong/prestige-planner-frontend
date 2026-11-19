import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SELF_REVIEW_NOTICE,
  ORGANIZER_SOURCE_TYPES,
  ORGANIZER_SCOPES,
  getAllowedVersionActions,
  localInputToUtcIso,
  utcIsoToLocalInput,
  validateDocumentForm,
  validateReviewForm,
  validateWithdrawForm,
  createInitialPageState,
  applyPageSuccess,
  mapKnowledgeError,
  isTerminalJobStatus,
  computeJobPollDelayMs,
  computeLineDiff,
} from './knowledgeState.js';

test('getAllowedVersionActions enforces strict state transitions and OWNER DECISION 16', () => {
  // Null / missing doc
  assert.deepEqual(getAllowedVersionActions(null), {
    canSubmit: false,
    canCreateNewVersion: false,
    canActivate: false,
    canWithdraw: false,
    canReindex: false,
    canDelete: false,
    canReview: false,
    selfReviewException: false,
    isEditable: false,
  });

  // DRAFT: submit, newVersion, delete allowed
  const draft = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'DRAFT',
    indexStatus: 'NOT_INDEXED',
    isActive: false,
  });
  assert.equal(draft.canSubmit, true);
  assert.equal(draft.canCreateNewVersion, true);
  assert.equal(draft.isEditable, true);
  assert.equal(draft.canActivate, false);
  assert.equal(draft.canWithdraw, false);
  assert.equal(draft.canReindex, false);
  assert.equal(draft.canDelete, true);
  assert.equal(draft.canReview, false);

  // REJECTED: newVersion allowed, submit disallowed (resubmission is a new version)
  const rejected = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'REJECTED',
    indexStatus: 'NOT_INDEXED',
    isActive: false,
  });
  assert.equal(rejected.canSubmit, false);
  assert.equal(rejected.canCreateNewVersion, true);
  assert.equal(rejected.isEditable, true);
  assert.equal(rejected.canActivate, false);
  assert.equal(rejected.canWithdraw, false);

  // PENDING_REVIEW with canReview: false -> review hidden
  const pendingNoReview = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'PENDING_REVIEW',
    indexStatus: 'NOT_INDEXED',
    isActive: false,
    review: { canReview: false, selfReviewException: false },
  });
  assert.equal(pendingNoReview.canReview, false);
  assert.equal(pendingNoReview.selfReviewException, false);
  assert.equal(pendingNoReview.canSubmit, false);
  assert.equal(pendingNoReview.canCreateNewVersion, false);

  // PENDING_REVIEW with canReview: true & selfReviewException: true
  const pendingSelfReview = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'PENDING_REVIEW',
    indexStatus: 'NOT_INDEXED',
    isActive: false,
    review: { canReview: true, selfReviewException: true },
  });
  assert.equal(pendingSelfReview.canReview, true);
  assert.equal(pendingSelfReview.selfReviewException, true);
  assert.equal(SELF_REVIEW_NOTICE, 'Tự duyệt (ngoại lệ, có ghi nhật ký)');

  // APPROVED + QUEUED -> cannot activate yet, cannot reindex while indexing
  const approvedQueued = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'APPROVED',
    indexStatus: 'QUEUED',
    isActive: false,
  });
  assert.equal(approvedQueued.canActivate, false);
  assert.equal(approvedQueued.canWithdraw, true);
  assert.equal(approvedQueued.canReindex, false);
  assert.equal(approvedQueued.isEditable, false);
  assert.equal(approvedQueued.canCreateNewVersion, false);

  // APPROVED + READY + !isActive -> can activate, withdraw, reindex; NOT editable
  const approvedReady = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'APPROVED',
    indexStatus: 'READY',
    isActive: false,
  });
  assert.equal(approvedReady.canActivate, true);
  assert.equal(approvedReady.canWithdraw, true);
  assert.equal(approvedReady.canReindex, true);
  assert.equal(approvedReady.isEditable, false);
  assert.equal(approvedReady.canCreateNewVersion, false);

  // APPROVED + READY + isActive -> already active, activate disabled
  const approvedActive = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'APPROVED',
    indexStatus: 'READY',
    isActive: true,
  });
  assert.equal(approvedActive.canActivate, false);
  assert.equal(approvedActive.canWithdraw, true);
  assert.equal(approvedActive.canReindex, true);

  // WITHDRAWN -> no submit, activate, withdraw, newVersion
  const withdrawn = getAllowedVersionActions({
    id: 'doc-1',
    approvalStatus: 'WITHDRAWN',
    indexStatus: 'READY',
    isActive: false,
  });
  assert.equal(withdrawn.canActivate, false);
  assert.equal(withdrawn.canWithdraw, false);
  assert.equal(withdrawn.canCreateNewVersion, false);
  assert.equal(withdrawn.canDelete, true);
});

test('validateDocumentForm validates fields, eventId scope rules, and UTC ISO conversion', () => {
  const validPlatform = validateDocumentForm(
    {
      title: '  Quy định hoàn vé  ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      eventId: 'ignored-when-platform',
      locale: 'vi-VN',
      effectiveFrom: '2026-11-18T10:00',
      effectiveTo: '2026-11-19T10:00',
      text: 'Nội dung chính sách.',
    },
    { mode: 'create' }
  );
  assert.equal(validPlatform.valid, true);
  assert.equal(validPlatform.normalized.title, 'Quy định hoàn vé');
  assert.equal(validPlatform.normalized.eventId, undefined);
  assert.ok(validPlatform.normalized.effectiveFrom.endsWith('Z'));
  assert.ok(validPlatform.normalized.effectiveTo.endsWith('Z'));

  // Missing eventId for EVENT_PUBLIC
  const missingEventId = validateDocumentForm(
    {
      title: 'FAQ sự kiện',
      sourceType: 'EVENT_FAQ',
      scope: 'EVENT_PUBLIC',
      eventId: '   ',
      locale: 'en-US',
      text: 'Event FAQ body',
    },
    { mode: 'create' }
  );
  assert.equal(missingEventId.valid, false);
  assert.ok(missingEventId.errors.eventId);

  // effectiveFrom >= effectiveTo
  const invalidWindow = validateDocumentForm(
    {
      title: 'Test',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      locale: 'vi-VN',
      effectiveFrom: '2026-11-20T10:00',
      effectiveTo: '2026-11-19T10:00',
      text: 'Body',
    },
    { mode: 'create' }
  );
  assert.equal(invalidWindow.valid, false);
  assert.ok(invalidWindow.errors.effectiveTo);

  // newVersion mode does not require scope/sourceType
  const validNewVersion = validateDocumentForm(
    {
      title: 'Updated title',
      locale: 'vi-VN',
      text: 'Updated body',
    },
    { mode: 'newVersion' }
  );
  assert.equal(validNewVersion.valid, true);
  assert.equal(validNewVersion.normalized.scope, undefined);
});

test('localInputToUtcIso and utcIsoToLocalInput handle empty, invalid, and valid dates', () => {
  assert.equal(localInputToUtcIso(''), null);
  assert.equal(localInputToUtcIso(null), null);
  assert.ok(Number.isNaN(localInputToUtcIso('not-a-date')));

  const iso = localInputToUtcIso('2026-11-18T12:30');
  assert.equal(typeof iso, 'string');
  assert.ok(iso.endsWith('Z'));

  const roundTrip = utcIsoToLocalInput(iso);
  assert.equal(roundTrip, '2026-11-18T12:30');
  assert.equal(utcIsoToLocalInput(null), '');
});

test('validateReviewForm enforces 10-1000 char reason and selfReviewException confirmation', () => {
  const shortReason = validateReviewForm(
    { decision: 'APPROVE', reason: 'too short' },
    { canReview: true, selfReviewException: false }
  );
  assert.equal(shortReason.valid, false);
  assert.ok(shortReason.errors.reason);

  const longReason = validateReviewForm(
    { decision: 'REJECT', reason: 'a'.repeat(1001) },
    { canReview: true, selfReviewException: false }
  );
  assert.equal(longReason.valid, false);
  assert.ok(longReason.errors.reason);

  const hiddenPermission = validateReviewForm(
    { decision: 'APPROVE', reason: 'Valid reason with enough characters.' },
    { canReview: false, selfReviewException: false }
  );
  assert.equal(hiddenPermission.valid, false);
  assert.ok(hiddenPermission.errors.permission);

  const missingSelfConfirm = validateReviewForm(
    {
      decision: 'APPROVE',
      reason: 'Valid reason with enough characters.',
      selfReviewConfirmed: false,
    },
    { canReview: true, selfReviewException: true }
  );
  assert.equal(missingSelfConfirm.valid, false);
  assert.ok(missingSelfConfirm.errors.selfReviewConfirmed);

  const validSelfConfirm = validateReviewForm(
    {
      decision: 'APPROVE',
      reason: 'Valid reason with enough characters.',
      selfReviewConfirmed: true,
    },
    { canReview: true, selfReviewException: true }
  );
  assert.equal(validSelfConfirm.valid, true);
  assert.deepEqual(validSelfConfirm.normalized, {
    decision: 'APPROVE',
    reason: 'Valid reason with enough characters.',
  });
});

test('validateWithdrawForm requires non-empty reason', () => {
  assert.equal(validateWithdrawForm({ reason: '   ' }).valid, false);
  const ok = validateWithdrawForm({ reason: '  Outdated policy  ' });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized.reason, 'Outdated policy');
});

test('cursor paging helpers replace or append deduplicating by id', () => {
  let state = createInitialPageState();
  assert.deepEqual(state.items, []);
  assert.equal(state.hasMore, false);

  state = applyPageSuccess(state, {
    items: [{ id: '1', title: 'A' }, { id: '2', title: 'B' }],
    nextCursor: 'cur-2',
    hasMore: true,
  });
  assert.equal(state.items.length, 2);
  assert.equal(state.nextCursor, 'cur-2');
  assert.equal(state.hasMore, true);

  state = applyPageSuccess(
    state,
    {
      items: [{ id: '2', title: 'B' }, { id: '3', title: 'C' }],
      nextCursor: null,
      hasMore: false,
    },
    { append: true }
  );
  assert.deepEqual(
    state.items.map((x) => x.id),
    ['1', '2', '3']
  );
  assert.equal(state.nextCursor, null);
  assert.equal(state.hasMore, false);
});

test('mapKnowledgeError handles 409 VERSION_CONFLICT, 409 IDEMPOTENCY_CONFLICT, 429, and 403/404', () => {
  const versionConflict = mapKnowledgeError({
    response: { status: 409, data: { code: 'VERSION_CONFLICT' } },
  });
  assert.equal(versionConflict.code, 'VERSION_CONFLICT');
  assert.equal(versionConflict.shouldRefetch, true);
  assert.equal(versionConflict.overwriteForm, false);
  assert.equal(versionConflict.keepForm, true);

  const idempotencyConflict = mapKnowledgeError({
    response: { status: 409, data: { code: 'IDEMPOTENCY_CONFLICT' } },
  });
  assert.equal(idempotencyConflict.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal(idempotencyConflict.shouldRefetch, false);
  assert.equal(idempotencyConflict.keepForm, true);

  const rateLimited = mapKnowledgeError({
    response: {
      status: 429,
      headers: { 'retry-after': '15' },
      data: { code: 'AI_QUOTA_EXCEEDED' },
    },
  });
  assert.equal(rateLimited.httpStatus, 429);
  assert.equal(rateLimited.retryAfter, 15);
  assert.match(rateLimited.message, /15 giây/);
  assert.equal(rateLimited.keepForm, true);

  const forbidden = mapKnowledgeError({
    response: { status: 403, data: { code: 'AI_FEATURE_FORBIDDEN' } },
  });
  const notFound = mapKnowledgeError({
    response: { status: 404, data: { code: 'RESOURCE_NOT_FOUND' } },
  });
  assert.equal(forbidden.isGeneric, true);
  assert.equal(notFound.isGeneric, true);
  assert.equal(forbidden.message, notFound.message);
});

test('job status polling helpers identify terminal states and compute 2s->10s backoff', () => {
  assert.equal(isTerminalJobStatus('QUEUED'), false);
  assert.equal(isTerminalJobStatus('PROCESSING'), false);
  assert.equal(isTerminalJobStatus('READY'), true);
  assert.equal(isTerminalJobStatus('FAILED'), true);

  assert.equal(computeJobPollDelayMs(0), 2000);
  assert.equal(computeJobPollDelayMs(1), 3000);
  assert.equal(computeJobPollDelayMs(2), 4500);
  assert.equal(computeJobPollDelayMs(10), 10000);
});

test('computeLineDiff produces accurate line-level diff', () => {
  const diff = computeLineDiff('line 1\nline 2\nline 3', 'line 1\nline 2 edited\nline 3\nline 4');
  assert.deepEqual(
    diff.map((d) => [d.type, d.text]),
    [
      ['unchanged', 'line 1'],
      ['removed', 'line 2'],
      ['added', 'line 2 edited'],
      ['unchanged', 'line 3'],
      ['added', 'line 4'],
    ]
  );
});

test('organizer constants and error mappings cover SOURCE_LIMIT_REACHED, 503, and AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE', () => {
  assert.deepEqual(ORGANIZER_SOURCE_TYPES, ['EVENT_FAQ', 'EVENT_POLICY']);
  assert.deepEqual(ORGANIZER_SCOPES, ['EVENT_PUBLIC', 'EVENT_OWNER_ONLY']);

  const limitErr = mapKnowledgeError({
    response: { status: 409, data: { code: 'SOURCE_LIMIT_REACHED' } },
  });
  assert.equal(limitErr.code, 'SOURCE_LIMIT_REACHED');
  assert.equal(limitErr.keepForm, true);
  assert.match(limitErr.message, /10/);

  const unavailableErr = mapKnowledgeError({
    response: { status: 503, data: { code: 'AI_DISABLED' } },
  });
  assert.equal(unavailableErr.httpStatus, 503);
  assert.equal(unavailableErr.keepForm, true);
  assert.match(unavailableErr.message, /thử lại sau/i);

  const encErr = mapKnowledgeError({
    response: { status: 503, data: { code: 'AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE' } },
  });
  assert.equal(encErr.code, 'AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE');
  assert.equal(encErr.httpStatus, 503);
  assert.equal(encErr.keepForm, true);
  assert.match(encErr.message, /EVENT_OWNER_ONLY/);
  assert.match(encErr.message, /khóa mã hóa/i);
});
