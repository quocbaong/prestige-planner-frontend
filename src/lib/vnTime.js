// Event times are Vietnam wall-clock times, whatever timezone the browser is in.
// Vietnam has no daylight saving time, so its offset is always +07:00.
export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const WALL_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/;
const pad2 = (n) => String(n).padStart(2, '0');

/** Epoch ms of a datetime-local value read as Vietnam time; other strings parse as written. */
export function vnWallTimeToMs(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  const wall = trimmed.match(WALL_TIME);
  const ms = wall
    ? Date.parse(`${wall[1]}T${wall[2]}:${wall[3] || '00'}+07:00`)
    : Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
}

export function vnWallTimeToIso(value) {
  const ms = vnWallTimeToMs(value);
  return ms === null ? undefined : new Date(ms).toISOString();
}

/** Vietnam calendar parts of an instant (ISO string, Date or ms). */
export function vnParts(value) {
  const ms = typeof value === 'string' ? vnWallTimeToMs(value) : new Date(value).getTime();
  if (ms === null || Number.isNaN(ms)) return null;
  const d = new Date(ms + VN_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: pad2(d.getUTCMonth() + 1),
    day: pad2(d.getUTCDate()),
    hour: pad2(d.getUTCHours()),
    minute: pad2(d.getUTCMinutes()),
  };
}

/** `YYYY-MM-DDTHH:mm` in Vietnam time, for datetime-local inputs. */
export function toVnWallTime(value) {
  const p = vnParts(value);
  return p ? `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` : '';
}

/** Today's date in Vietnam as `YYYY-MM-DD`. */
export function vnToday(now = Date.now()) {
  const p = vnParts(now);
  return `${p.year}-${p.month}-${p.day}`;
}
