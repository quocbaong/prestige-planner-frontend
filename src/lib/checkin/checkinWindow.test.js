import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  windowFor,
  label,
  filterEligibleEvents,
  isCheckinOpen,
  formatTimeHHmm,
} from './checkinWindow.js';

describe('checkinWindow', () => {
  const policy = { opensBeforeMinutes: 180, closesAfterStartMinutes: 30 };

  it('computes opensAt and closesAt from event startDate and policy', () => {
    const start = new Date(2026, 10, 24, 19, 0, 0);
    const event = { id: 'e1', startDate: start.toISOString(), isOnline: false, status: 'PUBLISHED' };
    const win = windowFor(event, policy);

    assert.ok(win);
    assert.equal(win.opensAt.getTime(), new Date(2026, 10, 24, 16, 0, 0).getTime());
    assert.equal(win.closesAt.getTime(), new Date(2026, 10, 24, 19, 30, 0).getTime());
  });

  it('returns null when startDate or policy is missing', () => {
    assert.equal(windowFor({}, policy), null);
    assert.equal(windowFor({ startDate: '2026-11-24T12:00:00Z' }, null), null);
  });

  it('labels before, inside, and after the check-in window', () => {
    const start = new Date(2026, 10, 24, 19, 0, 0);
    const event = { id: 'e1', startDate: start.toISOString(), isOnline: false, status: 'PUBLISHED' };

    const before = new Date(2026, 10, 24, 15, 59, 0);
    const atOpen = new Date(2026, 10, 24, 16, 0, 0);
    const inside = new Date(2026, 10, 24, 18, 30, 0);
    const atClose = new Date(2026, 10, 24, 19, 30, 0);
    const after = new Date(2026, 10, 24, 19, 31, 0);

    assert.equal(label(event, policy, before), `Mở lúc ${formatTimeHHmm(new Date(2026, 10, 24, 16, 0, 0))}`);
    assert.equal(label(event, policy, atOpen), 'Đang mở check-in');
    assert.equal(label(event, policy, inside), 'Đang mở check-in');
    assert.equal(label(event, policy, atClose), 'Đang mở check-in');
    assert.equal(label(event, policy, after), 'Đã đóng');
  });

  it('filters out online and cancelled events', () => {
    const events = [
      { id: '1', isOnline: false, status: 'PUBLISHED' },
      { id: '2', isOnline: true, status: 'PUBLISHED' },
      { id: '3', isOnline: false, status: 'CANCELLED' },
      { id: '4', status: 'PUBLISHED' },
    ];
    const filtered = filterEligibleEvents(events);
    assert.deepEqual(filtered.map((e) => e.id), ['1', '4']);
  });

  it('isCheckinOpen requires eligible offline event within open window', () => {
    const start = new Date(2026, 10, 24, 19, 0, 0).toISOString();
    const openNow = new Date(2026, 10, 24, 17, 0, 0);

    assert.equal(isCheckinOpen({ id: '1', startDate: start, isOnline: false, status: 'PUBLISHED' }, policy, openNow), true);
    assert.equal(isCheckinOpen({ id: '2', startDate: start, isOnline: true, status: 'PUBLISHED' }, policy, openNow), false);
    assert.equal(isCheckinOpen({ id: '3', startDate: start, isOnline: false, status: 'CANCELLED' }, policy, openNow), false);
  });
});
