import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AI_BANNER_DAILY_LIMIT,
  AI_CREATE_SNAPSHOT_PREFIX,
  AI_CREATE_TYPES,
  AI_TEXT_DAILY_LIMIT,
  COPILOT_FORM_TYPES,
  GENERIC_MISSING_MESSAGE,
  computeFormRevision,
  buildAiHandoffDraft,
  buildConstraintsForType,
  buildCopilotPreview,
  buildFormFacts,
  countAiCreateUses,
  decodeGenerationIdsParam,
  dedupeDisplayMessages,
  detectFieldsNeedingInput,
  extractHeadcountFromBrief,
  fillHeadcountFromBrief,
  detectFormDiff,
  encodeGenerationIdsParam,
  applyCopilotPreview,
  formatAssumption,
  formatCopilotWarning,
  formatMissingField,
  hydrateGenerationsFromIds,
  isTechnicalString,
  mergeWave1Form,
  planAiCreateWaves,
  readAiCreateSnapshot,
  rebaseBaselineAfterApply,
  resolveSelectionsFromSnapshot,
  writeAiCreateSnapshot,
} from './copilotPreview.js';
import { EVENT_FACTS_MAX_CHARS } from './marketing/marketingDraft.js';
import { buildCreateGenerationBody } from '../../../services/ai/aiCopilotApi.js';

function makeBaseState() {
  return {
    form: {
      title: 'Sự kiện gốc',
      description: 'Mô tả gốc',
      category: 'TECH',
      eventFormat: 'OFFLINE',
      tags: [],
      venue: '',
      address: '',
      city: '',
      startDate: '2026-12-05T08:00',
      endDate: '2026-12-05T17:00',
      registrationDeadline: '2026-12-04T23:59',
      maxAttendees: '100',
    },
    schedules: [],
    timelines: [],
    checklistItems: [],
  };
}

test('computeFormRevision returns non-negative integer and changes on edit', () => {
  const s1 = makeBaseState();
  const rev1 = computeFormRevision(s1);
  assert.equal(Number.isInteger(rev1), true);
  assert.equal(rev1 >= 0, true);

  const s2 = makeBaseState();
  s2.form.title = 'Sự kiện đã sửa';
  const rev2 = computeFormRevision(s2);
  assert.notEqual(rev1, rev2);
});

