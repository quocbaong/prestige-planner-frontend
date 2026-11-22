import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { createUpgradeRequestApi } from './upgradeRequestApi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function createFakeHttpClient(handlers = {}) {
  const calls = [];
  const makeMethod = (method) => async (url, arg2, arg3) => {
    calls.push({ method, url, arg2, arg3 });
    if (typeof handlers[method] === 'function') {
      return handlers[method](url, arg2, arg3);
    }
    return { status: 200, data: {} };
  };
  return {
    calls,
    get: makeMethod('get'),
    post: makeMethod('post'),
    put: makeMethod('put'),
  };
}

test('upgradeRequestApi.js and upgradeRequestValidation.js have no @/ or axios imports', () => {
  for (const file of ['upgradeRequestApi.js', 'upgradeRequestValidation.js']) {
    const code = readFileSync(join(__dirname, file), 'utf-8');
    assert.ok(!code.includes('@/'), `${file} must not import using @/`);
    assert.ok(!code.includes('axios'), `${file} must not import axios`);
    assert.ok(!code.includes('import.meta.env'), `${file} must not reference import.meta.env`);
  }
});

test('submitUpgradeRequest posts FormData with JSON Blob part "data" and part "document"', async () => {
  const fakeHttp = createFakeHttpClient({
    post: async () => ({ status: 201, data: { id: 'req-1', status: 'PENDING' } }),
  });
  const api = createUpgradeRequestApi(fakeHttp);
  const payload = { targetRole: 'ORGANIZER', entityType: 'BUSINESS', legalName: 'Cong ty ABC' };
  const file = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

  const result = await api.submitUpgradeRequest(payload, file);

  assert.equal(fakeHttp.calls.length, 1);
  const call = fakeHttp.calls[0];
  assert.equal(call.method, 'post');
  assert.equal(call.url, '/users/me/upgrade-requests');
  assert.ok(call.arg2 instanceof FormData);

  const dataPart = call.arg2.get('data');
  assert.ok(dataPart instanceof Blob);
  assert.equal(dataPart.type, 'application/json');
  assert.deepEqual(JSON.parse(await dataPart.text()), payload);

  const docPart = call.arg2.get('document');
  assert.ok(docPart instanceof Blob);
  assert.equal(await docPart.text(), '%PDF-1.4');
  assert.deepEqual(result, { id: 'req-1', status: 'PENDING' });
});

test('getMyLatestUpgradeRequest returns data on 200 and null on 204', async () => {
  const okClient = createFakeHttpClient({
    get: async () => ({ status: 200, data: { id: 'req-2', status: 'PENDING' } }),
  });
  const okApi = createUpgradeRequestApi(okClient);
  const latest = await okApi.getMyLatestUpgradeRequest();
  assert.equal(okClient.calls[0].url, '/users/me/upgrade-requests/latest');
  assert.deepEqual(latest, { id: 'req-2', status: 'PENDING' });

  const emptyClient = createFakeHttpClient({
    get: async () => ({ status: 204, data: '' }),
  });
  const emptyApi = createUpgradeRequestApi(emptyClient);
  const nothing = await emptyApi.getMyLatestUpgradeRequest();
  assert.equal(nothing, null);
});

test('updateUpgradeRequest sends PUT multipart with optional document', async () => {
  const fakeHttp = createFakeHttpClient({
    put: async () => ({ status: 200, data: { id: 'req-1', status: 'PENDING' } }),
  });
  const api = createUpgradeRequestApi(fakeHttp);
  const payload = { legalName: 'Updated Name' };

  await api.updateUpgradeRequest('req-1', payload);
  assert.equal(fakeHttp.calls[0].method, 'put');
  assert.equal(fakeHttp.calls[0].url, '/users/me/upgrade-requests/req-1');
  assert.ok(fakeHttp.calls[0].arg2 instanceof FormData);
  assert.equal(fakeHttp.calls[0].arg2.get('document'), null);

  const newFile = new Blob(['png'], { type: 'image/png' });
  await api.updateUpgradeRequest('req-1', payload, newFile);
  assert.ok(fakeHttp.calls[1].arg2.get('document') instanceof Blob);
});

test('withdrawUpgradeRequest posts to /users/me/upgrade-requests/{id}/withdraw', async () => {
  const fakeHttp = createFakeHttpClient({
    post: async () => ({ status: 200, data: { id: 'req-1', status: 'WITHDRAWN' } }),
  });
  const api = createUpgradeRequestApi(fakeHttp);

  const result = await api.withdrawUpgradeRequest('req-1');
  assert.equal(fakeHttp.calls[0].method, 'post');
  assert.equal(fakeHttp.calls[0].url, '/users/me/upgrade-requests/req-1/withdraw');
  assert.deepEqual(result, { id: 'req-1', status: 'WITHDRAWN' });
});

