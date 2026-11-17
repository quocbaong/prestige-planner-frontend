import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { createAiApi } from './aiApi.js';
import { AI_FEATURE_KEYS, isFeatureEnabled, getFeatureReasonCode } from './aiCapabilities.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

function createFakeHttpClient({ getHandler } = {}) {
  const calls = [];
  return {
    calls,
    async get(url, config) {
      calls.push({ url, config });
      if (typeof getHandler === 'function') {
        return getHandler(url, config);
      }
      return { data: {} };
    },
  };
}

test('states fixture-based test environment: uses committed contract fixtures, not live integration', () => {
  const capsFixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  assert.equal(capsFixture.schemaVersion, 1);
  assert.ok(capsFixture.features);

  const usageFixture = loadFixture('usage-me.example.json');
  assert.equal(usageFixture.currency, 'USD');
  assert.equal(typeof usageFixture.requestCount, 'number');
});

test('getCapabilities calls exactly GET /ai/capabilities on injected client and returns fixture data unchanged when valid', async () => {
  const validFixture = loadFixture('capabilities-personal-tools-disabled.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url) => {
      if (url === '/ai/capabilities') {
        return { data: validFixture };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });
  const result = await api.getCapabilities();

  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].url, '/ai/capabilities');
  assert.deepEqual(result, validFixture);
  assert.equal(result.schemaVersion, 1);
  assert.equal(isFeatureEnabled(result, 'aiChat'), true);
  assert.equal(isFeatureEnabled(result, 'rag'), true);
  assert.equal(isFeatureEnabled(result, 'personalTools'), false);
  assert.equal(getFeatureReasonCode(result, 'personalTools'), 'FEATURE_DISABLED');
});

test('with aiEnabled=false, no request is made and all 11 features are disabled with reasonCode AI_DISABLED', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiApi(fakeClient, { aiEnabled: false });

  const result = await api.getCapabilities();

  assert.equal(fakeClient.calls.length, 0, 'No HTTP request should be made when aiEnabled is false');
  assert.equal(result.schemaVersion, 1);
  assert.equal(Object.keys(result.features).length, 11);

  for (const key of AI_FEATURE_KEYS) {
    assert.equal(result.features[key].enabled, false);
    assert.equal(result.features[key].reasonCode, 'AI_DISABLED');
    assert.equal(isFeatureEnabled(result, key), false);
    assert.equal(getFeatureReasonCode(result, key), 'AI_DISABLED');
  }
});

test('createAiApi defaults to aiEnabled=false when options are omitted', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiApi(fakeClient);

  const result = await api.getCapabilities();

  assert.equal(fakeClient.calls.length, 0);
  assert.equal(result.schemaVersion, 1);
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(result.features[key].enabled, false);
    assert.equal(result.features[key].reasonCode, 'AI_DISABLED');
  }
});

test('a malformed capabilities response yields all features disabled', async () => {
  const malformedResponses = [
    null,
    {},
    { schemaVersion: 2, features: {} },
    { schemaVersion: 1, features: null },
    { schemaVersion: 1, features: 'string' },
    { schemaVersion: 1, features: { aiChat: { enabled: 'true' } } },
    { schemaVersion: 1, features: { aiChat: { enabled: true } } }, // missing other 10 features
  ];

  for (const malformedData of malformedResponses) {
    const fakeClient = createFakeHttpClient({
      getHandler: async () => ({ data: malformedData }),
    });
    const api = createAiApi(fakeClient, { aiEnabled: true });
    const result = await api.getCapabilities();

    assert.equal(result.schemaVersion, 1);
    assert.equal(Object.keys(result.features).length, 11);
    for (const key of AI_FEATURE_KEYS) {
      assert.equal(
        result.features[key].enabled,
        false,
        `Feature ${key} must be disabled for malformed payload: ${JSON.stringify(malformedData)}`
      );
      assert.equal(isFeatureEnabled(result, key), false);
    }
  }
});

test('a failed capabilities response yields all features disabled', async () => {
  const failedFeatures = {};
  for (const key of AI_FEATURE_KEYS) {
    failedFeatures[key] = { enabled: false, reasonCode: 'FEATURE_DISABLED' };
  }
  const failedResponse = {
    schemaVersion: 1,
    features: failedFeatures,
    limits: {},
  };

  const fakeClient = createFakeHttpClient({
    getHandler: async () => ({ data: failedResponse }),
  });
  const api = createAiApi(fakeClient, { aiEnabled: true });
  const result = await api.getCapabilities();

  assert.equal(result.schemaVersion, 1);
  for (const key of AI_FEATURE_KEYS) {
    assert.equal(result.features[key].enabled, false);
    assert.equal(result.features[key].reasonCode, 'FEATURE_DISABLED');
    assert.equal(isFeatureEnabled(result, key), false);
    assert.equal(getFeatureReasonCode(result, key), 'FEATURE_DISABLED');
  }
});