test('AC-21: applyCopilotPreview updates form, schedules (keeping clientItemId), timelines, and checklistItems with no network calls', () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = () => {
    fetchCalled = true;
    throw new Error('Network call is forbidden during apply');
  };

  try {
    const state = makeBaseState();

    // 1. Apply EVENT_DRAFT
    const draftGen = {
      id: 'gen-1',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      formRevision: computeFormRevision(state),
      artifact: {
        title: 'Xưởng in thủ công',
        shortDesc: 'Buổi thực hành in thủ công.',
        description: 'Khám phá kỹ thuật in thủ công qua phần thực hành cùng nhóm.',
        category: 'ART',
        tags: ['in thủ công', 'workshop'],
        venue: 'Xưởng Sáng Tạo',
        address: '12 Nguyễn Huệ',
        city: 'TP.HCM',
        startDate: '2026-12-06T02:00:00Z',
        endDate: '2026-12-06T09:00:00Z',
        timezone: 'Asia/Ho_Chi_Minh',
      },
      missingFields: ['maxAttendees'],
      assumptions: ['Giả định tổ chức trực tiếp'],
      warnings: [],
    };

    const draftPreview = buildCopilotPreview(draftGen, { form: state.form });
    assert.deepEqual(draftPreview.missingFields, ['maxAttendees']);
    assert.deepEqual(draftPreview.assumptions, ['Giả định tổ chức trực tiếp']);
    assert.equal(
      draftPreview.fields.some((f) => f.key === 'missingFields' || f.key === 'assumptions'),
      false
    );

    const afterDraft = applyCopilotPreview({
      preview: draftPreview,
      selectedFieldKeys: ['title', 'venue'],
      currentState: state,
    });
    assert.equal(afterDraft.form.title, 'Xưởng in thủ công');
    assert.equal(Object.prototype.hasOwnProperty.call(afterDraft.form, 'shortDesc'), false);
    assert.equal(afterDraft.form.venue, 'Xưởng Sáng Tạo');
    // Unchecked fields keep user's values
    assert.equal(afterDraft.form.description, 'Mô tả gốc');
    assert.equal(afterDraft.form.category, 'TECH');

    // 2. Apply SCHEDULE preserving clientItemId
    const scheduleGen = {
      id: 'gen-2',
      type: 'SCHEDULE',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          {
            clientItemId: 'sch-open',
            title: 'Khai mạc',
            startTime: '2026-12-05T02:00:00Z',
            endTime: '2026-12-05T03:00:00Z',
            sortOrder: 0,
          },
        ],
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    };
    const schPreview = buildCopilotPreview(scheduleGen, {
      eventWindow: {
        startDate: '2026-12-05T01:00:00Z',
        endDate: '2026-12-05T10:00:00Z',
      },
    });
    const afterSch = applyCopilotPreview({
      preview: schPreview,
      currentState: afterDraft,
    });
    assert.equal(afterSch.schedules.length, 1);
    assert.equal(afterSch.schedules[0].clientItemId, 'sch-open');

    // 3. Apply TIMELINE
    const timelineGen = {
      id: 'gen-3',
      type: 'TIMELINE',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          {
            clientItemId: 'tl-prep',
            title: 'Chuẩn bị dụng cụ',
            startTime: '2026-12-01T02:00:00Z',
            endTime: '2026-12-01T05:00:00Z',
          },
        ],
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    };
    const tlPreview = buildCopilotPreview(timelineGen);
    const afterTl = applyCopilotPreview({
      preview: tlPreview,
      currentState: afterSch,
    });
    assert.equal(afterTl.timelines.length, 1);
    assert.equal(afterTl.timelines[0].clientItemId, 'tl-prep');

    // 4. Apply CHECKLIST
    const checklistGen = {
      id: 'gen-4',
      type: 'CHECKLIST',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          {
            clientItemId: 'chk-1',
            title: 'Kiểm tra vật liệu',
            dueAt: '2026-12-04T02:00:00Z',
            category: 'Chuẩn bị',
          },
        ],
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    };
    const chkPreview = buildCopilotPreview(checklistGen);
    const afterChk = applyCopilotPreview({
      preview: chkPreview,
      currentState: afterTl,
    });
    assert.equal(afterChk.checklistItems.length, 1);
    assert.equal(afterChk.checklistItems[0].clientItemId, 'chk-1');
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('AC-23: schedule items with end <= start or outside event window are marked invalid and excluded on apply', () => {
  const state = makeBaseState();
  const scheduleGen = {
    id: 'gen-sch-invalid',
    type: 'SCHEDULE',
    status: 'SUCCEEDED',
    artifact: {
      items: [
        {
          clientItemId: 'valid-item',
          title: 'Phiên hợp lệ',
          startTime: '2026-12-05T03:00:00Z',
          endTime: '2026-12-05T04:00:00Z',
          sortOrder: 0,
        },
        {
          clientItemId: 'bad-order',
          title: 'Kết thúc trước bắt đầu',
          startTime: '2026-12-05T05:00:00Z',
          endTime: '2026-12-05T05:00:00Z',
          sortOrder: 1,
        },
        {
          clientItemId: 'outside-window',
          title: 'Ngoài khung giờ sự kiện',
          startTime: '2026-12-06T03:00:00Z',
          endTime: '2026-12-06T04:00:00Z',
          sortOrder: 2,
        },
      ],
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(scheduleGen, {
    eventWindow: {
      startDate: '2026-12-05T01:00:00Z',
      endDate: '2026-12-05T10:00:00Z',
    },
  });

  assert.equal(preview.invalidCount, 2);
  const byId = Object.fromEntries(preview.items.map((it) => [it.clientItemId, it]));
  assert.equal(byId['valid-item'].valid, true);
  assert.equal(byId['valid-item'].checked, true);

  assert.equal(byId['bad-order'].valid, false);
  assert.equal(byId['bad-order'].invalidReason, 'END_BEFORE_OR_EQUAL_START');
  assert.equal(byId['bad-order'].checked, false);

  assert.equal(byId['outside-window'].valid, false);
  assert.equal(byId['outside-window'].invalidReason, 'OUTSIDE_EVENT_WINDOW');
  assert.equal(byId['outside-window'].checked, false);

  // Even if caller passes all IDs in selectedItemIds, invalid items are excluded
  const applied = applyCopilotPreview({
    preview,
    selectedItemIds: ['valid-item', 'bad-order', 'outside-window'],
    currentState: state,
  });

  assert.deepEqual(
    applied.schedules.map((s) => s.clientItemId),
    ['valid-item']
  );
  assert.deepEqual(applied.excludedInvalidItemIds, ['bad-order', 'outside-window']);
});

test('AC-23: EVENT_DRAFT with endDate <= startDate or deadline >= startDate marks dates invalid and excludes them', () => {
  const state = makeBaseState();
  const draftGen = {
    id: 'gen-draft-invalid',
    type: 'EVENT_DRAFT',
    status: 'SUCCEEDED',
    artifact: {
      title: 'Tên mới hợp lệ',
      description: 'Mô tả mới hợp lệ',
      shortDesc: 'Ngắn',
      tags: ['tag1'],
      startDate: '2026-12-05T10:00:00Z',
      endDate: '2026-12-05T09:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(draftGen, { form: state.form });
  const startField = preview.fields.find((f) => f.key === 'startDate');
  const endField = preview.fields.find((f) => f.key === 'endDate');

  assert.equal(startField.valid, false);
  assert.equal(endField.valid, false);

  const applied = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'startDate', 'endDate'],
    currentState: state,
  });

  assert.equal(applied.form.title, 'Tên mới hợp lệ');
  assert.equal(applied.form.startDate, state.form.startDate);
  assert.equal(applied.form.endDate, state.form.endDate);
  assert.deepEqual(applied.excludedInvalidKeys, ['startDate', 'endDate']);
});

test('detectFormDiff detects edits after submit and protects user-edited fields unless confirmed', () => {
  const initial = makeBaseState();
  const submittedRevision = computeFormRevision(initial);
  const snapshot = { ...initial.form };

  const editedState = makeBaseState();
  editedState.form.title = 'Người dùng vừa tự sửa';

  const gen = {
    id: 'gen-diff',
    type: 'EVENT_DRAFT',
    status: 'SUCCEEDED',
    formRevision: submittedRevision,
    artifact: {
      title: 'Tên từ AI',
      description: 'Mô tả từ AI',
      shortDesc: 'Ngắn từ AI',
      tags: [],
      timezone: 'Asia/Ho_Chi_Minh',
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(gen, { form: editedState.form });
  const diff = detectFormDiff({
    currentState: editedState,
    submittedFormRevision: submittedRevision,
    submittedFormSnapshot: snapshot,
    selectedFieldKeys: ['title', 'description'],
    previewFields: preview.fields,
  });

  assert.equal(diff.hasFormChanged, true);
  assert.deepEqual(diff.editedKeys, ['title']);
  assert.equal(diff.conflictingFields.length, 1);
  assert.equal(diff.conflictingFields[0].key, 'title');

  // Without allowOverwriteEdited, title is preserved
  const safeApply = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'description'],
    currentState: editedState,
    editedKeys: diff.editedKeys,
    allowOverwriteEdited: false,
  });
  assert.equal(safeApply.form.title, 'Người dùng vừa tự sửa');
  assert.equal(safeApply.form.description, 'Mô tả từ AI');

  // With allowOverwriteEdited = true (after user confirms), title is updated
  const confirmedApply = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'description'],
    currentState: editedState,
    editedKeys: diff.editedKeys,
    allowOverwriteEdited: true,
  });
  assert.equal(confirmedApply.form.title, 'Tên từ AI');
});

