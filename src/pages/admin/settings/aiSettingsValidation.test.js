import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_DAILY_LIMIT_KEY,
  extractBannerDailyLimit,
  isTransientNetworkError,
  saveAiSettingWithKey,
  shouldSaveAiSetting,
  validateBannerDailyLimit,
} from './aiSettingsValidation.js';

test('validateBannerDailyLimit accepts integers from 1 to 10', () => {
  for (const input of [1, '1', '5', ' 10 ', 10]) {
    const result = validateBannerDailyLimit(input);
    assert.equal(result.valid, true);
    assert.equal(result.error, '');
    assert.equal(result.value, Number(String(input).trim()));
  }
});

test('validateBannerDailyLimit rejects values outside 1-10 or non-integers', () => {
  for (const input of ['', ' ', null, undefined, 0, '0', -1, 11, '11', 1.5, '5.5', 'abc', '5px', NaN, Infinity]) {
    const result = validateBannerDailyLimit(input);
    assert.equal(result.valid, false);
    assert.equal(result.value, null);
    assert.ok(result.error.length > 0);
  }
});

test('extractBannerDailyLimit reads banner.dailyGenerationsPerOrganizer from list response', () => {
  const response = {
    data: [
      { settingKey: 'other.key', settingValue: '99', valueType: 'integer' },
      { settingKey: BANNER_DAILY_LIMIT_KEY, settingValue: '7', valueType: 'integer' },
    ],
  };
  assert.equal(extractBannerDailyLimit(response), '7');
  assert.equal(extractBannerDailyLimit({ data: [] }), '');
});

test('isTransientNetworkError distinguishes network/timeout errors from HTTP responses', () => {
  assert.equal(isTransientNetworkError(new Error('Network Error')), true);
  assert.equal(isTransientNetworkError({ code: 'ECONNABORTED' }), true);
  assert.equal(isTransientNetworkError({ response: { status: 422 } }), false);
  assert.equal(isTransientNetworkError({ response: { status: 409 } }), false);
  assert.equal(isTransientNetworkError({ response: { status: 403 } }), false);
});

test('saveAiSettingWithKey reuses Idempotency-Key on retry after network error and creates a new key on next Save click', async () => {
  const keys = ['key-1', 'key-2', 'key-3'];
  let keyIndex = 0;
  const createKey = () => keys[keyIndex++];

  const sentCalls = [];
  let attempt = 0;
  const saveAi = async (value, idempotencyKey) => {
    attempt += 1;
    sentCalls.push({ value, idempotencyKey });
    if (attempt === 1) {
      const networkErr = new Error('timeout of 15000ms exceeded');
      networkErr.code = 'ECONNABORTED';
      throw networkErr;
    }
    return { status: 200 };
  };

  let getAiCalls = 0;
  const getAi = async () => {
    getAiCalls += 1;
    return {
      data: [{ settingKey: BANNER_DAILY_LIMIT_KEY, settingValue: '6', valueType: 'integer' }],
    };
  };

  // First Save click fails with timeout
  const firstAttempt = await saveAiSettingWithKey({
    value: 6,
    pendingState: null,
    saveAi,
    getAi,
    createKey,
  });
  assert.equal(firstAttempt.ok, false);
  assert.equal(firstAttempt.idempotencyKey, 'key-1');
  assert.deepEqual(firstAttempt.nextPendingState, { key: 'key-1', value: '6' });
  assert.equal(getAiCalls, 0);

  // Retry after network error reuses the exact same Idempotency-Key
  const retryAttempt = await saveAiSettingWithKey({
    value: 6,
    pendingState: firstAttempt.nextPendingState,
    saveAi,
    getAi,
    createKey,
  });
  assert.equal(retryAttempt.ok, true);
  assert.equal(retryAttempt.idempotencyKey, 'key-1');
  assert.equal(retryAttempt.nextPendingState, null);
  assert.equal(getAiCalls, 1);
  assert.equal(extractBannerDailyLimit(retryAttempt.refreshed), '6');

  // Next Save click uses a new Idempotency-Key
  const nextSave = await saveAiSettingWithKey({
    value: 8,
    pendingState: retryAttempt.nextPendingState,
    saveAi,
    getAi,
    createKey,
  });
  assert.equal(nextSave.ok, true);
  assert.equal(nextSave.idempotencyKey, 'key-2');
  assert.equal(getAiCalls, 2);

  assert.deepEqual(sentCalls, [
    { value: '6', idempotencyKey: 'key-1' },
    { value: '6', idempotencyKey: 'key-1' },
    { value: '8', idempotencyKey: 'key-2' },
  ]);
});

test('shouldSaveAiSetting only saves when user is ADMIN and AI setting loaded', () => {
  assert.equal(shouldSaveAiSetting({ isAdmin: true, aiSettingUnavailable: false }), true);
  assert.equal(shouldSaveAiSetting({ isAdmin: true, aiSettingUnavailable: true }), false);
  assert.equal(shouldSaveAiSetting({ isAdmin: false, aiSettingUnavailable: false }), false);
  assert.equal(shouldSaveAiSetting({ isAdmin: false, aiSettingUnavailable: true }), false);
});