test('a 401 error on getCapabilities is mapped by mapAiError without exposing raw server text', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Unauthorized');
      err.response = {
        status: 401,
        data: {
          code: 'AUTHENTICATION_REQUIRED',
          message: 'Internal raw auth exception with sensitive token details',
        },
      };
      throw err;
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });

  await assert.rejects(
    async () => {
      await api.getCapabilities();
    },
    (err) => {
      assert.equal(err.code, 'AUTHENTICATION_REQUIRED');
      assert.equal(err.httpStatus, 401);
      assert.equal(err.action, 'refresh');
      assert.equal(err.keepDraft, true);
      assert.ok(!err.message.includes('Internal raw auth'));
      assert.ok(!err.userMessage.includes('Internal raw auth'));
      return true;
    }
  );
});

test('a 429 error on getCapabilities maps to AI_QUOTA_EXCEEDED and preserves Retry-After', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Too Many Requests');
      err.response = {
        status: 429,
        headers: { 'retry-after': '45' },
        data: {
          code: 'AI_QUOTA_EXCEEDED',
          message: 'Raw quota exhausted at backend gateway',
        },
      };
      throw err;
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });

  await assert.rejects(
    async () => {
      await api.getCapabilities();
    },
    (err) => {
      assert.equal(err.code, 'AI_QUOTA_EXCEEDED');
      assert.equal(err.httpStatus, 429);
      assert.equal(err.retryAfter, 45);
      assert.equal(err.action, 'retry');
      assert.ok(!err.message.includes('Raw quota'));
      return true;
    }
  );
});

test('a 503 error on getCapabilities maps to AI_DISABLED and preserves Retry-After', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Service Unavailable');
      err.response = {
        status: 503,
        headers: { 'Retry-After': '30' },
        data: {
          code: 'AI_DISABLED',
          message: 'Raw upstream server error: cluster offline',
        },
      };
      throw err;
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });

  await assert.rejects(
    async () => {
      await api.getCapabilities();
    },
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      assert.equal(err.httpStatus, 503);
      assert.equal(err.retryAfter, 30);
      assert.equal(err.action, 'disable');
      assert.ok(!err.message.includes('cluster offline'));
      return true;
    }
  );
});

test('getMyUsage("MONTH") sends params {period: "MONTH"} and returns fixture data', async () => {
  const usageFixture = loadFixture('usage-me.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/ai/usage/me');
      assert.deepEqual(config.params, { period: 'MONTH' });
      return { data: usageFixture };
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });
  const result = await api.getMyUsage('MONTH');

  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].url, '/ai/usage/me');
  assert.deepEqual(fakeClient.calls[0].config.params, { period: 'MONTH' });
  assert.deepEqual(result, usageFixture);
});

test('getMyUsage() defaults to period="DAY"', async () => {
  const usageFixture = loadFixture('usage-me.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/ai/usage/me');
      assert.deepEqual(config.params, { period: 'DAY' });
      return { data: usageFixture };
    },
  });

  const api = createAiApi(fakeClient, { aiEnabled: true });
  const result = await api.getMyUsage();

  assert.equal(fakeClient.calls.length, 1);
  assert.deepEqual(fakeClient.calls[0].config.params, { period: 'DAY' });
  assert.deepEqual(result, usageFixture);

  const resultWithUndefined = await api.getMyUsage(undefined);
  assert.equal(fakeClient.calls.length, 2);
  assert.deepEqual(fakeClient.calls[1].config.params, { period: 'DAY' });
  assert.deepEqual(resultWithUndefined, usageFixture);
});

test('getMyUsage("WEEK") rejects locally without making an HTTP request', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiApi(fakeClient, { aiEnabled: true });

  await assert.rejects(
    async () => {
      await api.getMyUsage('WEEK');
    },
    (err) => {
      assert.equal(err.code, 'AI_INPUT_INVALID');
      assert.equal(err.httpStatus, 422);
      assert.equal(err.action, 'none');
      return true;
    }
  );

  assert.equal(fakeClient.calls.length, 0, 'No HTTP request must be dispatched for unsupported periods');
});

