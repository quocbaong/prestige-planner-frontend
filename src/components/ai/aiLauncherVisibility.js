/**
 * Floating AI launcher: who sees it, and the seam other pages use to open it.
 * Pure (no React) so it is unit-tested with node --test.
 */

/**
 * The launcher is for a signed-in ATTENDEE only, with both the build flag and the aiChat capability on.
 * It is hidden on the Attendee Chat page, which already has the full 'Prestige Planner AI' tab.
 * Guests, Organizer, Vendor and Admin never see it; hidden means not rendered, never a disabled button.
 */
export function shouldShowAiLauncher({ user, pathname, aiChatEnabled, buildEnabled } = {}) {
  if (!user || user.role !== 'ATTENDEE') return false;
  if (aiChatEnabled !== true || buildEnabled !== true) return false;
  return !String(pathname || '').startsWith('/attendee/chat');
}

/**
 * The event context opened from an Event page ('Hỏi AI về sự kiện') lives only on that page: once the
 * user navigates anywhere else the popup goes back to the general conversation (and 'Mới' then starts a
 * general one). Same page with another query/hash keeps it.
 */
export function keepsEventContext(eventPath, pathname) {
  return Boolean(eventPath) && String(pathname || '') === eventPath;
}

/**
 * Opens the AI popup from anywhere (e.g. a future 'Hỏi AI về sự kiện' button) without prop drilling.
 * The launcher subscribes; with no launcher mounted (hidden) the call is a no-op.
 */
const listeners = new Set();

export function openAiPopup(options = {}) {
  const eventId = options?.eventId != null && options.eventId !== '' ? String(options.eventId) : null;
  for (const listener of [...listeners]) listener({ eventId });
}

export function onOpenAiPopup(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