test('admin upgrade request endpoints call expected paths, params, and payloads', async () => {
  const fakeHttp = createFakeHttpClient();
  const api = createUpgradeRequestApi(fakeHttp);

  await api.listUpgradeRequests({ status: 'PENDING', page: 0, size: 20 });
  assert.equal(fakeHttp.calls[0].method, 'get');
  assert.equal(fakeHttp.calls[0].url, '/admin/upgrade-requests');
  assert.deepEqual(fakeHttp.calls[0].arg2, { params: { status: 'PENDING', page: 0, size: 20 } });

  await api.getUpgradeRequest('req-9');
  assert.equal(fakeHttp.calls[1].method, 'get');
  assert.equal(fakeHttp.calls[1].url, '/admin/upgrade-requests/req-9');

  await api.approveUpgradeRequest('req-9');
  assert.equal(fakeHttp.calls[2].method, 'post');
  assert.equal(fakeHttp.calls[2].url, '/admin/upgrade-requests/req-9/approve');

  await api.rejectUpgradeRequest('req-9', 'Thiếu giấy phép');
  assert.equal(fakeHttp.calls[3].method, 'post');
  assert.equal(fakeHttp.calls[3].url, '/admin/upgrade-requests/req-9/reject');
  assert.deepEqual(fakeHttp.calls[3].arg2, { note: 'Thiếu giấy phép' });
});

test('fetchUpgradeRequestDocument requests blob and returns {blob, contentType, filename}', async () => {
  const docBlob = new Blob(['%PDF'], { type: 'application/pdf' });
  const fakeHttp = createFakeHttpClient({
    get: async () => ({
      status: 200,
      data: docBlob,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': 'inline; filename="giay-phep.pdf"',
      },
    }),
  });
  const api = createUpgradeRequestApi(fakeHttp);

  const res = await api.fetchUpgradeRequestDocument('req-9');
  assert.equal(fakeHttp.calls[0].method, 'get');
  assert.equal(fakeHttp.calls[0].url, '/admin/upgrade-requests/req-9/document');
  assert.deepEqual(fakeHttp.calls[0].arg2, { responseType: 'blob' });
  assert.equal(res.blob, docBlob);
  assert.equal(res.contentType, 'application/pdf');
  assert.equal(res.filename, 'giay-phep.pdf');
});

test('role revocation endpoints call expected paths and resolve 204 to null', async () => {
  const fakeHttp = createFakeHttpClient({
    get: async (url) => {
      if (url === '/users/me/role-revocation-requests/latest') {
        return { status: 204, data: '' };
      }
      return { status: 200, data: { items: [] } };
    },
  });
  const api = createUpgradeRequestApi(fakeHttp);

  await api.submitRoleRevocation('Không còn hoạt động');
  assert.equal(fakeHttp.calls[0].method, 'post');
  assert.equal(fakeHttp.calls[0].url, '/users/me/role-revocation-requests');
  assert.deepEqual(fakeHttp.calls[0].arg2, { reason: 'Không còn hoạt động' });

  const latest = await api.getMyLatestRoleRevocation();
  assert.equal(fakeHttp.calls[1].method, 'get');
  assert.equal(fakeHttp.calls[1].url, '/users/me/role-revocation-requests/latest');
  assert.equal(latest, null);

  await api.withdrawRoleRevocation('rev-1');
  assert.equal(fakeHttp.calls[2].method, 'post');
  assert.equal(fakeHttp.calls[2].url, '/users/me/role-revocation-requests/rev-1/withdraw');

  await api.listRoleRevocations({ status: 'PENDING', page: 1, size: 10 });
  assert.equal(fakeHttp.calls[3].method, 'get');
  assert.equal(fakeHttp.calls[3].url, '/admin/role-revocation-requests');
  assert.deepEqual(fakeHttp.calls[3].arg2, { params: { status: 'PENDING', page: 1, size: 10 } });

  await api.getRoleRevocation('rev-1');
  assert.equal(fakeHttp.calls[4].method, 'get');
  assert.equal(fakeHttp.calls[4].url, '/admin/role-revocation-requests/rev-1');

  await api.getRoleRevocationObligations('rev-1');
  assert.equal(fakeHttp.calls[5].method, 'get');
  assert.equal(fakeHttp.calls[5].url, '/admin/role-revocation-requests/rev-1/obligations');

  await api.approveRoleRevocation('rev-1');
  assert.equal(fakeHttp.calls[6].method, 'post');
  assert.equal(fakeHttp.calls[6].url, '/admin/role-revocation-requests/rev-1/approve');

  await api.rejectRoleRevocation('rev-1', 'Còn sự kiện đang mở');
  assert.equal(fakeHttp.calls[7].method, 'post');
  assert.equal(fakeHttp.calls[7].url, '/admin/role-revocation-requests/rev-1/reject');
  assert.deepEqual(fakeHttp.calls[7].arg2, { note: 'Còn sự kiện đang mở' });
});