test('Decision 22i: SCHEDULE_OVERLAP warning is shown on affected items and still allows apply', () => {
  const state = makeBaseState();
  const scheduleGen = {
    id: 'gen-overlap',
    type: 'SCHEDULE',
    status: 'SUCCEEDED',
    artifact: {
      items: [
        {
          clientItemId: 'printing',
          title: 'Thực hành in',
          startTime: '2026-12-05T02:00:00Z',
          endTime: '2026-12-05T03:00:00Z',
          sortOrder: 0,
        },
        {
          clientItemId: 'materials',
          title: 'Tìm hiểu vật liệu',
          startTime: '2026-12-05T02:00:00Z',
          endTime: '2026-12-05T03:00:00Z',
          sortOrder: 1,
        },
      ],
    },
    missingFields: [],
    assumptions: [],
    warnings: [
      {
        code: 'SCHEDULE_OVERLAP',
        clientItemIds: ['printing', 'materials'],
      },
    ],
  };

  const preview = buildCopilotPreview(scheduleGen, {
    eventWindow: {
      startDate: '2026-12-05T01:00:00Z',
      endDate: '2026-12-05T10:00:00Z',
    },
  });

  assert.equal(preview.hasScheduleOverlapWarning, true);
  assert.equal(preview.invalidCount, 0);
  assert.equal(preview.items[0].valid, true);
  assert.equal(preview.items[0].checked, true);
  assert.deepEqual(preview.items[0].warnings, ['SCHEDULE_OVERLAP']);
  assert.deepEqual(preview.items[1].warnings, ['SCHEDULE_OVERLAP']);

  const applied = applyCopilotPreview({
    preview,
    currentState: state,
  });

  assert.deepEqual(
    applied.schedules.map((s) => s.clientItemId),
    ['printing', 'materials']
  );
});

test('AC-23: applyCopilotPreview rejects merged date violations for start-only, end-only, and kept user-edited date', () => {
  // 1. Start-only selection: form is 12-05 08:00..17:00, AI is 12-10..12-11, user selects only startDate
  const base1 = makeBaseState();
  const preview1 = buildCopilotPreview(
    {
      id: 'gen-start-only',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: {
        title: 'Sự kiện mới',
        startDate: '2026-12-10T01:00:00Z',
        endDate: '2026-12-11T10:00:00Z',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    },
    { form: base1.form }
  );
  const res1 = applyCopilotPreview({
    preview: preview1,
    selectedFieldKeys: ['title', 'startDate'],
    currentState: base1,
  });
  assert.equal(res1.form.title, 'Sự kiện mới');
  assert.equal(res1.form.startDate, base1.form.startDate);
  assert.equal(res1.form.endDate, base1.form.endDate);
  assert.deepEqual(res1.appliedFieldKeys, ['title']);
  assert.deepEqual(res1.excludedInvalidKeys, ['startDate']);

  // 2. End-only selection: AI startDate is invalid due to deadline, AI endDate is valid in artifact
  //    but is <= form.startDate when applied alone
  const base2 = makeBaseState();
  const preview2 = buildCopilotPreview(
    {
      id: 'gen-end-only',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: {
        startDate: '2026-12-03T01:00:00Z',
        endDate: '2026-12-04T10:00:00Z',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    },
    { form: base2.form }
  );
  assert.equal(preview2.fields.find((f) => f.key === 'startDate').valid, false);
  assert.equal(preview2.fields.find((f) => f.key === 'endDate').valid, true);
  const res2 = applyCopilotPreview({
    preview: preview2,
    selectedFieldKeys: ['startDate', 'endDate'],
    currentState: base2,
  });
  assert.equal(res2.form.startDate, base2.form.startDate);
  assert.equal(res2.form.endDate, base2.form.endDate);
  assert.deepEqual(res2.appliedFieldKeys, []);
  assert.deepEqual(res2.excludedInvalidKeys, ['startDate', 'endDate']);

  // 3. Kept user-edited endDate: user edited endDate to 12-06 17:00 and chose to keep it,
  //    AI startDate is 12-07 08:00 which would be after kept endDate
  const base3 = makeBaseState();
  base3.form.endDate = '2026-12-06T17:00';
  const preview3 = buildCopilotPreview(
    {
      id: 'gen-kept-date',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: {
        startDate: '2026-12-07T01:00:00Z',
        endDate: '2026-12-08T10:00:00Z',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    },
    { form: base3.form }
  );
  const res3 = applyCopilotPreview({
    preview: preview3,
    selectedFieldKeys: ['startDate', 'endDate'],
    currentState: base3,
    editedKeys: ['endDate'],
    allowOverwriteEdited: false,
  });
  assert.equal(res3.form.startDate, base3.form.startDate);
  assert.equal(res3.form.endDate, '2026-12-06T17:00');
  assert.deepEqual(res3.appliedFieldKeys, []);
  assert.deepEqual(res3.excludedInvalidKeys, ['startDate']);
});

test('rebaseBaselineAfterApply preserves user-edited kept fields across apply -> keep -> apply again', () => {
  const initial = makeBaseState();
  const submittedRevision = computeFormRevision(initial);
  const submittedSnapshot = { ...initial.form };

  // User edits title after submit
  const editedState = makeBaseState();
  editedState.form.title = 'Tiêu đề người dùng tự sửa';

  const preview = buildCopilotPreview(
    {
      id: 'gen-rebase',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      formRevision: submittedRevision,
      artifact: {
        title: 'Tiêu đề từ AI',
        description: 'Mô tả từ AI',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    },
    { form: editedState.form }
  );

  // First Apply -> detects conflict on title
  const diff1 = detectFormDiff({
    currentState: editedState,
    submittedFormRevision: submittedRevision,
    submittedFormSnapshot: submittedSnapshot,
    selectedFieldKeys: ['title', 'description'],
    previewFields: preview.fields,
  });
  assert.equal(diff1.hasFormChanged, true);
  assert.deepEqual(diff1.editedKeys, ['title']);

  // User clicks "Giữ các trường tôi đã sửa" (allowOverwriteEdited = false)
  const apply1 = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'description'],
    currentState: editedState,
    editedKeys: diff1.editedKeys,
    allowOverwriteEdited: false,
  });
  assert.equal(apply1.form.title, 'Tiêu đề người dùng tự sửa');
  assert.equal(apply1.form.description, 'Mô tả từ AI');
  assert.deepEqual(apply1.appliedFieldKeys, ['description']);

  const nextBaseline = rebaseBaselineAfterApply({
    submittedFormSnapshot: submittedSnapshot,
    currentState: editedState,
    applyResult: apply1,
  });

  // Second Apply on the resulting state -> must STILL detect title as edited and ask confirmation
  const afterApplyState = {
    ...editedState,
    form: apply1.form,
  };
  const diff2 = detectFormDiff({
    currentState: afterApplyState,
    submittedFormRevision: nextBaseline.submittedFormRevision,
    submittedFormSnapshot: nextBaseline.submittedFormSnapshot,
    selectedFieldKeys: ['title', 'description'],
    previewFields: preview.fields,
  });
  assert.equal(diff2.hasFormChanged, true);
  assert.deepEqual(diff2.editedKeys, ['title']);
  assert.equal(diff2.conflictingFields.length, 1);
  assert.equal(diff2.conflictingFields[0].key, 'title');
});

test('Decision 32a: preview never lists shortDesc and applying an artifact with shortDesc leaves form without it', () => {
  const state = makeBaseState();
  const draftGen = {
    id: 'gen-no-shortdesc',
    type: 'EVENT_DRAFT',
    status: 'SUCCEEDED',
    artifact: {
      title: 'Hội thảo Công nghệ',
      shortDesc: 'Mô tả ngắn từ AI cần bị bỏ qua',
      description: 'Mô tả chi tiết từ AI.',
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(draftGen, { form: state.form });
  assert.equal(preview.fields.some((f) => f.key === 'shortDesc'), false);

  const applied = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'shortDesc', 'description'],
    currentState: state,
  });
  assert.equal(Object.prototype.hasOwnProperty.call(applied.form, 'shortDesc'), false);
  assert.equal(applied.form.title, 'Hội thảo Công nghệ');
  assert.equal(applied.form.description, 'Mô tả chi tiết từ AI.');
  assert.equal(applied.appliedFieldKeys.includes('shortDesc'), false);
});

