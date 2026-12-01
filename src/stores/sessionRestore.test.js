import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Execute the provider's actual restore body with controlled network and state dependencies.
const source = readFileSync(new URL('./AuthContext.jsx', import.meta.url), 'utf8');
const body = source.split('const restore = async () => {')[1].split('\n    };')[0];
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const restore = new AsyncFunction('localStorage', 'refreshAccessToken', 'sanitizeUser',
  'profileFromAccessToken', 'clearSession', 'setUser', 'setSessionError', 'cancelled', body);

const profile = { id: 'owner', role: 'ORGANIZER', fullName: 'Test' };
function scenario() {
  const state = { user: null, error: null, cleared: false, cached: JSON.stringify(profile) };
  const storage = {
    getItem: () => state.cached,
    setItem: (_key, value) => { state.cached = value; },
    removeItem: () => { state.cached = null; },
  };
  return { state, storage, run: (refresh, cancelled = false) => restore(storage, refresh, (x) => x,
    () => profile, () => { state.cleared = true; state.cached = null; },
    (user) => { state.user = user; }, (error) => { state.error = error; }, cancelled) };
}

for (const failure of [{ code: 'ERR_NETWORK' }, { code: 'ECONNABORTED' },
  { apiError: { status: 500 } }, { apiError: { status: 503 } }]) {
  test(`temporary failure ${JSON.stringify(failure)} preserves cache and permits retry`, async () => {
    const h = scenario();
    await h.run(async () => { throw failure; });
    assert.equal(h.state.user, null);
    assert.ok(h.state.error);
    assert.equal(h.state.cleared, false);
    assert.equal(h.state.cached, JSON.stringify(profile));
    await h.run(async () => ({ data: { accessToken: 'fresh' } }));
    assert.deepEqual(h.state.user, profile);
    assert.equal(h.state.error, null);
  });
}

test('401 clears session and resolves to signed out', async () => {
  const h = scenario();
  await h.run(async () => { throw { apiError: { status: 401 } }; });
  assert.equal(h.state.cleared, true);
  assert.equal(h.state.user, null);
  assert.equal(h.state.error, null);
});

test('cancelled restore cannot clear session or change state', async () => {
  const h = scenario();
  await h.run(async () => { throw { apiError: { status: 401 } }; }, true);
  assert.equal(h.state.cleared, false);
  assert.equal(h.state.error, null);
});

test('valid refresh restores even when browser storage is blocked', async () => {
  const h = scenario();
  for (const key of ['getItem', 'setItem', 'removeItem']) h.storage[key] = () => { throw new Error('blocked'); };
  await h.run(async () => ({ data: { accessToken: 'fresh' } }));
  assert.deepEqual(h.state.user, profile);
  assert.equal(h.state.error, null);
});
