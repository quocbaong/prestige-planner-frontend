import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeFormRevision,
  buildCopilotPreview,
  detectFormDiff,
  applyCopilotPreview,
  rebaseBaselineAfterApply,
} from './copilotPreview.js';
import {
  buildMarketingGenerationInput,
  createEditableDraftFromArtifact,
  formatMarketingCopyText,
  formatMarketingWarning,
} from './marketing/marketingDraft.js';

function createSpyEventService() {
  const calls = [];
  const record = (method) => (...args) => {
    calls.push({ method, args });
    throw new Error(`eventService.${method} must never be called by Copilot or marketing helpers`);
  };

  return {
    calls,
    service: {
      publishEvent: record('publishEvent'),
      submitApproval: record('submitApproval'),
      toggleSales: record('toggleSales'),
      createEvent: record('createEvent'),
      updateEvent: record('updateEvent'),
    },
  };
}

function makeBaseState() {
  return {
    form: {
      title: 'Hội thảo Công nghệ 2026',
      description: 'Sự kiện chia sẻ kiến thức công nghệ.',
      category: 'TECH',
      eventFormat: 'OFFLINE',
      tags: ['tech'],
      venue: 'Trung tâm Hội nghị',
      address: '123 Lê Lợi',
      city: 'TP.HCM',
      startDate: '2026-12-10T09:00',
      endDate: '2026-12-10T17:00',
      registrationDeadline: '2026-12-09T23:59',
      maxAttendees: '200',
    },
    schedules: [],
    timelines: [],
    checklistItems: [],
  };
}

