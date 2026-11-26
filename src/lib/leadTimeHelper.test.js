import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLeadTimeHours,
  calculateSetupDateTime,
  formatSetupTimeDisplay,
  validateSetupTimeSufficiency
} from './leadTimeHelper.js';

test('parseLeadTimeHours: extracts correct numeric hours from diverse strings', () => {
  assert.equal(parseLeadTimeHours('2 giờ trước sự kiện'), 2);
  assert.equal(parseLeadTimeHours('3 giờ'), 3);
  assert.equal(parseLeadTimeHours('30 phút trước sự kiện'), 0.5);
  assert.equal(parseLeadTimeHours('1 ngày trước'), 24);
  assert.equal(parseLeadTimeHours('2 ngày trước sự kiện'), 48);
  assert.equal(parseLeadTimeHours('4'), 4);
  assert.equal(parseLeadTimeHours(''), 2); // default
  assert.equal(parseLeadTimeHours(null), 2); // default
});

test('calculateSetupDateTime: correctly subtracts lead time from event start time', () => {
  // Sự kiện lúc 08:00 ngày 2026-11-26, lead time 2 giờ -> Setup lúc 06:00 cùng ngày
  const setupDate = calculateSetupDateTime('2026-11-26', '08:00', '2 giờ trước sự kiện');
  assert.ok(setupDate instanceof Date);
  assert.equal(setupDate.getFullYear(), 2026);
  assert.equal(setupDate.getMonth(), 10); // 0-based: 10 is November
  assert.equal(setupDate.getDate(), 26);
  assert.equal(setupDate.getHours(), 6);
  assert.equal(setupDate.getMinutes(), 0);

  // Sự kiện lúc 01:00 sáng ngày 2026-11-26, lead time 3 giờ -> Setup lúc 22:00 ngày 2026-11-25
  const nightSetup = calculateSetupDateTime('2026-11-26', '01:00', '3 giờ trước sự kiện');
  assert.equal(nightSetup.getDate(), 25);
  assert.equal(nightSetup.getHours(), 22);
});

test('formatSetupTimeDisplay: formats date time as HH:mm, ngày DD/MM/YYYY', () => {
  const d = new Date(2026, 10, 26, 6, 30);
  assert.equal(formatSetupTimeDisplay(d), '06:30, ngày 26/11/2026');
});

test('validateSetupTimeSufficiency: detects insufficient setup time', () => {
  const mockNow = new Date('2026-11-25T14:00:00Z');

  // Sự kiện diễn ra lúc 15:00 ngày 2026-11-25 (chỉ còn 1 tiếng), mà lead time cần 2 tiếng -> setup lúc 13:00 (đã qua) -> KHÔNG HỢP LỆ
  const invalidResult = validateSetupTimeSufficiency('2026-11-25', '15:00', '2 giờ trước sự kiện', new Date('2026-11-25T14:00:00'));
  assert.equal(invalidResult.isValid, false);
  assert.ok(invalidResult.message.includes('Không đủ thời gian chuẩn bị'));

  // Sự kiện diễn ra ngày mai 2026-11-26 lúc 08:00, lead time 2 tiếng -> setup lúc 06:00 ngày mai -> HỢP LỆ
  const validResult = validateSetupTimeSufficiency('2026-11-26', '08:00', '2 giờ trước sự kiện', new Date('2026-11-25T14:00:00'));
  assert.equal(validResult.isValid, true);
  assert.equal(validResult.setupTimeDisplay, '06:00, ngày 26/11/2026');
});
