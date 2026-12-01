import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AI_GENERATED_LABEL,
  BANNER_ALL_BLOCKED_MESSAGE,
  BANNER_EXPIRED_MESSAGE,
  applyBannerSelection,
  bannerSelectionFromGeneration,
  bannerStateReducer,
  buildBannerUploadFile,
  createInitialBannerState,
  extractBannerImages,
  mapBannerError,
  reconcileImageFetchResults,
} from './bannerState.js';

test('AC-65 & Decision 33: applyBannerSelection returns {imageBlob, imageId, url, provider, aiGenerated} without textLayer or HTTP calls', () => {
  const fakeBlob = { size: 12345, type: 'image/png' };

  const applied = applyBannerSelection({
    selectedImage: {
      imageId: 'img-1',
      url: '/api/v1/ai/organizer/generations/gen-1/images/img-1',
      blob: fakeBlob,
      provider: 'cloudflare',
      aiGenerated: true,
    },
  });

  assert.equal(applied.imageBlob, fakeBlob);
  assert.equal(applied.imageId, 'img-1');
  assert.equal(applied.aiGenerated, true);
  assert.equal('textLayer' in applied, false);
  assert.equal(AI_GENERATED_LABEL, 'Ảnh do AI tạo');
});

test('AI-create handoff: bannerSelectionFromGeneration carries the fetched blob into the form draft', () => {
  const fakeBlob = { size: 2048, type: 'image/png' };
  const generation = {
    status: 'SUCCEEDED',
    artifact: { images: [{ imageId: 'img-2', url: '/u/img-2' }], aiGenerated: true, provider: 'cloudflare' },
  };

  const applied = bannerSelectionFromGeneration(generation, { imageId: 'img-2', url: '/u/img-2', blob: fakeBlob });

  assert.deepEqual(applied, {
    imageBlob: fakeBlob, imageId: 'img-2', url: '/u/img-2', provider: 'cloudflare', aiGenerated: true,
  });
  assert.equal(bannerSelectionFromGeneration(generation, { imageId: 'img-2', url: '/u/img-2' }), null);
});

test('AC-69 (Decision 33): buildBannerUploadFile preserves the selected AI image bytes unchanged', async () => {
  const rawBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const originalBlob = new Blob([rawBytes], { type: 'image/png' });

  const uploadFile = buildBannerUploadFile(originalBlob, 'img-42');
  assert.equal(uploadFile.size, originalBlob.size);
  assert.equal(uploadFile.type, 'image/png');
  const uploadedBytes = new Uint8Array(await uploadFile.arrayBuffer());
  assert.deepEqual(uploadedBytes, rawBytes);
});

