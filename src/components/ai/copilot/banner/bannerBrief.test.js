import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BANNER_BRIEF_MAX_CHARS,
  BANNER_IMAGE_PROMPT_MAX_CHARS,
  BANNER_MISSING_TITLE_HINT,
  bannerFormFromBrief,
  buildBannerBrief,
  buildBannerConstraints,
  canGenerateBanner,
} from './bannerBrief.js';
import { COPILOT_CONSTRAINT_ALLOWLIST } from '../../../../services/ai/aiCopilotApi.js';

test('banner keeps university name and prints the city only once across an overnight event', () => {
  const brief = buildBannerBrief({ title: 'AI', venue: 'Hội trường E4, Trường Đại học Công nghiệp TP.HCM',
    eventFormat: 'OFFLINE', city: 'TP. Hồ Chí Minh', startDate: '2027-01-16T22:00', endDate: '2027-01-17T01:00' });
  assert.match(brief, /Công nghiệp TP\.HCM\n/);
  assert.match(brief, /22:00 16\/01\/2027 - 01:00 17\/01\/2027/);
});

test('Decision 30a: canGenerateBanner is false when title is empty and hint constant matches', () => {
  assert.equal(canGenerateBanner({}), false);
  assert.equal(canGenerateBanner({ title: '   ' }), false);
  assert.equal(canGenerateBanner({ title: 'Hội nghị AI' }), true);
  assert.equal(BANNER_MISSING_TITLE_HINT, 'Nhập tên sự kiện trước');
});

test('Decision 30a: buildBannerBrief builds brief from title, description, format, city, dates, attendees and trims to 8000 chars', () => {
  const brief = buildBannerBrief({
    title: 'Đêm nhạc Mùa Thu 2026',
    description: 'Chương trình hòa nhạc acoustic ngoài trời với nhiều nghệ sĩ trẻ.',
    category: 'MUSIC',
    eventFormat: 'OFFLINE',
    venue: 'Nhà hát Hòa Bình',
    city: 'TP.HCM',
    startDate: '2026-12-10T12:00:00.000Z',
    endDate: '2026-12-10T15:00:00.000Z',
    maxAttendees: '500',
  });

  assert.match(brief, /Tên sự kiện: Đêm nhạc Mùa Thu 2026/);
  assert.match(brief, /Hạng mục: Âm nhạc/);
  assert.match(brief, /Hình thức: Trực tiếp \(Offline\)/);
  assert.match(brief, /Địa điểm: Nhà hát Hòa Bình, TP\.HCM/);
  assert.match(brief, /Thời gian: 10\/12\/2026 · 19:00–22:00/);
  assert.match(brief, /Quy mô dự kiến: 500 người tham dự/);
  assert.match(brief, /Mô tả: Chương trình hòa nhạc acoustic/);

  const longBrief = buildBannerBrief({
    title: 'Sự kiện rất dài',
    description: 'A'.repeat(9000),
  });
  assert.equal(longBrief.length <= BANNER_BRIEF_MAX_CHARS, true);
  assert.equal(longBrief.length, BANNER_BRIEF_MAX_CHARS);
});

test('Decision 30a: buildBannerConstraints only includes BANNER allowlist fields and existingContent is a string', () => {
  const constraints = buildBannerConstraints({
    title: 'Tech Summit',
    description: 'Hội thảo công nghệ',
    eventFormat: 'OFFLINE',
    city: 'Hà Nội',
    venue: 'Trung tâm Hội nghị',
    maxAttendees: 300,
    startDate: '2026-12-10T02:00:00.000Z',
  });

  const allowed = new Set(COPILOT_CONSTRAINT_ALLOWLIST.BANNER);
  for (const key of Object.keys(constraints)) {
    assert.equal(allowed.has(key), true, `Unexpected constraint key: ${key}`);
  }
  assert.equal(typeof constraints.existingContent, 'string');
  assert.equal(constraints.eventFormat, 'OFFLINE');
  assert.equal(constraints.city, 'Hà Nội');
  assert.equal('venue' in constraints, false);
  assert.equal('maxAttendees' in constraints, false);
  assert.equal('startDate' in constraints, false);
});

test('buildBannerBrief appends optional image prompt as exact last line and caps at 500 chars / 8000 total', () => {
  const brief = buildBannerBrief(
    { title: 'Hội nghị AI 2026', description: 'Sự kiện công nghệ.' },
    '  Tông xanh đậm, phong cách tối giản  '
  );
  const lines = brief.split('\n');
  assert.equal(lines[lines.length - 1], 'Yêu cầu hình ảnh: Tông xanh đậm, phong cách tối giản');

  const longPrompt = 'P'.repeat(600);
  const capped = buildBannerBrief(
    { title: 'Sự kiện dài', description: 'D'.repeat(9000) },
    longPrompt
  );
  assert.equal(capped.length <= BANNER_BRIEF_MAX_CHARS, true);
  const cappedLines = capped.split('\n');
  assert.equal(
    cappedLines[cappedLines.length - 1],
    `Yêu cầu hình ảnh: ${'P'.repeat(BANNER_IMAGE_PROMPT_MAX_CHARS)}`
  );
});

test('bannerFormFromBrief keeps the whole brief as description when there is no AI draft', () => {
  const brief = 'Hội thảo Công nghệ Giáo dục kéo dài 2 ngày tại GEM Center, Quận 1, TP.HCM, từ 08:00 thứ Sáu 22/01/2027 đến 17:00 thứ Bảy 23/01/2027, dành cho khoảng 300 giáo viên.';
  const form = bannerFormFromBrief({}, brief);
  assert.equal(form.title, 'Hội thảo Công nghệ Giáo dục');
  assert.equal(form.description, brief);
  assert.match(buildBannerBrief(form), /Mô tả: .*22\/01\/2027.*23\/01\/2027/);
});

test('banner-only uses the workshop name, time and complete venue on separate lines', () => {
  const text = 'Workshop “AI thực chiến cho sinh viên” diễn ra từ 08:00 đến 11:30 ngày 16/01/2027 tại Hội trường E4, Trường Đại học Công nghiệp TP.HCM.';
  const facts = {
    eventFormat: 'OFFLINE', venue: 'Hội trường E4, Trường Đại học Công nghiệp TP.HCM',
    city: 'TP.HCM', startDate: '2027-01-16T01:00:00+00:00', endDate: '2027-01-16T04:30:00+00:00',
  };
  const lines = buildBannerBrief(bannerFormFromBrief({}, text, facts)).split('\n');
  assert.equal(lines[0], 'Tên sự kiện: AI thực chiến cho sinh viên');
  assert.ok(lines.includes('Địa điểm: ' + facts.venue));
  assert.ok(lines.includes('Thời gian: 16/01/2027 · 08:00–11:30'));
  assert.equal(bannerFormFromBrief({}, 'Workshop AI từ 08:00 đến 11:30').title, 'Workshop AI');
  assert.equal(bannerFormFromBrief({ venue: 'Phòng A' }, text, facts).venue, 'Phòng A');
});

test('bannerFormFromBrief never overwrites a drafted title or description', () => {
  const drafted = { title: 'Hội thảo EdTech', description: 'Mô tả đã soạn' };
  assert.deepEqual(bannerFormFromBrief(drafted, 'đoạn khác'), drafted);
  assert.equal(bannerFormFromBrief({}, '   ').title, 'Sự kiện');
});
