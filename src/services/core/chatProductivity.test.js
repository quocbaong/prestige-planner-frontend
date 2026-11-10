import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeQuickRepliesPayload,
  normalizeSeededQuickReplies,
  normalizeSingleQuickReply,
  normalizeAutoAwaySettings,
  autoAwaySettingsToForm,
  isWithinScheduleWindow,
  isAutoAwayCurrentlyActive,
} from './chatProductivity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('normalizeQuickRepliesPayload reads { quickReplies, suggestedDefaults } returned by chatService.getQuickReplies()', () => {
  const serviceResponse = {
    quickReplies: [
      { id: 'qr-1', shortcut: 'baogia', title: 'Báo giá', body: 'Nội dung báo giá', sort_order: 0 },
    ],
    suggestedDefaults: [
      { shortcut: 'baogia', title: 'Báo giá', body: 'Nội dung báo giá', sortOrder: 0 },
    ],
  };

  const normalized = normalizeQuickRepliesPayload(serviceResponse);
  assert.equal(normalized.quickReplies.length, 1);
  assert.equal(normalized.quickReplies[0].id, 'qr-1');
  assert.equal(normalized.suggestedDefaults.length, 1);
});

test('normalizeSeededQuickReplies reads direct array returned by chatService.seedDefaultQuickReplies()', () => {
  const serviceArray = [
    { id: 'qr-1', shortcut: 'baogia', title: 'Báo giá', body: 'Nội dung 1' },
    { id: 'qr-2', shortcut: 'lichhen', title: 'Lịch hẹn', body: 'Nội dung 2' },
  ];

  const list = normalizeSeededQuickReplies(serviceArray);
  assert.equal(list.length, 2);
  assert.equal(list[1].shortcut, 'lichhen');
});

test('normalizeSingleQuickReply reads direct record object returned by createQuickReply and updateQuickReply', () => {
  const createdRecord = {
    id: 'qr-99',
    shortcut: 'hopdong',
    title: 'Hợp đồng',
    body: 'Quy trình đặt cọc trên sàn',
    sort_order: 2,
  };

  const item = normalizeSingleQuickReply(createdRecord);
  assert.deepEqual(item, createdRecord);
});

test('normalizeAutoAwaySettings and autoAwaySettingsToForm read direct settings object returned by getAutoAwaySettings and updateAutoAwaySettings', () => {
  const serviceSettings = {
    user_id: 'vendor-1',
    role: 'VENDOR',
    enabled: true,
    schedule_enabled: true,
    start_time: '21:30',
    end_time: '07:00',
    timezone: 'Asia/Ho_Chi_Minh',
    message_body: 'Hiện đội ngũ đang thi công sự kiện, chúng tôi sẽ phản hồi sớm.',
    isCurrentlyActive: true,
  };

  const settings = normalizeAutoAwaySettings(serviceSettings);
  assert.deepEqual(settings, serviceSettings);

  const form = autoAwaySettingsToForm(settings);
  assert.deepEqual(form, {
    enabled: true,
    scheduleEnabled: true,
    startTime: '21:30',
    endTime: '07:00',
    timezone: 'Asia/Ho_Chi_Minh',
    messageBody: 'Hiện đội ngũ đang thi công sự kiện, chúng tôi sẽ phản hồi sớm.',
  });
});

test('ChatPage.jsx does not use mismatched qrRes.items, res.items, res.item, awayRes.settings, or res.settings', () => {
  const chatPagePath = path.resolve(__dirname, '../../pages/shared/ChatPage.jsx');
  const source = fs.readFileSync(chatPagePath, 'utf8');

  assert.equal(source.includes('qrRes?.items'), false);
  assert.equal(source.includes('res?.items'), false);
  assert.equal(source.includes('res?.item'), false);
  assert.equal(source.includes('awayRes?.settings'), false);
  assert.equal(source.includes('res?.settings'), false);
  assert.equal(source.includes('autoAwaySettings?.isCurrentlyActive'), false);
  assert.equal(source.includes('isAutoAwayActiveNow'), true);
});

test('isAutoAwayCurrentlyActive evaluates manual toggle, disabled schedule, overnight [start, end), same-day [start, end), and timezones with numeric nowTick', () => {
  const baseOvernight = {
    enabled: false,
    schedule_enabled: true,
    start_time: '22:00',
    end_time: '07:30',
    timezone: 'Asia/Ho_Chi_Minh',
  };

  // Overnight window [22:00, 07:30) in Asia/Ho_Chi_Minh (UTC+7), passing numeric timestamp (nowTick)
  assert.equal(
    isAutoAwayCurrentlyActive(baseOvernight, Date.parse('2026-11-10T21:59:59+07:00')),
    false
  );
  assert.equal(
    isAutoAwayCurrentlyActive(baseOvernight, Date.parse('2026-11-10T22:00:00+07:00')),
    true
  );
  assert.equal(
    isAutoAwayCurrentlyActive(baseOvernight, Date.parse('2026-11-11T02:15:00+07:00')),
    true
  );
  assert.equal(
    isAutoAwayCurrentlyActive(baseOvernight, Date.parse('2026-11-11T07:29:59+07:00')),
    true
  );
  assert.equal(
    isAutoAwayCurrentlyActive(baseOvernight, Date.parse('2026-11-11T07:30:00+07:00')),
    false
  );

  // Manual toggle enabled === true overrides schedule outside window or schedule_enabled === false
  assert.equal(
    isAutoAwayCurrentlyActive(
      { ...baseOvernight, enabled: true, schedule_enabled: false },
      Date.parse('2026-11-10T14:00:00+07:00')
    ),
    true
  );

  // Both manual and schedule disabled -> false even inside [22:00, 07:30)
  assert.equal(
    isAutoAwayCurrentlyActive(
      { ...baseOvernight, enabled: false, schedule_enabled: false },
      Date.parse('2026-11-10T23:00:00+07:00')
    ),
    false
  );

  // Same-day schedule [12:00, 13:30) in Asia/Ho_Chi_Minh
  const sameDay = {
    enabled: false,
    schedule_enabled: true,
    start_time: '12:00',
    end_time: '13:30',
    timezone: 'Asia/Ho_Chi_Minh',
  };
  assert.equal(
    isAutoAwayCurrentlyActive(sameDay, Date.parse('2026-11-10T11:59:00+07:00')),
    false
  );
  assert.equal(
    isAutoAwayCurrentlyActive(sameDay, Date.parse('2026-11-10T12:00:00+07:00')),
    true
  );
  assert.equal(
    isAutoAwayCurrentlyActive(sameDay, Date.parse('2026-11-10T13:29:00+07:00')),
    true
  );
  assert.equal(
    isAutoAwayCurrentlyActive(sameDay, Date.parse('2026-11-10T13:30:00+07:00')),
    false
  );

  // Different timezone: Asia/Tokyo (UTC+9) at 2026-11-10T13:00:00Z is 22:00 Tokyo (20:00 Vietnam)
  const tokyoSettings = {
    enabled: false,
    schedule_enabled: true,
    start_time: '22:00',
    end_time: '07:00',
    timezone: 'Asia/Tokyo',
  };
  const instantUtc = Date.parse('2026-11-10T13:00:00Z');
  assert.equal(isAutoAwayCurrentlyActive(tokyoSettings, instantUtc), true);
  assert.equal(
    isWithinScheduleWindow('22:00', '07:00', 'Asia/Ho_Chi_Minh', instantUtc),
    false
  );
});