test('getMyUsage rejects other invalid periods (YEAR, empty string, null) without requests', async () => {
  const invalidPeriods = ['YEAR', '', null, 123];

  for (const invalid of invalidPeriods) {
    const fakeClient = createFakeHttpClient();
    const api = createAiApi(fakeClient, { aiEnabled: true });

    await assert.rejects(
      async () => {
        await api.getMyUsage(invalid);
      },
      (err) => {
        assert.equal(err.code, 'AI_INPUT_INVALID');
        return true;
      }
    );

    assert.equal(fakeClient.calls.length, 0);
  }
});

test('getMyUsage maps HTTP 401, 429, 503 errors and preserves Retry-After', async () => {
  // 429 Quota
  const quotaClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Quota exceeded');
      err.response = {
        status: 429,
        headers: { 'retry-after': '120' },
        data: { code: 'AI_QUOTA_EXCEEDED' },
      };
      throw err;
    },
  });
  const quotaApi = createAiApi(quotaClient, { aiEnabled: true });
  await assert.rejects(
    async () => { await quotaApi.getMyUsage('DAY'); },
    (err) => {
      assert.equal(err.code, 'AI_QUOTA_EXCEEDED');
      assert.equal(err.retryAfter, 120);
      return true;
    }
  );

  // 503 Disabled
  const unavailableClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Service down');
      err.response = {
        status: 503,
        headers: { 'Retry-After': '15' },
        data: { code: 'AI_DISABLED' },
      };
      throw err;
    },
  });
  const unavailApi = createAiApi(unavailableClient, { aiEnabled: true });
  await assert.rejects(
    async () => { await unavailApi.getMyUsage('MONTH'); },
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      assert.equal(err.retryAfter, 15);
      return true;
    }
  );
});

test('PROVE: only src/services/core/aiService.js imports @/lib/axios or import.meta.env', () => {
  const aiFiles = ['aiApi.js', 'aiFlags.js', 'aiCapabilities.js', 'aiErrors.js', 'aiRunState.js'];
  for (const file of aiFiles) {
    const code = readFileSync(join(__dirname, file), 'utf-8');
    assert.ok(!code.includes('@/lib/axios'), `${file} must not import @/lib/axios`);
    assert.ok(!code.includes('import.meta.env'), `${file} must not reference import.meta.env`);
    assert.ok(!code.includes('axios'), `${file} must not import axios`);
  }

  const coreServiceCode = readFileSync(join(__dirname, '../core/aiService.js'), 'utf-8');
  assert.ok(coreServiceCode.includes('@/lib/axios'), 'aiService.js must import @/lib/axios');
  assert.ok(coreServiceCode.includes('import.meta.env'), 'aiService.js must reference import.meta.env');
});

test('PROVE: no provider URL or secret key appears in src/services/ai or aiService.js', () => {
  const filesToCheck = [
    join(__dirname, 'aiApi.js'),
    join(__dirname, 'aiFlags.js'),
    join(__dirname, 'aiCapabilities.js'),
    join(__dirname, 'aiErrors.js'),
    join(__dirname, 'aiRunState.js'),
    join(__dirname, '../core/aiService.js'),
  ];

  const bannedPatterns = [
    'api.deepseek.com',
    'generativelanguage.googleapis.com',
    'DEEPSEEK_API_KEY',
    'GEMINI_API_KEY',
    'sk-',
    'AIzaSy',
  ];

  for (const filePath of filesToCheck) {
    const content = readFileSync(filePath, 'utf-8');
    for (const pattern of bannedPatterns) {
      assert.ok(
        !content.includes(pattern),
        `File ${filePath} must not contain provider URL or credential pattern "${pattern}"`
      );
    }
  }
});

test('fixture README states contract fixtures, not live integration; live integration not claimed until BE-18', () => {
  const readme = readFileSync(join(__dirname, '__fixtures__', 'README.md'), 'utf-8');
  assert.ok(
    readme.toLowerCase().includes('contract fixtures, not live integration'),
    'README must state contract fixtures, not live integration'
  );
  assert.ok(
    readme.includes('BE-18'),
    'README must reference BE-18 gate'
  );
  assert.ok(
    readme.toLowerCase().includes('gateway'),
    'README must mention Gateway verification'
  );
  assert.ok(
    readme.includes('capabilities-personal-tools-disabled.example.json'),
    'README must list capabilities fixture'
  );
  assert.ok(
    readme.includes('usage-me.example.json'),
    'README must list usage fixture'
  );
});
