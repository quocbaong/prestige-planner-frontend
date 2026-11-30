import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COPILOT_FORM_TYPES,
  GENERIC_MISSING_MESSAGE,
  computeFormRevision,
  buildConstraintsForType,
  buildCopilotPreview,
  buildFormFacts,
  detectFormDiff,
  applyCopilotPreview,
  formatAssumption,
  formatCopilotWarning,
  formatMissingField,
  isTechnicalString,
  rebaseBaselineAfterApply,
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
