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

test('event facts from the saved event reach constraints.existingContent (live test 2026-11-30)', async () => {
  const { buildEventFacts, buildMarketingGenerationInput: build } = await import('./marketingDraft.js');
  const facts = buildEventFacts(
    {
      title: 'Workshop AI',
      startDate: '2026-12-12T08:00',
      endDate: '2026-12-12T12:00',
      isOnline: false,
      venue: 'Hội trường A',
      address: '268 Lý Thường Kiệt',
      city: 'TP.HCM',
      maxAttendees: 200,
      description: 'Thực hành nhóm.',
    },
    [{ title: 'Khai mạc', startTime: '2026-12-12T08:30', endTime: '2026-12-12T09:00' }]
  );
  assert.match(facts, /Tên sự kiện: Workshop AI/);
  assert.match(facts, /Thời gian: từ 08:00 ngày 12\/12\/2026 đến 12:00 ngày 12\/12\/2026/);
  assert.match(facts, /Địa điểm: Hội trường A, 268 Lý Thường Kiệt, TP.HCM/);
  assert.match(facts, /Số chỗ: tối đa 200 người/);
  assert.match(facts, /- 08:30–09:00 Khai mạc/);
  const input = build({ channel: 'EMAIL', brief: 'Mời đăng ký', tone: 'Chuyên nghiệp', eventId: 'e1', eventFacts: facts });
  assert.equal(input.constraints.existingContent, facts);
  assert.equal(build({ channel: 'EMAIL', brief: 'x' }).constraints.existingContent, undefined);
  assert.equal(buildEventFacts(null), '');
});

test('contact data stays out of the model input and is appended to the draft instead', async () => {
  const m = await import('./marketingDraft.js');
  const stripped = m.stripContactData('Hotline 0912 345 678 hoặc +84 912.345.678, email bt@example.vn. Ngày 12/12/2026, vé 150.000đ.');
  assert.doesNotMatch(stripped, /0912|912\.345|@/);
  assert.match(stripped, /12\/12\/2026/);
  assert.match(stripped, /150\.000đ/);
  assert.equal(m.eventRegistrationUrl({ id: 'e1', status: 'DRAFT' }, 'https://x.vn'), '');
  assert.equal(m.eventRegistrationUrl({ id: 'e1', slug: 'ws', status: 'PUBLISHED' }, 'https://x.vn'), 'https://x.vn/events/e1/ws');
  const facts = m.buildEventFacts(
    { title: 'W', description: 'Gọi 0912345678.', status: 'PUBLISHED' },
    [],
    { registrationUrl: 'https://x.vn/events/e1', organizerName: 'Công ty K1' }
  );
  assert.match(facts, /Ban tổ chức: Công ty K1/);
  assert.match(facts, /Trang đăng ký: https:\/\/x\.vn\/events\/e1/);
  assert.doesNotMatch(facts, /0912345678/);
  const block = m.buildContactBlock({ name: 'Công ty K1', email: 'bt@example.vn', phone: '0912345678', website: '' });
  assert.equal(block, 'Thông tin liên hệ\nBan tổ chức: Công ty K1\nEmail: bt@example.vn\nĐiện thoại: 0912345678');
  const draft = m.appendContactBlock({ subject: 's', bodyText: 'Nội dung' }, block);
  assert.equal(draft.bodyText, `Nội dung\n\n${block}`);
  assert.equal(m.appendContactBlock(draft, block).bodyText, draft.bodyText);
  assert.equal(m.buildContactBlock({}), '');
});

test('invented links are dropped and only the real registration page survives', async () => {
  const { dropUnknownLinks } = await import('./marketingDraft.js');
  const body = 'Đăng ký ngay.\nhttps://example.com/register\n\nXem tại https://x.vn/events/e1.\nTrân trọng';
  assert.equal(dropUnknownLinks({ bodyText: body }, '').bodyText, 'Đăng ký ngay.\n\nXem tại .\nTrân trọng');
  assert.equal(
    dropUnknownLinks({ bodyText: body }, 'https://x.vn/events/e1').bodyText,
    'Đăng ký ngay.\n\nXem tại https://x.vn/events/e1.\nTrân trọng'
  );
});

test('event times are Vietnam wall-clock times whatever the browser timezone', async () => {
  const t = await import('../../../../lib/vnTime.js');
  assert.equal(t.vnWallTimeToIso('2026-12-12T08:00'), '2026-12-12T01:00:00.000Z');
  assert.equal(t.toVnWallTime('2026-12-12T01:00:00Z'), '2026-12-12T08:00');
  assert.equal(t.vnToday(Date.parse('2026-11-30T17:30:00Z')), '2026-12-01');
  const { buildEventFacts } = await import('./marketingDraft.js');
  assert.match(buildEventFacts({ title: 'W', startDate: '2026-12-12T01:00:00Z' }), /08:00 ngày 12\/12\/2026/);
});

test('Decision 35d-7: resolveOrganizerName follows priority order and treats AuthContext placeholder names as empty', async () => {
  const { resolveOrganizerName } = await import('./marketingDraft.js');

  assert.equal(
    resolveOrganizerName(
      { companyName: 'Công ty A', businessName: 'Hộ KD B', fullName: 'Nguyễn Văn C' },
      { organizerName: 'BTC Sự kiện' }
    ),
    'Công ty A'
  );
  assert.equal(
    resolveOrganizerName(
      { companyName: '   ', businessName: 'Hộ KD B', fullName: 'Nguyễn Văn C' },
      { organizerName: 'BTC Sự kiện' }
    ),
    'Hộ KD B'
  );
  assert.equal(
    resolveOrganizerName(
      { fullName: 'Nguyễn Văn C' },
      { organizerName: 'BTC Sự kiện' }
    ),
    'BTC Sự kiện'
  );
  assert.equal(
    resolveOrganizerName(
      { fullName: 'Nguyễn Văn C' },
      {}
    ),
    'Nguyễn Văn C'
  );

  for (const fakeName of [
    'Prestige Events JSC',
    'Đối Tác Cung Cấp Vendor',
    'Quản Trị Viên Hệ Thống',
    'Khách Hàng Tham Gia',
  ]) {
    assert.equal(resolveOrganizerName({ fullName: fakeName }, {}), '');
    assert.equal(
      resolveOrganizerName({ companyName: fakeName, fullName: 'Tên thật' }, {}),
      'Tên thật'
    );
    assert.equal(
      resolveOrganizerName({ fullName: fakeName }, { organizerName: fakeName }),
      ''
    );
  }
});
