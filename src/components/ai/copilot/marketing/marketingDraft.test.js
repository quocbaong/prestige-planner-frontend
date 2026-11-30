import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MARKETING_SEND_DISABLED_TOOLTIP,
  getGenerationTypeForChannel,
  buildMarketingGenerationInput,
  createEditableDraftFromArtifact,
  formatMarketingCopyText,
  formatMarketingWarning,
} from './marketingDraft.js';
import { buildCreateGenerationBody } from '../../../../services/ai/aiCopilotApi.js';

test('getGenerationTypeForChannel maps EMAIL, SOCIAL, and ANNOUNCEMENT to Contract §6 types', () => {
  assert.equal(getGenerationTypeForChannel('EMAIL'), 'MARKETING_EMAIL');
  assert.equal(getGenerationTypeForChannel('SOCIAL'), 'MARKETING_SOCIAL');
  assert.equal(getGenerationTypeForChannel('ANNOUNCEMENT'), 'ANNOUNCEMENT');
  assert.equal(getGenerationTypeForChannel('MARKETING_EMAIL'), 'MARKETING_EMAIL');
  assert.equal(getGenerationTypeForChannel('UNKNOWN'), null);
});

test('buildMarketingGenerationInput builds valid Contract §6 payload with eventId and allowlisted constraints only', () => {
  const input = buildMarketingGenerationInput({
    channel: 'EMAIL',
    brief: '  Mời khách đăng ký sớm workshop in thủ công.  ',
    tone: 'Thân thiện, gần gũi',
    audience: 'Sinh viên thiết kế',
    eventId: 'evt-100',
    timezone: 'Asia/Ho_Chi_Minh',
  });

  assert.deepEqual(input, {
    type: 'MARKETING_EMAIL',
    brief: 'Mời khách đăng ký sớm workshop in thủ công.',
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
    eventId: 'evt-100',
    constraints: {
      tone: 'Thân thiện, gần gũi',
      audience: 'Sinh viên thiết kế',
    },
  });

  // Must pass Contract §6 body validation without throwing
  const wireBody = buildCreateGenerationBody(input);
  assert.deepEqual(wireBody, input);
});

test('buildMarketingGenerationInput omits blank tone/audience and never attaches attendee lists', () => {
  const input = buildMarketingGenerationInput({
    channel: 'SOCIAL',
    brief: 'Thông báo mở bán vé',
    tone: '   ',
    audience: '',
    eventId: 'evt-200',
    attendees: ['a@example.com', 'b@example.com'],
    emails: ['a@example.com'],
  });

  assert.deepEqual(input.constraints, {});
  assert.equal('attendees' in input, false);
  assert.equal('emails' in input, false);
  assert.equal('attendees' in input.constraints, false);
  assert.equal('emails' in input.constraints, false);

  const wireBody = buildCreateGenerationBody(input);
  assert.equal(wireBody.type, 'MARKETING_SOCIAL');
  assert.equal(wireBody.eventId, 'evt-200');
});

test('createEditableDraftFromArtifact extracts plain-text fields per channel', () => {
  const emailDraft = createEditableDraftFromArtifact('EMAIL', {
    subject: 'Xưởng in thủ công',
    preheader: 'Buổi thực hành in thủ công.',
    bodyText: 'Khám phá kỹ thuật in thủ công qua phần thực hành cùng nhóm.',
  });
  assert.deepEqual(emailDraft, {
    subject: 'Xưởng in thủ công',
    preheader: 'Buổi thực hành in thủ công.',
    bodyText: 'Khám phá kỹ thuật in thủ công qua phần thực hành cùng nhóm.',
  });

  const socialDraft = createEditableDraftFromArtifact('MARKETING_SOCIAL', {
    headline: 'Cùng thử in thủ công',
    bodyText: 'Khám phá kỹ thuật in thủ công.',
  });
  assert.deepEqual(socialDraft, {
    headline: 'Cùng thử in thủ công',
    bodyText: 'Khám phá kỹ thuật in thủ công.',
  });

  const announcementDraft = createEditableDraftFromArtifact('ANNOUNCEMENT', {
    bodyText: 'Xưởng in thủ công sẽ có phần thực hành theo nhóm.',
  });
  assert.deepEqual(announcementDraft, {
    headline: '',
    bodyText: 'Xưởng in thủ công sẽ có phần thực hành theo nhóm.',
  });
});

test('formatMarketingCopyText outputs edited EMAIL fields as plain text', () => {
  const text = formatMarketingCopyText('EMAIL', {
    subject: 'Tiêu đề đã sửa',
    preheader: 'Mô tả ngắn đã sửa',
    bodyText: 'Nội dung email đã chỉnh sửa.\nDòng thứ hai.',
  });

  assert.equal(
    text,
    'Tiêu đề: Tiêu đề đã sửa\nMô tả ngắn: Mô tả ngắn đã sửa\n\nNội dung email đã chỉnh sửa.\nDòng thứ hai.'
  );
  assert.equal(text.toLowerCase().includes('đã gửi'), false);
});

test('formatMarketingCopyText omits empty preheader or headline and handles empty fields', () => {
  const emailNoPreheader = formatMarketingCopyText('MARKETING_EMAIL', {
    subject: 'Chỉ có tiêu đề',
    preheader: '   ',
    bodyText: 'Nội dung chính',
  });
  assert.equal(emailNoPreheader, 'Tiêu đề: Chỉ có tiêu đề\n\nNội dung chính');

  const socialWithHeadline = formatMarketingCopyText('SOCIAL', {
    headline: 'Tiêu đề bài đăng',
    bodyText: 'Nội dung bài đăng đã sửa',
  });
  assert.equal(socialWithHeadline, 'Tiêu đề bài đăng\n\nNội dung bài đăng đã sửa');

  const announcementNoHeadline = formatMarketingCopyText('ANNOUNCEMENT', {
    headline: '',
    bodyText: 'Thông báo quan trọng cho khách tham dự.',
  });
  assert.equal(announcementNoHeadline, 'Thông báo quan trọng cho khách tham dự.');

  assert.equal(formatMarketingCopyText('EMAIL', { subject: '', preheader: '', bodyText: '' }), '');
  assert.equal(formatMarketingCopyText('UNKNOWN', { bodyText: 'abc' }), '');
});

test('send disabled tooltip matches decision 21c', () => {
  assert.equal(
    MARKETING_SEND_DISABLED_TOOLTIP,
    'Chưa hỗ trợ gửi trực tiếp — hãy sao chép nội dung'
  );
});

test('formatMarketingWarning formats GenerationWarning objects and strings as plain text', () => {
  assert.equal(
    formatMarketingWarning({ code: 'SAFETY_FILTERED' }),
    'Một phần nội dung đã được bộ lọc an toàn điều chỉnh hoặc lược bỏ.'
  );
  assert.equal(
    formatMarketingWarning({ code: 'SCHEDULE_OVERLAP', clientItemIds: ['s1', 's2'] }),
    'Có các mục lịch trình trùng khung giờ. (s1, s2)'
  );
  assert.equal(
    formatMarketingWarning({ code: 'CUSTOM_CODE', message: 'Nội dung cần kiểm chứng' }),
    'Nội dung cần kiểm chứng'
  );
  assert.equal(formatMarketingWarning({ code: 'ONLY_CODE' }), 'ONLY_CODE');
  assert.equal(formatMarketingWarning('  Cảnh báo dạng chuỗi  '), 'Cảnh báo dạng chuỗi');
  assert.equal(formatMarketingWarning(null), '');
});
