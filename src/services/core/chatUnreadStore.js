// One polling lifecycle per signed-in user, shared by all mounted badges.
export function createChatUnreadStore({ fetchCount, events, timers = globalThis }) {
  const entries = new Map();

  const getSnapshot = (userId) => entries.get(userId)?.count ?? 0;

  const subscribe = (userId, listener) => {
    if (!userId) return () => {};
    let entry = entries.get(userId);
    if (!entry) {
      entry = { count: 0, listeners: new Set(), active: true, pending: false, dirty: false };
      entries.set(userId, entry);
      const refresh = async () => {
        if (!entry.active || entry.pending) return;
        entry.pending = true;
        try {
          const count = await fetchCount();
          if (entry.active) {
            entry.count = count;
            entry.listeners.forEach((notify) => notify());
          }
        } catch {
          // Keep the last known count; the next poll or event retries.
        } finally {
          entry.pending = false;
          if (entry.active && entry.dirty) {
            entry.dirty = false;
            void refresh();
          }
        }
      };
      entry.onUnreadChanged = () => {
        if (entry.pending) entry.dirty = true;
        else void refresh();
      };
      entry.initialTimer = timers.setTimeout(refresh, 0);
      entry.interval = timers.setInterval(refresh, 30000);
      events.addEventListener('chat:unread-updated', entry.onUnreadChanged);
    }
    entry.listeners.add(listener);
    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size === 0) {
        entry.active = false;
        timers.clearTimeout(entry.initialTimer);
        timers.clearInterval(entry.interval);
        events.removeEventListener('chat:unread-updated', entry.onUnreadChanged);
        entries.delete(userId);
      }
    };
  };

  return { getSnapshot, subscribe };
}
