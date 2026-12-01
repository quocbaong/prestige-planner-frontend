import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VERSION_CONFLICT_MESSAGE,
  buildUpdatePayload,
  isVersionConflict,
} from './eventVersion.js';

test('buildUpdatePayload always includes expectedVersion including version 0', () => {
  const form = {
    title: 'Tech Summit 2026',
    description: 'Hội nghị công nghệ thường niên',
    category: 'TECH',
    venue: 'GEM Center',
    address: '8 Nguyễn Bỉnh Khiêm',
    city: 'TP.HCM',
    startDate: '2026-12-10T09:00',
    endDate: '2026-12-10T17:00',
    bannerUrl: 'https://cdn.example.com/banner.jpg',
    maxAttendees: '300',
  };

  const payloadZero = buildUpdatePayload(form, 0);
  assert.equal(payloadZero.expectedVersion, 0);
  assert.equal(payloadZero.title, 'Tech Summit 2026');
  assert.equal(payloadZero.maxAttendees, 300);
  assert.equal(payloadZero.startDate, new Date('2026-12-10T09:00').toISOString());
  assert.equal(payloadZero.endDate, new Date('2026-12-10T17:00').toISOString());

  const payloadFive = buildUpdatePayload(form, 5);
  assert.equal(payloadFive.expectedVersion, 5);
});

test('buildUpdatePayload omits empty optional fields and only sends changed fields when baseline is given', () => {
  const baseline = {
    title: 'Workshop A',
    description: 'Mô tả cũ',
    category: 'TECH',
    venue: 'Hội trường A',
    address: '',
    city: 'Hà Nội',
    startDate: '2026-12-10T09:00',
    endDate: '2026-12-10T12:00',
    bannerUrl: '',
    maxAttendees: '100',
  };

  const edited = {
    ...baseline,
    title: 'Workshop A (Cập nhật)',
    maxAttendees: '150',
  };

  const payload = buildUpdatePayload(edited, 3, { baseline });
  assert.deepEqual(payload, {
    title: 'Workshop A (Cập nhật)',
    maxAttendees: 150,
    expectedVersion: 3,
  });
});

test('buildUpdatePayload preserves explicit clearing of description when clearableFields is set', () => {
  const withoutBaseline = buildUpdatePayload(
    {
      title: 'Workshop A',
      venue: 'Hội trường A',
      description: '',
      maxAttendees: 100,
    },
    4,
    { clearableFields: ['description'] }
  );
  assert.deepEqual(withoutBaseline, {
    title: 'Workshop A',
    venue: 'Hội trường A',
    description: '',
    maxAttendees: 100,
    expectedVersion: 4,
  });

  const withBaselineCleared = buildUpdatePayload(
    {
      title: 'Workshop A',
      description: '   ',
    },
    4,
    {
      baseline: { title: 'Workshop A', description: 'Mô tả cũ' },
      clearableFields: ['description'],
    }
  );
  assert.deepEqual(withBaselineCleared, {
    description: '',
    expectedVersion: 4,
  });

  const withBaselineUnchangedEmpty = buildUpdatePayload(
    {
      title: 'Workshop A',
      description: '',
    },
    4,
    {
      baseline: { title: 'Workshop A', description: '' },
      clearableFields: ['description'],
    }
  );
  assert.deepEqual(withBaselineUnchangedEmpty, {
    expectedVersion: 4,
  });
});

test('isVersionConflict detects 409 VERSION_CONFLICT and rejects other errors', () => {
  assert.equal(
    isVersionConflict({
      response: { status: 409, data: { code: 'VERSION_CONFLICT', message: 'stale' } },
    }),
    true
  );
  assert.equal(isVersionConflict({ response: { status: 409 } }), true);
  assert.equal(isVersionConflict({ status: 409, code: 'VERSION_CONFLICT' }), true);

  assert.equal(
    isVersionConflict({
      response: { status: 409, data: { code: 'IDEMPOTENCY_CONFLICT' } },
    }),
    false
  );
  assert.equal(
    isVersionConflict({
      response: { status: 400, data: { code: 'VALIDATION_ERROR' } },
    }),
    false
  );
  assert.equal(isVersionConflict(null), false);
  assert.equal(VERSION_CONFLICT_MESSAGE, 'Sự kiện đã được sửa ở nơi khác, tải lại');
});
