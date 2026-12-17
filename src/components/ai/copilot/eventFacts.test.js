import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiCopilotApi } from '../../../services/ai/aiCopilotApi.js';
import { prepareSaveSession } from '../../../services/organizer/draftSave.js';
import { briefAnswers, confirmedForm, scheduleIssue, ticketIssue, scheduleEdit, scheduleEntry } from './eventFacts.js';
import { buildAiHandoffDraft, buildConstraintsForType, mergeWave1Form, extractHeadcountFromBrief, reanchorAiScheduleItems, formatScheduleDayLabel } from './copilotPreview.js';

test('preview has no admission key, and missing date preserves both clocks', async () => {
  const api = createAiCopilotApi({
    get() {},
    async post(path, body, options) {
      assert.equal(path, '/ai/organizer/generations/preview');
      assert.equal(body.type, 'EVENT_DRAFT');
      assert.equal(options, undefined);
      return { data: { startDate: null, endDate: null, startClock: '18:00', endClock: '21:00' } };
    },
  });
  const answers = briefAnswers(await api.previewBrief('Gala 18h đến 21h', 'Asia/Ho_Chi_Minh'));
  assert.equal(answers.startDay, '');
  assert.ok(confirmedForm(answers, true).error);
  answers.eventFormat = 'OFFLINE';
  assert.ok(confirmedForm(answers, true).error);
  answers.startDay = '2030-05-20';
  const { form } = confirmedForm(answers, true, 0);
  assert.equal(form.endDate, '2030-05-20T21:00');
  assert.equal(form.startDate, '2030-05-20T18:00');
  assert.ok(confirmedForm({ ...answers, endClock: '01:00' }, true, 0).error);
  assert.ok(confirmedForm({ ...answers, endClock: '01:00', endDay: '2030-05-21' }, true, 0).form);
});

test('draft feeds schedule constraints, preview, editable ticket types and save requests', () => {
  const draft = { id: 'g1', type: 'EVENT_DRAFT', status: 'SUCCEEDED', artifact: {
    eventFormat: 'OFFLINE', venue: 'Hội trường A', city: 'TP.HCM', address: '12 Nguyễn Huệ',
    startDate: '2030-05-20T11:00:00Z', endDate: '2030-05-20T14:00:00Z',
    ticketTypes: [{ name: 'VIP', price: 300000, totalQuantity: 50, maxPerOrder: 2 },
      { name: 'Thường', price: null, totalQuantity: 100 }],
  } };
  const form = mergeWave1Form({}, draft);
  const constraints = buildConstraintsForType('SCHEDULE', form);
  assert.equal(constraints.startDate, '2030-05-20T11:00:00.000Z');
  assert.equal(constraints.endDate, '2030-05-20T14:00:00.000Z');
  const schedule = { id: 'g2', type: 'SCHEDULE', status: 'SUCCEEDED', artifact: { items: [
    { clientItemId: 'ok', title: 'Gala', startClock: '18:00', endClock: '21:00' },
    { clientItemId: 'bad', title: 'Sai giờ', startClock: '08:00', endClock: '09:00' },
  ] } };
  const data = buildAiHandoffDraft({ generationsByType: { EVENT_DRAFT: draft, SCHEDULE: schedule } });
  assert.equal(data.form.address, '12 Nguyễn Huệ');
  assert.equal(data.schedules.length, 1);
  assert.equal(scheduleIssue(data.schedules, data.form), '');
  assert.ok(scheduleIssue(data.schedules, { ...data.form, endDate: '2030-05-20T20:00' }));
  assert.ok(ticketIssue(data.ticketTypes));
  data.ticketTypes[1].price = 0;
  assert.equal(ticketIssue(data.ticketTypes), '');
  const saved = prepareSaveSession({ ...data, eventDateStr: '2030-05-20' });
  const tickets = saved.items.filter(t => t.kind === 'ticketType');
  assert.equal(tickets.length, 2);
  assert.equal(tickets[0].payload.maxPerOrder, 2);
  assert.equal(tickets[0].payload.price, 300000);
  assert.equal(tickets[1].payload.price, 0);
  assert.equal(saved.items.find(t => t.kind === 'schedule').payload.startTime, constraints.startDate);
});

test('a purchase limit is not the venue capacity', () => {
  const limit = 'Mỗi người được mua tối đa 2 vé.';
  assert.equal(extractHeadcountFromBrief(limit), null);
  assert.equal(extractHeadcountFromBrief(limit + ' Sức chứa 200 người.'), 200);
});

test('manual and AI tickets share the name and capacity checks', () => {
  const vip = { name: 'VIP', price: 150000, totalQuantity: 50, maxPerOrder: 3, fromAi: true };
  const other = { name: ' vip ', price: 100000, totalQuantity: 40 };
  assert.match(ticketIssue([vip, other], '100'), /trùng/);
  other.name = 'Thường';
  assert.match(ticketIssue([vip, other], '89'), /vượt sức chứa/);
  assert.equal(ticketIssue([vip, other], '90'), '');
});

test('manual schedule uses real dates, supports edits and validates changed event bounds', () => {
  const form = { startDate: '2030-12-28T19:30', endDate: '2030-12-29T01:00' };
  const item = scheduleEntry({ title: 'Gala', startTime: '19:30', endTime: '20:30' }, form);
  const night = scheduleEntry({ title: 'Kết thúc', day: '2030-12-29', startTime: '00:10', endTime: '00:50' }, form);
  assert.equal(formatScheduleDayLabel(item, [item], true), '28/12');
  assert.equal(formatScheduleDayLabel(item, [item, night]), '28/12');
  assert.equal(formatScheduleDayLabel(night, [item, night]), '29/12');
  assert.equal(scheduleIssue([item, night], form), '');
  const later = { ...form, startDate: '2030-12-28T20:00' };
  assert.ok(scheduleIssue([item], later));
  const edited = scheduleEntry({ ...scheduleEdit(item, later), startTime: '20:00' }, later);
  assert.equal(scheduleIssue([edited], later), '');
  assert.equal(edited.startTime, '2030-12-28T13:00:00.000Z');
  assert.ok(scheduleIssue([{ startTime: '19:30', endTime: '20:30' }], later));
});

test('reanchoring an overnight AI item keeps its end on the next day', () => {
  const [entry] = reanchorAiScheduleItems([{
    fromAi: true, startTime: '2030-05-20T22:00:00+07:00', endTime: '2030-05-21T00:00:00+07:00',
    startClock: '22:00', endClock: '00:00', dayOffset: 0,
  }], '2030-05-22T22:00');
  assert.equal(entry.endTime, '2030-05-22T17:00:00.000Z');
  assert.equal(scheduleIssue([entry], {startDate: '2030-05-22T22:00', endDate: '2030-05-23T01:00'}), '');
});
