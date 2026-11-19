/**
 * Pure helper for the EventDetailPage 'Hỏi AI về sự kiện' entry button.
 * Pure (no React) so it is unit-tested with node --test.
 *
 * References:
 * - Implementation Plan §8.1 (EventDetail entry)
 * - Business Spec §17 EventDetail -> Hỏi AI, BR-04, AC-07
 * - User decisions 13, 14
 */

export const AI_EVENT_ENTRY_STATES = Object.freeze({
  OPEN: 'open',
  LOGIN: 'login',
  HIDDEN: 'hidden',
});

/**
 * Decides the button state from { user, role, aiChatEnabled, buildEnabled }.
 *
 * - AI off (aiChatEnabled !== true or buildEnabled !== true): 'hidden' (never a locked button)
 * - Guest (!user): 'login' (navigate to /login with return to the event page; no conversation created)
 * - Signed-in ATTENDEE: 'open'
 * - ORGANIZER / VENDOR / ADMIN / any other role: 'hidden'
 */
export function getAiEventEntryState({ user, role, aiChatEnabled, buildEnabled } = {}) {
  if (aiChatEnabled !== true || buildEnabled !== true) {
    return AI_EVENT_ENTRY_STATES.HIDDEN;
  }

  if (!user) {
    return AI_EVENT_ENTRY_STATES.LOGIN;
  }

  const effectiveRole = role ?? user.role;
  if (effectiveRole === 'ATTENDEE') {
    return AI_EVENT_ENTRY_STATES.OPEN;
  }

  return AI_EVENT_ENTRY_STATES.HIDDEN;
}
