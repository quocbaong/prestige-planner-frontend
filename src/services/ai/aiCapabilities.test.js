import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  AI_FEATURE_KEYS,
  AI_FEATURE_KEYS_SET,
  isValidFeatureKey,
  isFeatureEnabled,
  getFeatureReasonCode,
  getFeatureState,
  getAllFeatureStates,
  getCapabilityLimits,
  getPollingOptions,
} from './aiCapabilities.js';
import { createPollingController, POLLING_CONFIG } from './aiRunState.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

test('AI_FEATURE_KEYS strictly covers the 11 keys from API §2', () => {
  const expectedKeys = [
    'aiChat',
    'rag',
    'personalTools',
    'copilot',
    'knowledge',
    'recommendations',
    'sentiment',
    'forecasting',
    'pricing',
    'handover',
    'aiAssistedReply',
  ];

  assert.equal(AI_FEATURE_KEYS.length, 11);
  for (const key of expectedKeys) {
    assert.equal(AI_FEATURE_KEYS_SET.has(key), true, `Feature key ${key} must exist in AI_FEATURE_KEYS`);
    assert.equal(isValidFeatureKey(key), true, `isValidFeatureKey(${key}) must be true`);
  }

  // Reject non-whitelisted keys
  assert.equal(isValidFeatureKey('unknownFeature'), false);
  assert.equal(isValidFeatureKey('adminTools'), false);
  assert.equal(isValidFeatureKey('superUser'), false);
  assert.equal(isValidFeatureKey(''), false);
  assert.equal(isValidFeatureKey(null), false);
  assert.equal(isValidFeatureKey(undefined), false);
  assert.equal(isValidFeatureKey(123), false);
});

test('PROVE: a missing capabilities response yields every feature disabled', () => {
  const missingInputs = [
    null,
    undefined,
    {},
    { schemaVersion: 1 },
    { features: null },
    { features: {} },
    'string',
    12345,
    false,
    [],
  ];

  for (const missing of missingInputs) {
    for (const key of AI_FEATURE_KEYS) {
      assert.equal(
        isFeatureEnabled(missing, key),
        false,
        `Feature ${key} must be disabled for missing/invalid capabilities: ${JSON.stringify(missing)}`
      );
      assert.equal(
        getFeatureReasonCode(missing, key),
        null,
        `ReasonCode for ${key} must be null for missing capabilities`
      );
    }

    const allStates = getAllFeatureStates(missing);
    for (const key of AI_FEATURE_KEYS) {
      assert.deepEqual(allStates[key], { enabled: false, reasonCode: null });
    }
  }
});

test('isFeatureEnabled accepts only API §2 keys and rejects arbitrary keys', () => {
  const validCapabilities = {
    schemaVersion: 1,
    features: {
      aiChat: { enabled: true, reasonCode: null },
      arbitraryFeature: { enabled: true, reasonCode: null },
      adminConsole: true,
    },
    limits: {},
  };

  assert.equal(isFeatureEnabled(validCapabilities, 'aiChat'), true);
  // Arbitrary or untrusted keys must always evaluate to false
  assert.equal(isFeatureEnabled(validCapabilities, 'arbitraryFeature'), false);
  assert.equal(isFeatureEnabled(validCapabilities, 'adminConsole'), false);
  assert.equal(isFeatureEnabled(validCapabilities, 'otherFeature'), false);
  assert.equal(isFeatureEnabled(validCapabilities, null), false);
  assert.equal(isFeatureEnabled(validCapabilities, undefined), false);
});

test('correctly evaluates enabled features and reasonCodes from CapabilityResponse fixture', () => {
  const mockCapabilityResponse = {
    schemaVersion: 1,
    features: {
      aiChat: { enabled: true, reasonCode: null },
      rag: { enabled: true, reasonCode: null },
      personalTools: { enabled: false, reasonCode: 'AUTH_DELEGATION_REQUIRED' },
      copilot: { enabled: true, reasonCode: null },
      knowledge: { enabled: false, reasonCode: 'EMPTY_COLLECTION' },
      recommendations: { enabled: true, reasonCode: null },
      sentiment: { enabled: false, reasonCode: 'AUDIT_POLICY_REQUIRED' },
      forecasting: { enabled: false, reasonCode: 'INSUFFICIENT_DATA' },
      pricing: { enabled: false, reasonCode: 'FEATURE_FLAG_DISABLED' },
      handover: { enabled: true, reasonCode: null },
      aiAssistedReply: { enabled: false, reasonCode: 'CHAT_PARTICIPANT_REQUIRED' },
    },
    limits: {
      messageMaxChars: 4000,
      briefMaxChars: 2000,
      maxActiveRunsPerUser: 1,
      pollingInitialMs: 2000,
      pollingMaxMs: 10000,
    },
  };

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'aiChat'), true);
  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'rag'), true);
  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'copilot'), true);
  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'recommendations'), true);
  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'handover'), true);

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'personalTools'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'personalTools'), 'AUTH_DELEGATION_REQUIRED');

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'knowledge'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'knowledge'), 'EMPTY_COLLECTION');

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'sentiment'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'sentiment'), 'AUDIT_POLICY_REQUIRED');

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'forecasting'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'forecasting'), 'INSUFFICIENT_DATA');

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'pricing'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'pricing'), 'FEATURE_FLAG_DISABLED');

  assert.equal(isFeatureEnabled(mockCapabilityResponse, 'aiAssistedReply'), false);
  assert.equal(getFeatureReasonCode(mockCapabilityResponse, 'aiAssistedReply'), 'CHAT_PARTICIPANT_REQUIRED');

  // getFeatureState
  const personalToolsState = getFeatureState(mockCapabilityResponse, 'personalTools');
  assert.deepEqual(personalToolsState, {
    enabled: false,
    reasonCode: 'AUTH_DELEGATION_REQUIRED',
  });

  // getCapabilityLimits
  const limits = getCapabilityLimits(mockCapabilityResponse);
  assert.equal(limits.messageMaxChars, 4000);
  assert.equal(limits.pollingInitialMs, 2000);
  assert.equal(limits.pollingMaxMs, 10000);
});