test('AC-66/67/68: mapBannerError maps daily limit, system quota, budget unavailable, all blocked, and 410 expired with reset time and form preservation', () => {
  const dailyLimit = mapBannerError({
    response: {
      status: 429,
      data: {
        code: 'AI_QUOTA_EXCEEDED',
        details: [
          {
            field: 'quota',
            reason: 'BANNER_DAILY_LIMIT',
            resetAt: '2026-11-30T00:00:00Z',
          },
        ],
      },
    },
  });
  assert.equal(dailyLimit.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(dailyLimit.quotaReason, 'BANNER_DAILY_LIMIT');
  assert.ok(dailyLimit.resetAtLocal);
  assert.match(dailyLimit.message, /hết lượt tạo banner trong ngày/);
  assert.equal(dailyLimit.keepDraft, true);

  const systemQuota = mapBannerError({
    response: {
      status: 429,
      data: {
        code: 'AI_QUOTA_EXCEEDED',
        details: [
          {
            field: 'quota',
            reason: 'IMAGE_SYSTEM_QUOTA',
            resetAt: '2026-11-30T00:00:00Z',
            scope: 'SYSTEM',
          },
        ],
      },
    },
  });
  assert.equal(systemQuota.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(systemQuota.quotaReason, 'IMAGE_SYSTEM_QUOTA');
  assert.ok(systemQuota.resetAtLocal);
  assert.match(systemQuota.message, /Hệ thống tạo ảnh AI đã đạt giới hạn/);
  assert.equal(systemQuota.keepDraft, true);

  const budgetUnavailable = mapBannerError({
    response: {
      status: 503,
      data: {
        code: 'AI_BUDGET_UNAVAILABLE',
      },
    },
  });
  assert.equal(budgetUnavailable.code, 'AI_BUDGET_UNAVAILABLE');
  assert.match(budgetUnavailable.message, /Ngân sách/);
  assert.equal(budgetUnavailable.keepDraft, true);

  const expired410 = mapBannerError({
    response: {
      status: 410,
      data: {
        code: 'AI_ARTIFACT_EXPIRED',
      },
    },
  });
  assert.equal(expired410.code, 'AI_ARTIFACT_EXPIRED');
  assert.equal(expired410.message, BANNER_EXPIRED_MESSAGE);
  assert.equal(expired410.keepDraft, true);

  const allBlocked = mapBannerError({
    type: 'BANNER',
    status: 'FAILED',
    errorCode: 'AI_OUTPUT_INVALID',
    retryable: true,
    artifact: null,
  });
  assert.equal(allBlocked.code, 'AI_OUTPUT_INVALID');
  assert.equal(allBlocked.message, BANNER_ALL_BLOCKED_MESSAGE);
  assert.equal(allBlocked.retryable, true);
  assert.equal(allBlocked.keepDraft, true);

  const failedSystemQuota = mapBannerError({
    type: 'BANNER',
    status: 'FAILED',
    errorCode: 'AI_QUOTA_EXCEEDED',
    retryable: false,
    artifact: null,
  });
  assert.equal(failedSystemQuota.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(failedSystemQuota.quotaReason, 'IMAGE_SYSTEM_QUOTA');
  assert.match(failedSystemQuota.message, /07:00/);
  assert.equal(failedSystemQuota.keepDraft, true);
});

test('extractBannerImages flags partial results when fewer than 4 images return', () => {
  const res = extractBannerImages({
    status: 'SUCCEEDED',
    artifact: {
      images: [{ imageId: '1' }, { imageId: '2' }, { imageId: '3' }],
      aiGenerated: true,
      provider: 'cloudflare',
    },
    warnings: [{ code: 'SAFETY_FILTERED' }],
  });

  assert.equal(res.images.length, 3);
  assert.equal(res.isPartial, true);
  assert.equal(res.isAllBlocked, false);
});

test('Decision 33b: unknown-outcome create keeps the same Idempotency-Key after leaving and returning to step 4, and generation/images survive step change', () => {
  let state = createInitialBannerState();

  const request = {
    key: 'gen-stable-key-123',
    body: { type: 'BANNER', brief: 'Tên sự kiện: Tech Summit' },
    revision: 'rev-1',
    snapshot: { title: 'Tech Summit' },
  };

  state = bannerStateReducer(state, { type: 'CREATE_START', request });
  state = bannerStateReducer(state, {
    type: 'CREATE_FAILURE',
    rawError: { code: 'NETWORK_ERROR', httpStatus: null },
    bannerError: { code: 'NETWORK_ERROR', message: 'Timeout', keepDraft: true },
  });

  assert.equal(state.pendingCreate?.key, 'gen-stable-key-123');

  // Leave step 4 -> step 2 -> return to step 4
  state = bannerStateReducer(state, { type: 'STEP_CHANGE', step: 2 });
  state = bannerStateReducer(state, { type: 'STEP_CHANGE', step: 4 });

  assert.equal(state.pendingCreate?.key, 'gen-stable-key-123');
  assert.deepEqual(state.pendingCreate?.body, request.body);

  // Now generation succeeds and images load, then user leaves step 4 and returns
  const succeededGen = {
    id: 'gen-99',
    status: 'SUCCEEDED',
    version: 1,
    artifact: {
      provider: 'cloudflare',
      aiGenerated: true,
      images: [{ imageId: 'img-1', url: '/u/1' }],
    },
  };
  state = bannerStateReducer(state, { type: 'CREATE_SUCCESS', generation: succeededGen });
  state = bannerStateReducer(state, {
    type: 'IMAGES_FETCH_COMPLETE',
    images: [
      {
        imageId: 'img-1',
        url: '/u/1',
        blob: { size: 100, type: 'image/png' },
        objectUrl: 'blob:1',
        provider: 'cloudflare',
        aiGenerated: true,
      },
    ],
    failedMetas: [],
  });

  state = bannerStateReducer(state, { type: 'STEP_CHANGE', step: 1 });
  state = bannerStateReducer(state, { type: 'STEP_CHANGE', step: 4 });

  assert.equal(state.generation?.id, 'gen-99');
  assert.equal(state.fetchedImages.length, 1);
  assert.equal(state.selectedImageId, 'img-1');
});

test('Decision 33b: one failed image fetch keeps the other images and Tải lại ảnh refetches for the same generation without creating a new one', () => {
  const expectedMetas = [
    { imageId: 'img-1', url: '/api/v1/ai/organizer/generations/gen-1/images/img-1' },
    { imageId: 'img-2', url: '/api/v1/ai/organizer/generations/gen-1/images/img-2' },
    { imageId: 'img-3', url: '/api/v1/ai/organizer/generations/gen-1/images/img-3' },
  ];

  let state = createInitialBannerState();
  state = bannerStateReducer(state, {
    type: 'CREATE_SUCCESS',
    generation: {
      id: 'gen-1',
      status: 'SUCCEEDED',
      version: 1,
      artifact: { provider: 'cloudflare', aiGenerated: true, images: expectedMetas },
    },
  });

  // Initial fetch: img-2 fails, img-1 and img-3 succeed
  const firstPass = reconcileImageFetchResults({
    expectedMetas,
    targetMetas: expectedMetas,
    existingImages: [],
    settledResults: [
      { status: 'fulfilled', value: { blob: { size: 10, type: 'image/png' }, objectUrl: 'blob:1' } },
      { status: 'rejected', reason: new Error('Temporary 502') },
      { status: 'fulfilled', value: { blob: { size: 30, type: 'image/png' }, objectUrl: 'blob:3' } },
    ],
    provider: 'cloudflare',
    aiGenerated: true,
  });

  state = bannerStateReducer(state, {
    type: 'IMAGES_FETCH_COMPLETE',
    images: firstPass.images,
    failedMetas: firstPass.failedMetas,
    imageFetchError: { message: 'Temporary 502' },
  });

  assert.deepEqual(
    state.fetchedImages.map((img) => img.imageId),
    ['img-1', 'img-3']
  );
  assert.deepEqual(
    state.failedImageMetas.map((m) => m.imageId),
    ['img-2']
  );

  // 'Tải lại ảnh' refetches ONLY failedImageMetas for the SAME generation gen-1
  const retryPass = reconcileImageFetchResults({
    expectedMetas,
    targetMetas: state.failedImageMetas,
    existingImages: state.fetchedImages,
    settledResults: [
      { status: 'fulfilled', value: { blob: { size: 20, type: 'image/png' }, objectUrl: 'blob:2' } },
    ],
    provider: 'cloudflare',
    aiGenerated: true,
  });

  state = bannerStateReducer(state, {
    type: 'IMAGES_FETCH_COMPLETE',
    images: retryPass.images,
    failedMetas: retryPass.failedMetas,
    imageFetchError: null,
  });

  assert.equal(state.generation.id, 'gen-1');
  assert.deepEqual(
    state.fetchedImages.map((img) => img.imageId),
    ['img-1', 'img-2', 'img-3']
  );
  assert.equal(state.failedImageMetas.length, 0);
});

test('CREATE_START and CREATE_FAILURE (429) after SUCCEEDED keeps previous images and selection', () => {
  let state = createInitialBannerState();

  state = bannerStateReducer(state, {
    type: 'CREATE_SUCCESS',
    generation: {
      id: 'gen-prev',
      status: 'SUCCEEDED',
      version: 1,
      artifact: {
        provider: 'cloudflare',
        aiGenerated: true,
        images: [
          { imageId: 'img-1', url: '/u/1' },
          { imageId: 'img-2', url: '/u/2' },
        ],
      },
    },
  });

  const loadedImages = [
    {
      imageId: 'img-1',
      url: '/u/1',
      blob: { size: 100, type: 'image/png' },
      objectUrl: 'blob:1',
      provider: 'cloudflare',
      aiGenerated: true,
    },
    {
      imageId: 'img-2',
      url: '/u/2',
      blob: { size: 200, type: 'image/png' },
      objectUrl: 'blob:2',
      provider: 'cloudflare',
      aiGenerated: true,
    },
  ];

  state = bannerStateReducer(state, {
    type: 'IMAGES_FETCH_COMPLETE',
    images: loadedImages,
    failedMetas: [],
    imageFetchError: null,
  });
  state = bannerStateReducer(state, { type: 'SELECT_IMAGE', imageId: 'img-2' });

  const nextRequest = {
    key: 'gen-next-key',
    body: { type: 'BANNER', brief: 'Tên sự kiện: Tech Summit' },
    revision: 'rev-2',
    snapshot: { title: 'Tech Summit' },
  };
  state = bannerStateReducer(state, { type: 'CREATE_START', request: nextRequest });

  assert.equal(state.submitting, true);
  assert.equal(state.fetchedImages.length, 2);
  assert.equal(state.selectedImageId, 'img-2');

  const rateLimitErr = {
    response: {
      status: 429,
      data: {
        code: 'AI_QUOTA_EXCEEDED',
        details: [
          {
            field: 'quota',
            reason: 'BANNER_DAILY_LIMIT',
            resetAt: '2026-11-30T00:00:00Z',
          },
        ],
      },
    },
  };
  state = bannerStateReducer(state, {
    type: 'CREATE_FAILURE',
    rawError: { code: 'AI_QUOTA_EXCEEDED', httpStatus: 429 },
    bannerError: mapBannerError(rateLimitErr),
  });

  assert.equal(state.submitting, false);
  assert.equal(state.pendingCreate, null);
  assert.equal(state.errorInfo?.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(state.generation?.id, 'gen-prev');
  assert.deepEqual(
    state.fetchedImages.map((img) => img.imageId),
    ['img-1', 'img-2']
  );
  assert.equal(state.selectedImageId, 'img-2');
});
