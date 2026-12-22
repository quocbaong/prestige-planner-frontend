const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function restoreSets(saved, now = Date.now()) {
  const versions = [];
  for (const item of Array.isArray(saved?.versions) ? saved.versions : []) {
    if (!UUID.test(item?.id) || Date.parse(item.expiresAt) <= now ||
        !Number.isFinite(Date.parse(item.expiresAt)) || versions.some(v => v.id === item.id)) continue;
    versions.push({ id: item.id, expiresAt: item.expiresAt, dismissed: !!item.dismissed });
  }
  const contains = id => versions.some(v => v.id === id);
  return {
    versions,
    active: contains(saved?.active) ? saved.active : versions.at(-1)?.id || '',
    selected: contains(saved?.selected) ? saved.selected : '',
    background: UUID.test(saved?.background?.id) ? {
      id: saved.background.id, expiresAt: saved.background.expiresAt,
    } : null,
  };
}

export function appendSet(state, generation) {
  if (generation?.type !== 'BANNER' || generation.status !== 'SUCCEEDED' ||
      !generation.artifact?.images?.length || state.versions.some(v => v.id === generation.id)) return state;
  const parent = generation.artifact.improvedFrom;
  const versions = state.versions.map(v => v.id === parent ? { ...v, dismissed: true } : v);
  return { ...state, active: generation.id, versions: [...versions, {
    id: generation.id, expiresAt: generation.expiresAt, dismissed: !!parent,
  }] };
}

export function backgroundError(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) return 'Hãy chọn ảnh JPG, PNG hoặc WebP.';
  if (!file.size || file.size > 10 * 1024 * 1024) return 'Ảnh phải có dung lượng từ 1 byte đến 10 MB.';
  return '';
}