test('handles direct features dictionary and boolean values safely', () => {
  const directFeatures = {
    aiChat: true,
    rag: { enabled: false, reasonCode: 'INDEX_BUILDING' },
    handover: false,
  };

  assert.equal(isFeatureEnabled(directFeatures, 'aiChat'), true);
  assert.equal(isFeatureEnabled(directFeatures, 'rag'), false);
  assert.equal(getFeatureReasonCode(directFeatures, 'rag'), 'INDEX_BUILDING');
  assert.equal(isFeatureEnabled(directFeatures, 'handover'), false);
  assert.equal(isFeatureEnabled(directFeatures, 'copilot'), false);
});

test('treats truthy non-boolean values as disabled (safe strictness)', () => {
  const looseInputs = {
    features: {
      aiChat: { enabled: 'true' }, // String, not boolean true
      rag: { enabled: 1 },         // Number, not boolean true
      copilot: { enabled: {} },    // Object, not boolean true
    },
  };

  assert.equal(isFeatureEnabled(looseInputs, 'aiChat'), false);
  assert.equal(isFeatureEnabled(looseInputs, 'rag'), false);
  assert.equal(isFeatureEnabled(looseInputs, 'copilot'), false);
});

test('PROVE: no module imports axios, socket.io-client or network APIs', () => {
  const source = readFileSync(join(__dirname, 'aiCapabilities.js'), 'utf-8');
  assert.equal(/from\s+['"]axios['"]/.test(source), false, 'Must not import axios');
  assert.equal(/from\s+['"]socket\.io-client['"]/.test(source), false, 'Must not import socket.io-client');
  assert.equal(/from\s+['"]node:http['"]/.test(source), false, 'Must not import node:http');
  assert.equal(/from\s+['"]node:https['"]/.test(source), false, 'Must not import node:https');
  assert.equal(/fetch\(/.test(source), false, 'Must not use fetch');
});

test('polling uses the server limits from capabilities and falls back to POLLING_CONFIG only when absent', () => {
  const caps = { schemaVersion: 1, features: {}, limits: { pollingInitialMs: 1000, pollingMaxMs: 4000 } };
  assert.deepEqual(getPollingOptions(caps), { initialMs: 1000, maxMs: 4000 });
  const controller = createPollingController(getPollingOptions(caps));
  assert.equal(controller.getNextDelay({ status: 'RUNNING' }), 1000);
  assert.equal(controller.getNextDelay({ status: 'RUNNING' }), 1500);
  for (let i = 0; i < 10; i += 1) controller.getNextDelay({ status: 'RUNNING' });
  assert.equal(controller.getNextDelay({ status: 'RUNNING' }), 4000);

  for (const missing of [null, {}, { limits: {} }, { limits: { pollingInitialMs: 0, pollingMaxMs: '5000' } }]) {
    assert.deepEqual(getPollingOptions(missing), {});
    const fallback = createPollingController(getPollingOptions(missing));
    assert.equal(fallback.getNextDelay({ status: 'RUNNING' }), POLLING_CONFIG.INITIAL_INTERVAL_MS);
  }
});

test('BR-07: the listed pages and the vendor navigation do not present rule-based or static text as AI', () => {
  const pages = [
    ['../../pages/organizer/reports/OrganizerReportAnalyticsPage.jsx', ['Gợi ý AI']],
    ['../../pages/vendor/dashboard/VendorDashboardPage.jsx', ['AI gợi ý', 'Gợi ý AI', '35%']],
    ['../../pages/organizer/events/OrganizerEventsPage.jsx', ['Gợi ý AI']],
    ['../../pages/admin/reports/AdminReportsPage.jsx', ['Hệ thống AI', 'Phân tích AI']],
    ['../../pages/organizer/reports/OrganizerReportPage.jsx', ['tạo báo cáo AI']],
    ['../../pages/vendor/reports/VendorReportsPage.jsx', ['AI Business Assistant', 'Phân tích dữ liệu thực tế']],
    ['../../pages/admin/events/GlobalEventsPage.jsx', ['AI Hệ thống', 'Hệ thống AI']],
    ['../../pages/shared/SupportPage.jsx', ['Prestige Planner AI', 'trợ lý ảo']],
  ];
  // Owner decision 2026-11-16: OrganizerReportTemplatesPage.jsx is kept unchanged (its unreachable AI report modal stays), so it is not listed here.
  // Owner decision 2026-11-16: the vendor 'AI hỗ trợ' entry and its /vendor/ai alias route are removed until a real AI tab exists.
  pages.push(
    ['../../components/layouts/vendor/VendorSidebar.jsx', ['/vendor/ai', 'AI hỗ trợ']],
    ['../../components/layouts/vendor/VendorHeader.jsx', ['/vendor/ai', 'Trợ lý thông minh']],
    ['../../pages/shared/ChatPage.jsx', ['/vendor/ai']],
    ['../../router/AppRouter.jsx', ['path="ai"']],
  );
  for (const [file, banned] of pages) {
    const code = readFileSync(join(__dirname, file), 'utf-8');
    for (const phrase of banned) assert.ok(!code.includes(phrase), `${file} must not contain "${phrase}"`);
  }
});
