import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  AiCapabilitiesCache,
  createAiCapabilitiesCache,
  createDisabledCapabilitiesState,
  createCapabilitiesState,
  aiCapabilitiesCache,
} from './aiCapabilitiesCache.js';
import { AI_FEATURE_KEYS, getAllFeatureStates } from './aiCapabilities.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

test('createDisabledCapabilitiesState returns all 11 features disabled with empty limits and options', () => {
  const state = createDisabledCapabilitiesState(null);

  assert.equal(state.data, null);
  assert.equal(state.error, null);
  assert.deepEqual(state.limits, {});
  assert.deepEqual(state.pollingOptions, {});

  // All 11 API §2 features must be present and disabled
  assert.equal(Object.keys(state.states).length, 11);
  for (const key of AI_FEATURE_KEYS) {
    assert.deepEqual(state.states[key], { enabled: false, reasonCode: null });
  }
});

test('createDisabledCapabilitiesState maps error with mapAiError when error is provided', () => {
  const customError = new Error('Gateway timeout');
  customError.status = 504;

  const state = createDisabledCapabilitiesState(customError);

  assert.equal(state.data, null);
  assert.ok(state.error);
  assert.equal(typeof state.error.code, 'string');
  assert.equal(typeof state.error.userMessage, 'string');
  assert.equal(state.error.autoRetry, false);

  // All features still all-disabled
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(state.states[key].enabled, false);
  }
});

test('createCapabilitiesState transforms a valid CapabilityResponse fixture properly', () => {
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  const state = createCapabilitiesState(fixture);

  assert.equal(state.data, fixture);
  assert.equal(state.error, null);
  assert.equal(state.states.aiChat.enabled, true);
  assert.equal(state.states.rag.enabled, true);
  assert.equal(state.states.personalTools.enabled, false);
  assert.equal(state.states.personalTools.reasonCode, 'FEATURE_DISABLED');

  assert.equal(state.limits.messageMaxChars, 4000);
  assert.equal(state.limits.pollingInitialMs, 1000);
  assert.equal(state.limits.pollingMaxMs, 10000);

  assert.equal(state.pollingOptions.initialMs, 1000);
  assert.equal(state.pollingOptions.maxMs, 10000);
});

test('createCapabilitiesState handles null or empty input safely', () => {
  const state = createCapabilitiesState(null);

  assert.equal(state.data, null);
  assert.equal(state.error, null);
  assert.deepEqual(state.limits, {});
  assert.deepEqual(state.pollingOptions, {});
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(state.states[key].enabled, false);
  }
});

test('Cache: same userId → one request shared by concurrent callers', async () => {
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  let fetcherCallCount = 0;
  let resolveFetcher;

  const slowFetcher = () => {
    fetcherCallCount++;
    return new Promise((resolve) => {
      resolveFetcher = resolve;
    });
  };

  const cache = createAiCapabilitiesCache();

  // Three concurrent callers for the same user
  const p1 = cache.getCapabilities('user-100', slowFetcher);
  const p2 = cache.getCapabilities('user-100', slowFetcher);
  const p3 = cache.getCapabilities('user-100', slowFetcher);

  // Exactly one in-flight request triggered
  assert.equal(fetcherCallCount, 1);
  assert.equal(p1, p2);
  assert.equal(p2, p3);

  // Resolve the in-flight request
  resolveFetcher(fixture);
  const [res1, res2, res3] = await Promise.all([p1, p2, p3]);

  assert.equal(res1, res2);
  assert.equal(res2, res3);
  assert.equal(res1.states.aiChat.enabled, true);
  assert.equal(fetcherCallCount, 1);
});

test('Cache: subsequent calls for same userId return cached result without new request', async () => {
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  let fetcherCallCount = 0;
  const mockFetcher = async () => {
    fetcherCallCount++;
    return fixture;
  };

  const cache = createAiCapabilitiesCache({ fetcher: mockFetcher });

  const firstResult = await cache.getCapabilities('user-200');
  assert.equal(fetcherCallCount, 1);
  assert.equal(firstResult.states.aiChat.enabled, true);

  // Second call for the same user
  const secondResult = await cache.getCapabilities('user-200');
  assert.equal(fetcherCallCount, 1, 'Fetcher must not be called again for cached user');
  assert.equal(secondResult, firstResult);

  // Synchronous inspection helper
  assert.equal(cache.getCached('user-200'), firstResult);
  assert.equal(cache.getInFlightPromise('user-200'), null);
});

