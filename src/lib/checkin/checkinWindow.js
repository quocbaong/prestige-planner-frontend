const pad2 = (value) => String(value).padStart(2, '0');

export function formatTimeHHmm(input) {
  if (!input) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function windowFor(event, policy) {
  if (!event?.startDate || !policy) return null;
  const startMs = new Date(event.startDate).getTime();
  if (Number.isNaN(startMs)) return null;

  const opensBeforeMinutes = Number(policy.opensBeforeMinutes);
  const closesAfterStartMinutes = Number(policy.closesAfterStartMinutes);
  if (!Number.isFinite(opensBeforeMinutes) || !Number.isFinite(closesAfterStartMinutes)) {
    return null;
  }

  return {
    opensAt: new Date(startMs - opensBeforeMinutes * 60_000),
    closesAt: new Date(startMs + closesAfterStartMinutes * 60_000),
  };
}

export function label(event, policy, now = new Date()) {
  const win = windowFor(event, policy);
  if (!win) return 'Đã đóng';

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (Number.isNaN(nowMs)) return 'Đã đóng';

  if (nowMs < win.opensAt.getTime()) {
    return `Mở lúc ${formatTimeHHmm(win.opensAt)}`;
  }
  if (nowMs > win.closesAt.getTime()) {
    return 'Đã đóng';
  }
  return 'Đang mở check-in';
}

export function isEligibleEvent(event) {
  return Boolean(event) && event.isOnline !== true && event.status !== 'CANCELLED';
}

export function filterEligibleEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.filter(isEligibleEvent);
}

export function isCheckinOpen(event, policy, now = new Date()) {
  return isEligibleEvent(event) && label(event, policy, now) === 'Đang mở check-in';
}
