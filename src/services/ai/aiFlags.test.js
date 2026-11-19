import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { isAiBuildEnabled } from './aiFlags.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

test('isAiBuildEnabled evaluates strictly to true only when VITE_AI_ENABLED is "true"', () => {
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: 'true' }), true);
});

test('isAiBuildEnabled defaults to false for false, missing, or malformed values', () => {
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: 'false' }), false);
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: '' }), false);
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: 'TRUE' }), false);
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: '1' }), false);
  assert.equal(isAiBuildEnabled({ VITE_AI_ENABLED: true }), false);
  assert.equal(isAiBuildEnabled({}), false);
  assert.equal(isAiBuildEnabled(null), false);
  assert.equal(isAiBuildEnabled(undefined), false);
  assert.equal(isAiBuildEnabled(), false);
});

test('PROVE: aiFlags.js has no network or environment imports', () => {
  const code = readFileSync(join(__dirname, 'aiFlags.js'), 'utf-8');
  assert.ok(!code.includes('axios'), 'aiFlags.js must not import axios');
  assert.ok(!code.includes('import.meta.env'), 'aiFlags.js must not reference import.meta.env directly');
  assert.ok(!code.includes('fetch('), 'aiFlags.js must not use fetch');
});
