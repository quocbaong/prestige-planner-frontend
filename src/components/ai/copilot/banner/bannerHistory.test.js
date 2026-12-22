import test from 'node:test';
import assert from 'node:assert/strict';
import { appendSet, restoreSets, backgroundError } from './bannerHistory.js';
import { buildCreateGenerationBody } from '../../../../services/ai/aiCopilotApi.js';
import { readAiCreateSnapshot, writeAiCreateSnapshot } from '../copilotPreview.js';

const id = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const expiresAt = '2099-01-01T00:00:00Z';
const set = { type: 'BANNER', id, expiresAt, status: 'SUCCEEDED', artifact: { images: [{imageId: other}] } };

test('only successful new sets advance the viewer, preserving selection and dismissal', () => {
  const initial = appendSet(restoreSets(null), set);
  initial.selected = id;
  initial.versions[0].dismissed = true;
  assert.equal(appendSet(initial, { ...set, id: other, status: 'FAILED' }), initial);
  assert.equal(appendSet(initial, set), initial);
  const next = appendSet(initial, { ...set, id: other });
  assert.equal(next.active, other);
  assert.equal(next.selected, id);
  assert.equal(next.versions[0].dismissed, true);
  assert.equal(next.versions[1].dismissed, false);
  assert.equal(restoreSets(next, Date.parse(expiresAt)).versions.length, 0);
});

test('successful improvement closes suggestions on both versions, failures leave them open', () => {
  const initial = appendSet(restoreSets(null), set);
  const next = { ...set, id: other, artifact: { ...set.artifact, improvedFrom: id } };
  assert.equal(appendSet(initial, { ...next, status: 'FAILED' }).versions[0].dismissed, false);
  const restored = restoreSets(appendSet(initial, next));
  assert.deepEqual(restored.versions.map(v => v.dismissed), [true, true]);
  assert.equal(restored.active, other);
});

test('reload keeps set IDs and the chosen version with no image blobs', () => {
  const db = new Map();
  const storage = { setItem: (k,v) => db.set(k,v), getItem: k => db.get(k) };
  const bannerSets = appendSet(restoreSets(null), set);
  bannerSets.background = { id: other, expiresAt };
  bannerSets.selected = id;
  assert.ok(writeAiCreateSnapshot(id, { bannerSets, selectedBannerImageId: other }, storage));
  assert.deepEqual(restoreSets(readAiCreateSnapshot(id, storage).bannerSets), bannerSets);
  assert.equal([...db.values()][0].includes('"images"'), false);
});

test('banner request carries only valid optional references and keeps old payload unchanged', () => {
  const body = { type: 'BANNER', brief: 'IUH', locale: 'vi-VN', timezone: 'Asia/Ho_Chi_Minh' };
  assert.deepEqual(buildCreateGenerationBody(body), body);
  const next = { ...body, backgroundId: id, improveFrom: other };
  assert.deepEqual(buildCreateGenerationBody(next), next);
  assert.throws(() => buildCreateGenerationBody({ ...body, backgroundId: 'bad' }));
  assert.equal(buildCreateGenerationBody({ ...next, type: 'EVENT_DRAFT' }).backgroundId, undefined);
});

test('background validation rejects non-photos, empty and oversized files', () => {
  assert.ok(backgroundError({ type:'image/svg+xml', size:50 }));
  assert.ok(backgroundError({ type:'image/jpeg', size:0 }));
  assert.ok(backgroundError({ type:'image/png', size:10*1024*1024+1 }));
  assert.equal(backgroundError({ type:'image/webp', size:5000 }), '');
});
