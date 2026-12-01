export function sortChecklistItems(items) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const orderA = typeof a?.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b?.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;

    const createdA = a?.createdAt ? Date.parse(a.createdAt) : 0;
    const createdB = b?.createdAt ? Date.parse(b.createdAt) : 0;
    if (!Number.isNaN(createdA) && !Number.isNaN(createdB) && createdA !== createdB) {
      return createdA - createdB;
    }
    return 0;
  });
}

export function toggleChecklistItemOptimistic(items, id) {
  const list = Array.isArray(items) ? items : [];
  const target = list.find((item) => String(item?.id) === String(id));
  if (!target) {
    return {
      items: list,
      found: false,
      previousCompleted: null,
      nextCompleted: null,
    };
  }

  const previousCompleted = Boolean(target.completed);
  const nextCompleted = !previousCompleted;
  const nextItems = list.map((item) =>
    String(item?.id) === String(id) ? { ...item, completed: nextCompleted } : item
  );

  return {
    items: nextItems,
    found: true,
    previousCompleted,
    nextCompleted,
  };
}

export function rollbackChecklistItemToggle(items, id, previousCompleted) {
  const list = Array.isArray(items) ? items : [];
  return list.map((item) =>
    String(item?.id) === String(id) ? { ...item, completed: Boolean(previousCompleted) } : item
  );
}

export function reconcileChecklistItem(items, updatedItem) {
  const list = Array.isArray(items) ? items : [];
  if (!updatedItem || updatedItem.id == null) return list;
  return list.map((item) =>
    String(item?.id) === String(updatedItem.id) ? updatedItem : item
  );
}

export function upsertChecklistItem(items, newItem) {
  const list = Array.isArray(items) ? items : [];
  if (!newItem || newItem.id == null) return list;
  const exists = list.some((item) => String(item?.id) === String(newItem.id));
  const nextList = exists
    ? list.map((item) => (String(item?.id) === String(newItem.id) ? newItem : item))
    : [...list, newItem];
  return sortChecklistItems(nextList);
}

export function removeChecklistItem(items, id) {
  const list = Array.isArray(items) ? items : [];
  return list.filter((item) => String(item?.id) !== String(id));
}