test('Cache: userId change → previous result discarded and never returned to the new user', async () => {
  const fixtureA = loadFixture('capabilities-personal-tools-disabled.example.json');
  const fixtureB = {
    schemaVersion: 1,
    features: {
      ...getAllFeatureStates(null),
      aiChat: { enabled: false, reasonCode: 'PLAN_TIER_FORBIDDEN' },
    },
    limits: {},
  };

  let fetchCountA = 0;
  let fetchCountB = 0;

  const fetcherA = async () => {
    fetchCountA++;
    return fixtureA;
  };

  const fetcherB = async () => {
    fetchCountB++;
    return fixtureB;
  };

  const cache = createAiCapabilitiesCache();

  // User A loads capabilities
  const resA = await cache.getCapabilities('user-A', fetcherA);
  assert.equal(fetchCountA, 1);
  assert.equal(resA.states.aiChat.enabled, true);
  assert.equal(cache.getCurrentUserId(), 'user-A');

  // User switches to User B
  const resB = await cache.getCapabilities('user-B', fetcherB);
  assert.equal(fetchCountB, 1);
  assert.equal(resB.states.aiChat.enabled, false);
  assert.equal(cache.getCurrentUserId(), 'user-B');

  // Previous result for User A was discarded and is never returned to User B
  assert.equal(cache.getCached('user-A'), null);
  assert.notEqual(resB, resA);
  assert.equal(resB.states.aiChat.reasonCode, 'PLAN_TIER_FORBIDDEN');
});

test('Cache: logout (null, undefined, empty) → previous result discarded and returns all-disabled without calling fetcher', async () => {
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  let fetcherCallCount = 0;
  const mockFetcher = async () => {
    fetcherCallCount++;
    return fixture;
  };

  const cache = createAiCapabilitiesCache();

  // User logs in and fetches capabilities
  await cache.getCapabilities('user-active', mockFetcher);
  assert.equal(fetcherCallCount, 1);
  assert.ok(cache.getCached('user-active'));

  // User logs out (null)
  const nullResult = await cache.getCapabilities(null, mockFetcher);
  assert.equal(fetcherCallCount, 1, 'Fetcher must not be called on null user');
  assert.equal(nullResult.error, null);
  assert.equal(cache.getCurrentUserId(), null);
  assert.equal(cache.getCached('user-active'), null);
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(nullResult.states[key].enabled, false);
  }

  // Undefined user
  const undefinedResult = await cache.getCapabilities(undefined, mockFetcher);
  assert.equal(fetcherCallCount, 1, 'Fetcher must not be called on undefined user');
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(undefinedResult.states[key].enabled, false);
  }

  // Empty string user
  const emptyResult = await cache.getCapabilities('', mockFetcher);
  assert.equal(fetcherCallCount, 1, 'Fetcher must not be called on empty string user');
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(emptyResult.states[key].enabled, false);
  }

  // If user logs back in with 'user-active', cache was discarded so a fresh request is made
  await cache.getCapabilities('user-active', mockFetcher);
  assert.equal(fetcherCallCount, 2, 'Previous result must have been discarded on logout');
});

test('Cache: in-flight request race: user change before resolution discards previous user result', async () => {
  let resolveUserA;
  const slowFetcherA = () =>
    new Promise((resolve) => {
      resolveUserA = resolve;
    });

  const fixtureB = {
    schemaVersion: 1,
    features: {
      ...getAllFeatureStates(null),
      aiChat: { enabled: false, reasonCode: 'DISABLED_FOR_B' },
    },
    limits: {},
  };

  const cache = createAiCapabilitiesCache();

  // User A starts slow request
  const pA = cache.getCapabilities('user-A', slowFetcherA);

  // Before User A resolves, user switches to User B and finishes
  const pB = cache.getCapabilities('user-B', async () => fixtureB);
  const resB = await pB;

  assert.equal(resB.states.aiChat.reasonCode, 'DISABLED_FOR_B');
  assert.equal(cache.getCurrentUserId(), 'user-B');

  // Now User A's slow request resolves
  resolveUserA(loadFixture('capabilities-personal-tools-disabled.example.json'));
  const resA = await pA;

  // resA returns safe disabled state because user changed
  assert.equal(resA.states.aiChat.enabled, false);

  // User B's cached entry was NOT overwritten with User A's data
  assert.equal(cache.getCached('user-B'), resB);
  assert.equal(cache.getCached('user-A'), null);
});