test('Decision 32b: category is upper-cased on apply and title > 100 chars is marked invalid and not applied', () => {
  const state = makeBaseState();
  const longTitle = 'A'.repeat(101);
  const draftGen = {
    id: 'gen-title-cat',
    type: 'EVENT_DRAFT',
    status: 'SUCCEEDED',
    artifact: {
      title: longTitle,
      category: 'music',
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(draftGen, { form: state.form });
  const titleField = preview.fields.find((f) => f.key === 'title');
  const categoryField = preview.fields.find((f) => f.key === 'category');

  assert.equal(titleField.valid, false);
  assert.equal(titleField.invalidReason, 'TITLE_TOO_LONG');
  assert.equal(titleField.checked, false);
  assert.equal(categoryField.valid, true);

  const applied = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'category'],
    currentState: state,
  });
  assert.equal(applied.form.title, state.form.title);
  assert.equal(applied.form.category, 'MUSIC');
  assert.deepEqual(applied.appliedFieldKeys, ['category']);
  assert.deepEqual(applied.excludedInvalidKeys, ['title']);
});

test('Decision 32c: applying a second generation with a reused clientItemId does not silently overwrite a different earlier item', () => {
  const state = makeBaseState();

  const gen1 = {
    id: 'gen-1',
    type: 'SCHEDULE',
    status: 'SUCCEEDED',
    artifact: {
      items: [
        {
          clientItemId: 'item-1',
          title: 'Khai mạc buổi sáng',
          startTime: '2026-12-05T02:00:00Z',
          endTime: '2026-12-05T03:00:00Z',
          sortOrder: 0,
        },
      ],
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const gen2 = {
    id: 'gen-2',
    type: 'SCHEDULE',
    status: 'SUCCEEDED',
    artifact: {
      items: [
        {
          clientItemId: 'item-1',
          title: 'Phiên thảo luận buổi chiều',
          startTime: '2026-12-05T06:00:00Z',
          endTime: '2026-12-05T07:00:00Z',
          sortOrder: 0,
        },
      ],
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const window = {
    startDate: '2026-12-05T01:00:00Z',
    endDate: '2026-12-05T10:00:00Z',
  };

  const afterGen1 = applyCopilotPreview({
    preview: buildCopilotPreview(gen1, { eventWindow: window }),
    currentState: state,
  });
  assert.equal(afterGen1.schedules.length, 1);
  assert.equal(afterGen1.schedules[0].title, 'Khai mạc buổi sáng');

  const afterGen2 = applyCopilotPreview({
    preview: buildCopilotPreview(gen2, { eventWindow: window }),
    currentState: afterGen1,
  });
  assert.equal(afterGen2.schedules.length, 2);
  assert.equal(afterGen2.schedules[0].title, 'Khai mạc buổi sáng');
  assert.equal(afterGen2.schedules[1].title, 'Phiên thảo luận buổi chiều');
  assert.notEqual(afterGen2.schedules[0].clientItemId, afterGen2.schedules[1].clientItemId);
});

test('registrationDeadline equal to startDate is valid in preview and apply (deadline <= start)', () => {
  const base = makeBaseState();
  base.form.registrationDeadline = '2026-12-06T09:00';
  // 2026-12-06T09:00 in Asia/Ho_Chi_Minh (+07:00) equals 2026-12-06T02:00:00Z
  const preview = buildCopilotPreview(
    {
      id: 'gen-deadline-eq-start',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: {
        startDate: '2026-12-06T02:00:00Z',
        endDate: '2026-12-06T09:00:00Z',
      },
      missingFields: [],
      assumptions: [],
      warnings: [],
    },
    { form: base.form }
  );

  const startField = preview.fields.find((f) => f.key === 'startDate');
  const endField = preview.fields.find((f) => f.key === 'endDate');
  assert.equal(startField.valid, true);
  assert.equal(endField.valid, true);

  const res = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['startDate', 'endDate'],
    currentState: base,
  });
  assert.deepEqual(res.appliedFieldKeys, ['startDate', 'endDate']);
  assert.deepEqual(res.excludedInvalidKeys, []);
  assert.equal(res.form.startDate, '2026-12-06T09:00');
  assert.equal(res.form.endDate, '2026-12-06T16:00');
});

test('Decision 35d-1: buildFormFacts & buildConstraintsForType send plain-text form facts with stripped contact data for all 5 types', () => {
  const form = {
    title: 'Hội thảo AI Thực Chiến',
    description: 'Liên hệ btc@example.vn hoặc 0912 345 678 để biết thêm. Nội dung thực hành.',
    eventFormat: 'OFFLINE',
    venue: 'Hội trường A',
    address: '268 Lý Thường Kiệt',
    city: 'TP.HCM',
    startDate: '2026-12-12T08:00',
    endDate: '2026-12-12T17:00',
    registrationDeadline: '2026-12-10T23:59',
    maxAttendees: '200',
  };
  const schedules = [
    { title: 'Đón khách', startTime: '08:00', endTime: '08:30' },
    { title: 'Phiên chính', startTime: '2026-12-12T02:00:00Z', endTime: '2026-12-12T04:00:00Z' },
  ];

  const facts = buildFormFacts(form, schedules);
  assert.match(facts, /^Tên sự kiện: Hội thảo AI Thực Chiến$/m);
  assert.match(facts, /^Mô tả: Liên hệ hoặc để biết thêm\. Nội dung thực hành\.$/m);
  assert.doesNotMatch(facts, /btc@example\.vn|0912/);
  assert.match(facts, /^Hình thức: Trực tiếp$/m);
  assert.match(facts, /^Địa điểm: Hội trường A, 268 Lý Thường Kiệt, TP\.HCM$/m);
  assert.match(facts, /^Thời gian: từ 08:00 ngày 12\/12\/2026 đến 17:00 ngày 12\/12\/2026$/m);
  assert.match(facts, /^Số người tối đa: 200$/m);
  assert.match(facts, /^Hạn đăng ký: 23:59 ngày 10\/12\/2026$/m);
  assert.match(facts, /Lịch trình hiện có:\n- 08:00–08:30 Đón khách\n- 09:00–11:00 Phiên chính/);

  // Online event includes platform and omits offline location
  const onlineFacts = buildFormFacts({
    title: 'Webinar',
    eventFormat: 'ONLINE',
    onlinePlatform: 'ZOOM',
    venue: 'Should be omitted',
  });
  assert.match(onlineFacts, /^Hình thức: Trực tuyến \(ZOOM\)$/m);
  assert.doesNotMatch(onlineFacts, /Địa điểm:/);
  assert.doesNotMatch(onlineFacts, /Hạn đăng ký:/);

  // Length is capped at EVENT_FACTS_MAX_CHARS
  const longFacts = buildFormFacts({ title: 'T', description: 'A'.repeat(EVENT_FACTS_MAX_CHARS + 500) });
  assert.equal(longFacts.length, EVENT_FACTS_MAX_CHARS);

  // All 5 types include existingContent AND keep structured constraints, and pass API contract validation
  for (const type of COPILOT_FORM_TYPES) {
    const constraints = buildConstraintsForType(type, form, schedules);
    assert.equal(constraints.existingContent, facts);
    const body = buildCreateGenerationBody({
      type,
      brief: 'Gợi ý nội dung sự kiện',
      constraints,
    });
    assert.equal(body.constraints.existingContent, facts);
  }
  const draftConstraints = buildConstraintsForType('EVENT_DRAFT', form, schedules);
  assert.equal(draftConstraints.venue, 'Hội trường A');
  assert.equal(draftConstraints.maxAttendees, 200);
  assert.equal(draftConstraints.startDate, '2026-12-12T01:00:00.000Z');
  assert.equal(draftConstraints.endDate, '2026-12-12T10:00:00.000Z');
});

test('Decision 35b: preview never lists tags and applying an artifact with tags never writes form.tags', () => {
  const state = makeBaseState();
  state.form.tags = ['existing-tag'];

  const draftGen = {
    id: 'gen-no-tags',
    type: 'EVENT_DRAFT',
    status: 'SUCCEEDED',
    artifact: {
      title: 'Hội thảo Thiết kế',
      tags: ['design', 'uiux'],
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(draftGen, { form: state.form });
  assert.equal(preview.fields.some((f) => f.key === 'tags'), false);

  const applied = applyCopilotPreview({
    preview,
    selectedFieldKeys: ['title', 'tags'],
    currentState: state,
  });
  assert.deepEqual(applied.form.tags, ['existing-tag']);
  assert.equal(applied.appliedFieldKeys.includes('tags'), false);
  assert.equal(applied.form.title, 'Hội thảo Thiết kế');
});

test('Decision 35d-3: missingFields, assumptions and warnings translate paths to Vietnamese and never leak technical strings', () => {
  const items = [
    { clientItemId: 'sch-1', item: { clientItemId: 'sch-1', title: 'Khai mạc' } },
    { clientItemId: 'chk-2', item: { clientItemId: 'chk-2', title: 'Đặt tiệc trà' } },
  ];

  // Top-level field labels
  assert.equal(formatMissingField('maxAttendees', items), 'Số người tham gia tối đa');
  assert.equal(formatMissingField('venue', items), 'Địa điểm');

  // Item path translations
  assert.equal(
    formatMissingField('items[clientItemId=sch-1].startTime', items),
    "Mục 'Khai mạc': giờ bắt đầu"
  );
  assert.equal(
    formatMissingField('items[1].dueAt', items),
    "Mục 'Đặt tiệc trà': hạn hoàn thành"
  );

  // Technical strings fall back to generic Vietnamese message
  for (const raw of [
    'items[0].resourceRef',
    'artifact.unknownField',
    'Thời gian cần theo chuẩn UTC',
    'Định dạng RFC3339 không hợp lệ',
    'Thiếu resourceRef cho hạng mục',
    'Trùng clientItemId trong danh sách',
    '请补充活动地址',
    'unknownCamelCase',
  ]) {
    assert.equal(isTechnicalString(raw), true, `Expected technical: ${raw}`);
    assert.equal(formatMissingField(raw, items), GENERIC_MISSING_MESSAGE);
    assert.equal(formatAssumption(raw), GENERIC_MISSING_MESSAGE);
    assert.equal(formatCopilotWarning({ code: 'RAW', message: raw }, items), GENERIC_MISSING_MESSAGE);
  }

  // Normal Vietnamese messages pass through
  assert.equal(formatAssumption('Giả định sự kiện diễn ra tại TP.HCM.'), 'Giả định sự kiện diễn ra tại TP.HCM.');

  // SCHEDULE_OVERLAP uses item titles instead of raw clientItemIds
  const overlapMsg = formatCopilotWarning(
    { code: 'SCHEDULE_OVERLAP', clientItemIds: ['sch-1', 'chk-2'] },
    items
  );
  assert.match(overlapMsg, /Khai mạc, Đặt tiệc trà/);
  assert.doesNotMatch(overlapMsg, /sch-1|chk-2/);
});

test('Decision 35d-5: applyCopilotPreview normalizes checklist dueAt via vnTime and keeps assigneeSuggestion and category', () => {
  const state = makeBaseState();
  const checklistGen = {
    id: 'gen-chk-35d5',
    type: 'CHECKLIST',
    status: 'SUCCEEDED',
    artifact: {
      items: [
        {
          clientItemId: 'chk-a',
          title: 'Chuẩn bị âm thanh',
          dueAt: '2026-12-04T09:00',
          assigneeSuggestion: 'Đội kỹ thuật',
          category: 'Kỹ thuật',
        },
      ],
    },
    missingFields: [],
    assumptions: [],
    warnings: [],
  };

  const preview = buildCopilotPreview(checklistGen);
  const applied = applyCopilotPreview({ preview, currentState: state });
  assert.equal(applied.checklistItems.length, 1);
  assert.equal(applied.checklistItems[0].dueAt, '2026-12-04T02:00:00.000Z');
  assert.equal(applied.checklistItems[0].assigneeSuggestion, 'Đội kỹ thuật');
  assert.equal(applied.checklistItems[0].category, 'Kỹ thuật');
});

test('AI create wave planning respects 2 concurrent text generations and banner wave 3', () => {
  const allWaves = planAiCreateWaves(AI_CREATE_TYPES);
  assert.deepEqual(allWaves, [
    { wave: 1, types: ['EVENT_DRAFT', 'SCHEDULE'] },
    { wave: 2, types: ['TIMELINE', 'CHECKLIST'] },
    { wave: 3, types: ['BANNER'] },
  ]);

  const partial = planAiCreateWaves(['CHECKLIST', 'BANNER']);
  assert.deepEqual(partial, [
    { wave: 2, types: ['CHECKLIST'] },
    { wave: 3, types: ['BANNER'] },
  ]);

  assert.deepEqual(planAiCreateWaves([]), []);
});

test('AI create uses counter reports daily text (30) and banner (5) uses accurately', () => {
  assert.deepEqual(countAiCreateUses(AI_CREATE_TYPES), {
    textUses: 4,
    bannerUses: 1,
    textDailyLimit: AI_TEXT_DAILY_LIMIT,
    bannerDailyLimit: AI_BANNER_DAILY_LIMIT,
  });
  assert.deepEqual(countAiCreateUses(['EVENT_DRAFT', 'SCHEDULE']), {
    textUses: 2,
    bannerUses: 0,
    textDailyLimit: 30,
    bannerDailyLimit: 5,
  });
  assert.deepEqual(countAiCreateUses(['BANNER']), {
    textUses: 0,
    bannerUses: 1,
    textDailyLimit: 30,
    bannerDailyLimit: 5,
  });
});

test('URL generation id encode/decode round-trips cleanly and strips duplicates or invalid entries', () => {
  const encoded = encodeGenerationIdsParam(['gen-1', ' gen-2 ', 'gen-1', '', null]);
  assert.equal(encoded, 'gen-1,gen-2');
  assert.deepEqual(decodeGenerationIdsParam(encoded), ['gen-1', 'gen-2']);
  assert.deepEqual(decodeGenerationIdsParam('?g=gen-1,gen-2,gen-1&b=img-3'), ['gen-1', 'gen-2']);
  assert.deepEqual(decodeGenerationIdsParam('?other=1'), []);
  assert.deepEqual(decodeGenerationIdsParam(''), []);
});

test('mergeWave1Form fills empty fields from EVENT_DRAFT without overwriting user inputs', () => {
  const base = { title: '', description: '', eventFormat: 'OFFLINE', venue: 'Hội trường A', city: '' };
  const merged = mergeWave1Form(base, {
    status: 'SUCCEEDED',
    artifact: {
      title: 'Workshop AI',
      description: 'Thực hành nhóm.',
      venue: 'Địa điểm AI gợi ý',
      city: 'TP.HCM',
    },
  });
  assert.equal(base.title, ''); // no mutation
  assert.equal(merged.title, 'Workshop AI');
  assert.equal(merged.description, 'Thực hành nhóm.');
  assert.equal(merged.venue, 'Hội trường A'); // preserved user input
  assert.equal(merged.city, 'TP.HCM');
});

test('buildAiHandoffDraft builds handoff state respecting deselected items and detects vague time hint', () => {
  const draft = buildAiHandoffDraft({
    baseForm: { eventFormat: 'OFFLINE' },
    brief: 'Tổ chức workshop vào sáng thứ Bảy tại TP.HCM',
    generationsByType: {
      EVENT_DRAFT: {
        id: 'g1',
        type: 'EVENT_DRAFT',
        status: 'SUCCEEDED',
        artifact: {
          title: 'Workshop Sáng Tạo',
          description: 'Mô tả từ AI',
          tags: ['should-not-write'],
          city: 'TP.HCM',
        },
        assumptions: ['Sự kiện diễn ra vào sáng thứ Bảy'],
        missingFields: [],
        warnings: [],
      },
      CHECKLIST: {
        id: 'g2',
        type: 'CHECKLIST',
        status: 'SUCCEEDED',
        artifact: {
          items: [
            { clientItemId: 'c1', title: 'Đặt phòng', category: 'Hậu cần' },
            { clientItemId: 'c2', title: 'Bỏ chọn mục này', category: 'Khác' },
          ],
        },
        assumptions: [],
        missingFields: [],
        warnings: [],
      },
    },
    selectedItemIdsByType: { CHECKLIST: ['c1'] },
  });

  assert.equal(draft.fromAi, true);
  assert.equal(draft.form.title, 'Workshop Sáng Tạo');
  assert.deepEqual(draft.form.tags, []);
  assert.equal(draft.checklistItems.length, 1);
  assert.equal(draft.checklistItems[0].clientItemId, 'c1');
  assert.equal(draft.vagueTimeHint, 'Mô tả ghi "sáng thứ Bảy" — chọn ngày cụ thể ở bước 2');
});

test('headcount written in the brief fills maxAttendees only when the organizer left it empty', () => {
  assert.equal(extractHeadcountFromBrief('Ngày hội việc làm, khoảng 200 người tham dự'), 200);
  assert.equal(extractHeadcountFromBrief('Hội nghị 1.500 khách mời'), 1500);
  assert.equal(extractHeadcountFromBrief('Workshop cho 50-80 sinh viên'), 80);
  assert.equal(extractHeadcountFromBrief('Buổi sáng gồm 3 phiên, 2 diễn giả'), null);
  assert.equal(extractHeadcountFromBrief('200 người dùng thử ứng dụng'), 200);
  assert.equal(extractHeadcountFromBrief(''), null);

  assert.equal(fillHeadcountFromBrief({ maxAttendees: '' }, 'khoảng 200 người').maxAttendees, '200');
  assert.equal(fillHeadcountFromBrief({ maxAttendees: '120' }, 'khoảng 200 người').maxAttendees, '120');

  const draft = buildAiHandoffDraft({ baseForm: {}, brief: 'Ngày hội việc làm, khoảng 200 người, sáng thứ Bảy' });
  assert.equal(draft.form.maxAttendees, '200');
  assert.equal(
    detectFieldsNeedingInput(draft.form, { vagueTimeHint: draft.vagueTimeHint }).some((f) => f.key === 'maxAttendees'),
    false
  );
  assert.equal(
    buildConstraintsForType('EVENT_DRAFT', fillHeadcountFromBrief({}, 'khoảng 200 người')).maxAttendees,
    200
  );
});

test('AI page preview shows the category by its Vietnamese name', () => {
  const preview = buildCopilotPreview(
    {
      id: 'g-cat',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: { title: 'Ngày hội', description: 'Mô tả', category: 'EDUCATION' },
      assumptions: [],
      missingFields: [],
      warnings: [],
    },
    { form: {} }
  );
  assert.equal(preview.fields.find((f) => f.key === 'category').displayValue, 'Giáo dục');
});

test('detectFieldsNeedingInput reports empty required fields with step numbers and hints for OFFLINE and ONLINE', () => {
  const offlineMissing = detectFieldsNeedingInput(
    {
      title: 'Workshop',
      description: '',
      eventFormat: 'OFFLINE',
      venue: '',
      city: 'TP.HCM',
      address: '',
      maxAttendees: '',
      startDate: '',
      endDate: '',
    },
    { vagueTimeHint: 'Chọn ngày ở bước 2' }
  );
  assert.deepEqual(
    offlineMissing.map((f) => ({ key: f.key, step: f.step })),
    [
      { key: 'description', step: 1 },
      { key: 'venue', step: 2 },
      { key: 'address', step: 2 },
      { key: 'maxAttendees', step: 2 },
      { key: 'startDate', step: 2 },
      { key: 'endDate', step: 2 },
    ]
  );
  assert.equal(offlineMissing.find((f) => f.key === 'startDate').hint, 'Chọn ngày ở bước 2');

  const onlineMissing = detectFieldsNeedingInput({
    title: 'Webinar',
    description: 'Chi tiết',
    eventFormat: 'ONLINE',
    venue: '',
    city: '',
    address: '',
    maxAttendees: '100',
    startDate: '2026-12-12T08:00',
    endDate: '2026-12-12T10:00',
  });
  assert.deepEqual(onlineMissing, []);
});

test('hydrateGenerationsFromIds discards cancelled StrictMode first run and applies second run results', async () => {
  const fixtureById = {
    'g-draft': { id: 'g-draft', type: 'EVENT_DRAFT', status: 'SUCCEEDED', artifact: { title: 'AI Summit' } },
    'g-banner': { id: 'g-banner', type: 'BANNER', status: 'SUCCEEDED', artifact: { images: [{ imageId: 'img-1', url: '/ai/organizer/generations/g-banner/images/img-1' }] } },
  };
  let hydratedKey = '';
  const urlKey = 'g-draft,g-banner';

  // Run 1 (StrictMode first mount): cancelled before async GET resolves
  let run1Cancelled = false;
  const run1Promise = hydrateGenerationsFromIds({
    ids: ['g-draft', 'g-banner'],
    fetchGeneration: async (id) => {
      await new Promise((r) => setTimeout(r, 10));
      return fixtureById[id];
    },
    isCancelled: () => run1Cancelled,
  });
  run1Cancelled = true;
  const run1Result = await run1Promise;
  assert.equal(run1Result, null);
  assert.equal(hydratedKey, '');

  // Run 2 (StrictMode remount): ref was NOT prematurely marked, so run 2 fetches and applies
  assert.notEqual(hydratedKey, urlKey);
  const run2Result = await hydrateGenerationsFromIds({
    ids: ['g-draft', 'g-banner'],
    fetchGeneration: async (id) => fixtureById[id],
    isCancelled: () => false,
  });
  assert.ok(run2Result);
  hydratedKey = urlKey;
  assert.equal(hydratedKey, urlKey);
  assert.equal(run2Result.EVENT_DRAFT.artifact.title, 'AI Summit');
  assert.equal(run2Result.BANNER.id, 'g-banner');
});

test('dedupeDisplayMessages merges exact case/space duplicates everywhere and qualified prefixes only for missingFields', () => {
  // Default mode (assumptions/warnings): only exact case/space-insensitive duplicates merged
  assert.deepEqual(
    dedupeDisplayMessages(['  Địa   điểm ', 'địa điểm', 'Địa điểm cụ thể', 'Địa chỉ', 'Địa chỉ email liên hệ']),
    ['Địa   điểm', 'Địa điểm cụ thể', 'Địa chỉ', 'Địa chỉ email liên hệ']
  );

  // missingFields mode: merges qualified prefix ("Địa điểm" -> "Địa điểm cụ thể"), keeps distinct meanings ("Địa chỉ" vs "Địa chỉ email liên hệ")
  assert.deepEqual(
    dedupeDisplayMessages(
      ['Địa điểm', 'Địa điểm cụ thể', 'Địa chỉ', 'Địa chỉ email liên hệ', 'địa điểm'],
      { mergeQualifiedPrefix: true }
    ),
    ['Địa điểm cụ thể', 'Địa chỉ', 'Địa chỉ email liên hệ']
  );
});

test('AI create snapshot expires after 24 h and expired entries are pruned on write', () => {
  const store = new Map();
  const fakeStorage = {
    get length() { return store.size; },
    key: (i) => Array.from(store.keys())[i] ?? null,
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const t0 = 1_800_000_000_000;
  const day = 24 * 60 * 60 * 1000;

  writeAiCreateSnapshot('g-old', { formInputs: { eventFormat: 'ONLINE' } }, fakeStorage, t0);
  store.set('other:key', 'kept');
  store.set(`${AI_CREATE_SNAPSHOT_PREFIX}corrupt`, '{not json');
  assert.equal(readAiCreateSnapshot('g-old', fakeStorage, t0 + day).formInputs.eventFormat, 'ONLINE');

  writeAiCreateSnapshot('g-new', { formInputs: { maxAttendees: '50' } }, fakeStorage, t0 + day + 1);
  assert.equal(store.has(`${AI_CREATE_SNAPSHOT_PREFIX}g-old`), false);
  assert.equal(store.has(`${AI_CREATE_SNAPSHOT_PREFIX}corrupt`), false);
  assert.equal(store.get('other:key'), 'kept');
  assert.equal(readAiCreateSnapshot('g-new', fakeStorage, t0 + day + 1).formInputs.maxAttendees, '50');

  assert.equal(readAiCreateSnapshot('g-new', fakeStorage, t0 + 2 * day + 2), null);
  assert.equal(store.has(`${AI_CREATE_SNAPSHOT_PREFIX}g-new`), false);
});

test('AI create sessionStorage snapshot round-trips, handles missing/corrupt/throwing storage, and restores selections on reload', () => {
  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  // Round trip
  const ok = writeAiCreateSnapshot(
    'g-draft,g-chk',
    {
      brief: 'Webinar thiết kế trực tuyến',
      formInputs: { eventFormat: 'ONLINE', onlinePlatform: 'ZOOM', maxAttendees: '250' },
      bannerImagePrompt: 'Tông xanh tối giản',
      deselectedFieldKeys: new Set(['description']),
      deselectedItemsByType: { SCHEDULE: new Set(), TIMELINE: new Set(), CHECKLIST: new Set(['c2']) },
      selectedBannerImageId: 'img-2',
    },
    fakeStorage
  );
  assert.equal(ok, true);

  const loaded = readAiCreateSnapshot('g-draft,g-chk', fakeStorage);
  assert.equal(loaded.brief, 'Webinar thiết kế trực tuyến');
  assert.equal(loaded.formInputs.eventFormat, 'ONLINE');
  assert.equal(loaded.formInputs.maxAttendees, '250');
  assert.equal(loaded.bannerImagePrompt, 'Tông xanh tối giản');
  assert.deepEqual(loaded.deselectedFieldKeys, ['description']);
  assert.deepEqual(loaded.deselectedItemsByType.CHECKLIST, ['c2']);
  assert.equal(loaded.selectedBannerImageId, 'img-2');

  // Rebuilding handoff draft from snapshot preserves ONLINE format, maxAttendees, and deselections
  const generationsByType = {
    EVENT_DRAFT: {
      id: 'g-draft',
      type: 'EVENT_DRAFT',
      status: 'SUCCEEDED',
      artifact: { title: 'Webinar Thiết Kế', description: 'Mô tả bị bỏ chọn' },
      assumptions: [],
      missingFields: [],
      warnings: [],
    },
    CHECKLIST: {
      id: 'g-chk',
      type: 'CHECKLIST',
      status: 'SUCCEEDED',
      artifact: {
        items: [
          { clientItemId: 'c1', title: 'Gửi link Zoom' },
          { clientItemId: 'c2', title: 'Mục bị bỏ chọn' },
        ],
      },
      assumptions: [],
      missingFields: [],
      warnings: [],
    },
  };
  const { selectedFieldKeys, selectedItemIdsByType } = resolveSelectionsFromSnapshot(
    generationsByType,
    loaded,
    loaded.formInputs
  );
  const rebuilt = buildAiHandoffDraft({
    baseForm: loaded.formInputs,
    generationsByType,
    selectedFieldKeys,
    selectedItemIdsByType,
    brief: loaded.brief,
  });
  assert.equal(rebuilt.form.eventFormat, 'ONLINE');
  assert.equal(rebuilt.form.maxAttendees, '250');
  assert.equal(rebuilt.form.title, 'Webinar Thiết Kế');
  assert.equal(rebuilt.form.description, ''); // stayed deselected
  assert.deepEqual(
    rebuilt.checklistItems.map((c) => c.clientItemId),
    ['c1']
  );

  // Missing key returns null
  assert.equal(readAiCreateSnapshot('unknown-id', fakeStorage), null);

  // Corrupt JSON returns null
  fakeStorage.setItem('prestige:aiCreateDraft:corrupt-id', '{not-json');
  assert.equal(readAiCreateSnapshot('corrupt-id', fakeStorage), null);

  // Throwing storage never throws
  const brokenStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(writeAiCreateSnapshot('g1', { brief: 'x' }, brokenStorage), false);
  assert.equal(readAiCreateSnapshot('g1', brokenStorage), null);
});
