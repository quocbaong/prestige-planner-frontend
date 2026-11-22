import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractConflictBlockers, getApiErrorMessage } from './kycUtils.js';

describe('extractConflictBlockers', () => {
  it('returns blockers from normalized axios apiError on 409', () => {
    const blockers = [
      { source: 'event-service', code: 'ACTIVE_EVENT', message: 'Còn sự kiện đang hoạt động' },
      { source: 'payment-service', code: 'UNREACHABLE', message: 'Không kiểm tra được payment-service' },
    ];
    const err = {
      apiError: {
        status: 409,
        details: { clear: false, blockers },
      },
    };
    assert.deepEqual(extractConflictBlockers(err), blockers);
  });

  it('returns blockers from raw response.data on 409', () => {
    const blockers = [{ source: 'marketplace-service', code: 'ACTIVE_BOOKING', message: 'Còn đơn đặt dịch vụ' }];
    const err = {
      response: {
        status: 409,
        data: { clear: false, blockers },
      },
    };
    assert.deepEqual(extractConflictBlockers(err), blockers);
  });

  it('returns null for non-409 or empty blockers', () => {
    assert.equal(extractConflictBlockers({ apiError: { status: 400, details: { blockers: [{}] } } }), null);
    assert.equal(extractConflictBlockers({ apiError: { status: 409, details: { blockers: [] } } }), null);
    assert.equal(extractConflictBlockers(null), null);
  });
});

describe('getApiErrorMessage', () => {
  it('prefers apiError.message over fallback', () => {
    assert.equal(
      getApiErrorMessage({ apiError: { message: 'Lỗi từ server' } }, 'Mặc định'),
      'Lỗi từ server'
    );
    assert.equal(getApiErrorMessage({}, 'Mặc định'), 'Mặc định');
  });
});