test('A rejected capabilities call produces all-disabled states and no automatic retry', async () => {
  let callCount = 0;
  const failingFetcher = async () => {
    callCount++;
    const err = new Error('AI Service temporarily unavailable');
    err.status = 503;
    err.code = 'AI_DISABLED';
    throw err;
  };

  const cache = createAiCapabilitiesCache();

  // First call fails
  const result1 = await cache.getCapabilities('user-error', failingFetcher);

  assert.equal(callCount, 1);
  assert.ok(result1.error);
  assert.equal(result1.error.code, 'AI_DISABLED');
  assert.equal(result1.error.httpStatus, 503);
  assert.equal(result1.error.autoRetry, false);

  // All 11 features must be disabled
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(result1.states[key].enabled, false);
  }
  assert.deepEqual(result1.limits, {});
  assert.deepEqual(result1.pollingOptions, {});

  // Second call for the same user must NOT retry automatically
  const result2 = await cache.getCapabilities('user-error', failingFetcher);
  assert.equal(callCount, 1, 'Rejected call must not trigger automatic retry');
  assert.equal(result2, result1);
});

test('Concurrent callers during a rejected call all receive all-disabled states and single request', async () => {
  let callCount = 0;
  let rejectFetcher;

  const slowFailingFetcher = () => {
    callCount++;
    return new Promise((_, reject) => {
      rejectFetcher = reject;
    });
  };

  const cache = createAiCapabilitiesCache();

  const p1 = cache.getCapabilities('user-concurrent-fail', slowFailingFetcher);
  const p2 = cache.getCapabilities('user-concurrent-fail', slowFailingFetcher);

  assert.equal(callCount, 1);

  const error = new Error('Authentication required');
  error.status = 401;
  error.code = 'AUTHENTICATION_REQUIRED';
  rejectFetcher(error);

  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(r1, r2);
  assert.equal(r1.error.code, 'AUTHENTICATION_REQUIRED');
  assert.equal(r1.error.autoRetry, false);
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(r1.states[key].enabled, false);
  }
  assert.equal(callCount, 1);
});

test('Cache: force refresh clears cached failure or success and re-fetches', async () => {
  let callCount = 0;
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  const mockFetcher = async () => {
    callCount++;
    return fixture;
  };

  const cache = createAiCapabilitiesCache();

  await cache.getCapabilities('user-refresh', mockFetcher);
  assert.equal(callCount, 1);

  // Normal call uses cache
  await cache.getCapabilities('user-refresh', mockFetcher);
  assert.equal(callCount, 1);

  // Forced call re-fetches
  await cache.getCapabilities('user-refresh', mockFetcher, { force: true });
  assert.equal(callCount, 2);
});

test('Cache: invalidate() completely resets state', async () => {
  const fixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  const cache = createAiCapabilitiesCache();

  await cache.getCapabilities('user-inv', async () => fixture);
  assert.equal(cache.getCurrentUserId(), 'user-inv');
  assert.ok(cache.getCached('user-inv'));

  cache.invalidate();
  assert.equal(cache.getCurrentUserId(), null);
  assert.equal(cache.getCached('user-inv'), null);
});

test('aiCapabilitiesCache default singleton is an instance of AiCapabilitiesCache', () => {
  assert.ok(aiCapabilitiesCache instanceof AiCapabilitiesCache);
  assert.equal(typeof aiCapabilitiesCache.getCapabilities, 'function');
  assert.equal(typeof aiCapabilitiesCache.invalidate, 'function');
});