test('AC-22: Copilot preview, diff, apply, and rebase never call eventService write/publish methods', () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = () => {
    fetchCalled = true;
    throw new Error('fetch must never be called during Copilot preview/apply');
  };

  const spy = createSpyEventService();

  try {
    const state = makeBaseState();
    const submittedRevision = computeFormRevision(state);
    const submittedSnapshot = { ...state.form };

    // 1. EVENT_DRAFT preview -> diff -> apply -> rebase
    const draftGen = {
      id: 'gen-ac22-draft',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      formRevision: submittedRevision,
      artifact: {
        title: 'Hội thảo AI Ứng dụng',
        description: 'Khám phá ứng dụng AI thực tế cho doanh nghiệp.',
        category: 'tech',
        tags: ['ai', 'workshop'],
        venue: 'Nhà Văn hóa Thanh niên',
        startDate: '2026-12-12T02:00:00Z',
        endDate: '2026-12-12T09:00:00Z',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    };

    const draftPreview = buildCopilotPreview(draftGen, {
      form: state.form,
      eventService: spy.service,
    });
    const diff = detectFormDiff({
      currentState: state,
      submittedFormRevision: submittedRevision,
      submittedFormSnapshot: submittedSnapshot,
      selectedFieldKeys: ['title', 'description', 'category'],
      previewFields: draftPreview.fields,
    });
    assert.equal(diff.hasFormChanged, false);

    const afterDraft = applyCopilotPreview({
      preview: draftPreview,
      selectedFieldKeys: ['title', 'description', 'category'],
      currentState: state,
      eventService: spy.service,
    });
    assert.equal(afterDraft.form.title, 'Hội thảo AI Ứng dụng');
    assert.equal(afterDraft.form.category, 'TECH');

    const rebased = rebaseBaselineAfterApply({
      submittedFormSnapshot: submittedSnapshot,
      currentState: state,
      applyResult: afterDraft,
    });
    assert.equal(Number.isInteger(rebased.submittedFormRevision), true);

    // 2. DESCRIPTION preview -> apply
    const descGen = {
      id: 'gen-ac22-desc',
      type: 'DESCRIPTION',
      status: 'SUCCEEDED',
      artifact: {
        description: 'Mô tả sự kiện cập nhật từ Copilot.',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    };
    const descPreview = buildCopilotPreview(descGen, {
      form: afterDraft.form,
      eventService: spy.service,
    });
    const afterDesc = applyCopilotPreview({
      preview: descPreview,
      selectedFieldKeys: ['description'],
      currentState: { ...state, form: afterDraft.form },
    });
    assert.equal(afterDesc.form.description, 'Mô tả sự kiện cập nhật từ Copilot.');

    // 3. SCHEDULE, TIMELINE, CHECKLIST preview -> apply
    const schedulePreview = buildCopilotPreview(
      {
        id: 'gen-ac22-sch',
        type: 'SCHEDULE',
        status: 'SUCCEEDED',
        artifact: {
          items: [
            {
              clientItemId: 'sch-1',
              title: 'Đón khách',
              startTime: '2026-12-10T02:00:00Z',
              endTime: '2026-12-10T03:00:00Z',
              sortOrder: 0,
            },
          ],
        },
        missingFields: [],
        assumptions: [],
        warnings: [],
      },
      {
        eventWindow: {
          startDate: '2026-12-10T01:00:00Z',
          endDate: '2026-12-10T11:00:00Z',
        },
      }
    );
    const afterSch = applyCopilotPreview({
      preview: schedulePreview,
      currentState: { ...state, form: afterDesc.form },
    });
    assert.equal(afterSch.schedules.length, 1);

    const timelinePreview = buildCopilotPreview({
      id: 'gen-ac22-tl',
      type: 'TIMELINE',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          {
            clientItemId: 'tl-1',
            title: 'Chốt danh sách diễn giả',
            startTime: '2026-12-01T02:00:00Z',
            endTime: '2026-12-03T09:00:00Z',
          },
        ],
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    });
    const afterTl = applyCopilotPreview({
      preview: timelinePreview,
      currentState: { ...state, form: afterDesc.form, schedules: afterSch.schedules },
    });
    assert.equal(afterTl.timelines.length, 1);

    const checklistPreview = buildCopilotPreview({
      id: 'gen-ac22-chk',
      type: 'CHECKLIST',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          {
            clientItemId: 'chk-1',
            title: 'Kiểm tra âm thanh',
            dueAt: '2026-12-09T02:00:00Z',
            category: 'Kỹ thuật',
          },
        ],
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    });
    const afterChk = applyCopilotPreview({
      preview: checklistPreview,
      currentState: {
        ...state,
        form: afterDesc.form,
        schedules: afterSch.schedules,
        timelines: afterTl.timelines,
      },
    });
    assert.equal(afterChk.checklistItems.length, 1);

    assert.equal(fetchCalled, false);
    for (const method of [
      'publishEvent',
      'submitApproval',
      'toggleSales',
      'createEvent',
      'updateEvent',
    ]) {
      assert.equal(
        spy.calls.some((c) => c.method === method),
        false,
        `Expected eventService.${method} not to be called`
      );
    }
    assert.equal(spy.calls.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('AC-22: marketing preview and copy helpers never call eventService write/publish methods', () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = () => {
    fetchCalled = true;
    throw new Error('fetch must never be called during marketing preview/copy');
  };

  const spy = createSpyEventService();

  try {
    const channels = [
      {
        channel: 'EMAIL',
        artifact: {
          subject: 'Mời tham dự Hội thảo AI',
          preheader: 'Đăng ký trước ngày 09/12',
          bodyText: 'Trân trọng kính mời bạn tham dự hội thảo.',
        },
        expectedCopied:
          'Tiêu đề: Mời tham dự Hội thảo AI\nMô tả ngắn: Đăng ký trước ngày 09/12\n\nTrân trọng kính mời bạn tham dự hội thảo.',
      },
      {
        channel: 'SOCIAL',
        artifact: {
          headline: 'Sự kiện AI lớn nhất tháng 12',
          bodyText: 'Cùng khám phá những xu hướng mới nhất.',
        },
        expectedCopied:
          'Sự kiện AI lớn nhất tháng 12\n\nCùng khám phá những xu hướng mới nhất.',
      },
      {
        channel: 'ANNOUNCEMENT',
        artifact: {
          headline: 'Thông báo lịch check-in',
          bodyText: 'Cổng check-in mở từ 08:00.',
        },
        expectedCopied: 'Thông báo lịch check-in\n\nCổng check-in mở từ 08:00.',
      },
    ];

    for (const entry of channels) {
      const input = buildMarketingGenerationInput({
        channel: entry.channel,
        brief: 'Giới thiệu sự kiện công nghệ cho khách mời.',
        tone: 'Chuyên nghiệp',
        audience: 'Kỹ sư phần mềm',
        eventId: 'evt-ac22',
        eventService: spy.service,
      });
      assert.equal(input.eventId, 'evt-ac22');

      const draft = createEditableDraftFromArtifact(entry.channel, entry.artifact);
      const copiedText = formatMarketingCopyText(entry.channel, draft);
      assert.equal(copiedText, entry.expectedCopied);
    }

    assert.equal(
      formatMarketingWarning({ code: 'SAFETY_FILTERED' }),
      'Một phần nội dung đã được bộ lọc an toàn điều chỉnh hoặc lược bỏ.'
    );

    assert.equal(fetchCalled, false);
    for (const method of [
      'publishEvent',
      'submitApproval',
      'toggleSales',
      'createEvent',
      'updateEvent',
    ]) {
      assert.equal(
        spy.calls.some((c) => c.method === method),
        false,
        `Expected eventService.${method} not to be called`
      );
    }
    assert.equal(spy.calls.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('AC-22: Copilot and marketing helpers import no event service, HTTP client or services module', async () => {
  const { readFile } = await import('node:fs/promises');
  const files = ['./copilotPreview.js', './marketing/marketingDraft.js'];
  const forbidden = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]*(?:eventService|axios|@\/lib\/axios|\/services\/)[^'"]*)['"]/g;

  for (const file of files) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const hits = [...source.matchAll(forbidden)].map((m) => m[1]);
    assert.deepEqual(hits, [], `${file} must not import ${hits.join(', ')}`);
  }
});
