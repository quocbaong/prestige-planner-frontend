import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reconcileChecklistItem,
  removeChecklistItem,
  rollbackChecklistItemToggle,
  sortChecklistItems,
  toggleChecklistItemOptimistic,
  upsertChecklistItem,
} from './checklistState.js';

test('toggleChecklistItemOptimistic flips completed without mutating original array', () => {
  const initial = [
    { id: '1', title: 'Test mic', completed: false, sortOrder: 1 },
    { id: '2', title: 'VIP gifts', completed: true, sortOrder: 2 },
  ];

  const result = toggleChecklistItemOptimistic(initial, '1');

  assert.equal(result.found, true);
  assert.equal(result.previousCompleted, false);
  assert.equal(result.nextCompleted, true);
  assert.equal(result.items[0].completed, true);
  assert.equal(result.items[1].completed, true);
  assert.equal(initial[0].completed, false);
});

test('toggleChecklistItemOptimistic returns found=false for unknown id', () => {
  const initial = [{ id: '1', title: 'Test mic', completed: false, sortOrder: 1 }];

  const result = toggleChecklistItemOptimistic(initial, 'missing');

  assert.equal(result.found, false);
  assert.equal(result.previousCompleted, null);
  assert.equal(result.nextCompleted, null);
  assert.deepEqual(result.items, initial);
});

test('rollbackChecklistItemToggle restores previousCompleted while preserving concurrent updates', () => {
  const initial = [
    { id: '1', title: 'Test mic', completed: false, sortOrder: 1 },
    { id: '2', title: 'VIP gifts', completed: true, sortOrder: 2 },
  ];

  const optimistic = toggleChecklistItemOptimistic(initial, '1');
  const withConcurrentAdd = upsertChecklistItem(optimistic.items, {
    id: '3',
    title: 'Stage banner',
    completed: false,
    sortOrder: 3,
  });

  const rolledBack = rollbackChecklistItemToggle(
    withConcurrentAdd,
    '1',
    optimistic.previousCompleted
  );

  assert.equal(rolledBack.length, 3);
  assert.equal(rolledBack.find((i) => i.id === '1').completed, false);
  assert.equal(rolledBack.find((i) => i.id === '3').title, 'Stage banner');
});

test('reconcileChecklistItem replaces item with server response', () => {
  const items = [
    { id: '1', title: 'Test mic', completed: true, sortOrder: 1, updatedAt: null },
  ];
  const serverItem = {
    id: '1',
    title: 'Test mic',
    completed: true,
    sortOrder: 1,
    updatedAt: '2026-11-30T10:00:00Z',
  };

  const reconciled = reconcileChecklistItem(items, serverItem);

  assert.deepEqual(reconciled, [serverItem]);
});

test('upsertChecklistItem appends new items, deduplicates replays, and sorts by sortOrder', () => {
  const items = [
    { id: '2', title: 'Second', completed: false, sortOrder: 2 },
  ];

  const added = upsertChecklistItem(items, {
    id: '1',
    title: 'First',
    completed: false,
    sortOrder: 1,
  });
  assert.deepEqual(added.map((i) => i.id), ['1', '2']);

  const replayed = upsertChecklistItem(added, {
    id: '1',
    title: 'First',
    completed: false,
    sortOrder: 1,
  });
  assert.equal(replayed.length, 2);
});

test('removeChecklistItem removes target item without mutating input', () => {
  const items = [
    { id: '1', title: 'First', completed: false, sortOrder: 1 },
    { id: '2', title: 'Second', completed: true, sortOrder: 2 },
  ];

  const next = removeChecklistItem(items, '1');

  assert.deepEqual(next.map((i) => i.id), ['2']);
  assert.equal(items.length, 2);
});

test('sortChecklistItems orders by sortOrder then createdAt', () => {
  const sorted = sortChecklistItems([
    { id: 'b', sortOrder: 2, createdAt: '2026-11-30T09:00:00Z' },
    { id: 'c', sortOrder: 1, createdAt: '2026-11-30T10:00:00Z' },
    { id: 'a', sortOrder: 1, createdAt: '2026-11-30T08:00:00Z' },
  ]);

  assert.deepEqual(sorted.map((i) => i.id), ['a', 'c', 'b']);
});
