import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { AiConversationPanel } from './AiConversationPanel.jsx';
import { shouldShowAiLauncher, onOpenAiPopup, keepsEventContext } from './aiLauncherVisibility.js';

// Below every modal/overlay in the app (they start at z-40) and toasts; above page content.
const LAYER = 'z-30';

/**
 * Height of the on-screen keyboard (or any bottom browser UI) covering the layout viewport, so the popup's
 * composer can stay above it. Read from visualViewport, which works on iOS Safari and Android Chrome alike.
 */
function useBottomInset(active) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!active || !vv) return undefined;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [active]);
  return inset;
}

/**
 * The popup. Same AiConversationPanel and useAiConversation as the Chat tab, so with no event context both
 * open the same newest OPEN AI conversation. Kept mounted (hidden) after first open so the draft survives.
 */
function AiChatPopup({ open, eventId, onClose, avoidDemoStrip, bottomInset }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    (dialog?.querySelector('textarea:not([disabled])') || dialog)?.focus();
  }, [open]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="false"
      aria-label="Prestige Planner AI"
      tabIndex={-1}
      hidden={!open}
      onKeyDown={handleKeyDown}
      style={{
        '--ai-safe-b': `max(0.5rem, env(safe-area-inset-bottom), ${bottomInset}px)`,
        '--ai-safe-r': 'max(1.75rem, env(safe-area-inset-right))',
      }}
      // The page header is sticky above this layer (z-[100]), so the popup has a FIXED height (550px, never
      // sized by its messages) capped to the space below the header: only a short window makes it shorter.
      className={`fixed ${LAYER} flex flex-col outline-none
        bottom-[var(--ai-safe-b)] left-2 max-h-[calc(100dvh-var(--ai-safe-b)-var(--topbar-height)-0.5rem)] h-[min(85dvh,640px)]
        ${avoidDemoStrip ? 'right-20' : 'right-2'}
        sm:left-auto sm:h-[550px] sm:bottom-[calc(var(--ai-safe-b)+5.5rem)]
        sm:max-h-[calc(100dvh-var(--ai-safe-b)-5.5rem-var(--topbar-height)-0.75rem)]
        ${avoidDemoStrip ? 'sm:right-24 md:right-28' : 'sm:right-[var(--ai-safe-r)]'}`}
    >
      <AiConversationPanel
        key={eventId || 'general'}
        eventId={eventId}
        variant="popup"
        onClose={onClose}
        className="max-sm:w-full max-sm:h-full max-sm:max-h-none min-h-0 flex-1 sm:h-auto sm:max-h-none"
      />
    </div>
  );
}

/**
 * Floating 'Prestige Planner AI' button, bottom-right on every route, for a signed-in ATTENDEE only.
 * Renders nothing when hidden (never a disabled button).
 */
export function AiChatLauncher() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const capabilities = useAiCapabilities();
  const visible = shouldShowAiLauncher({
    user,
    pathname,
    aiChatEnabled: capabilities.states?.aiChat?.enabled === true,
    buildEnabled: isAiBuildEnabled(import.meta.env),
  });

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [eventId, setEventId] = useState(null);
  const [eventPath, setEventPath] = useState(null);
  const buttonRef = useRef(null);
  const wasOpenRef = useRef(false);
  const bottomInset = useBottomInset(visible && open);

  // Return focus to the launcher once it is visible again (on narrow screens it is hidden while open).
  useEffect(() => {
    if (wasOpenRef.current && !open) buttonRef.current?.focus();
    wasOpenRef.current = open;
  }, [open]);

  const close = useCallback(() => setOpen(false), []);

  const toggle = () => {
    setMounted(true);
    setOpen((value) => !value);
  };

  useEffect(
    () =>
      onOpenAiPopup(({ eventId: nextEventId }) => {
        setEventId(nextEventId);
        // Read at call time: this listener is registered once, so the render's pathname would be stale.
        setEventPath(nextEventId ? window.location.pathname : null);
        setMounted(true);
        setOpen(true);
      }),
    []
  );

  if (!visible) return null;

  // Off the Event page the popup shows the general conversation (it re-keys on eventId).
  const activeEventId = keepsEventContext(eventPath, pathname) ? eventId : null;

  // StickyDemoButton sits on the right edge, mid-height, on the landing page only: keep that strip free.
  const avoidDemoStrip = pathname === '/';

  return (
    <>
      {mounted && (
        <AiChatPopup
          open={open}
          eventId={activeEventId}
          onClose={close}
          avoidDemoStrip={avoidDemoStrip}
          bottomInset={bottomInset}
        />
      )}
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={open ? 'Đóng Prestige Planner AI' : 'Mở Prestige Planner AI'}
        aria-expanded={open}
        style={{
          bottom: 'max(1.75rem, env(safe-area-inset-bottom))',
          right: 'max(1.75rem, env(safe-area-inset-right))',
        }}
        className={`fixed ${LAYER} flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-xl shadow-blue-500/30 transition hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${
          open ? 'max-sm:hidden' : ''
        }`}
      >
        {open ? <X className="h-6 w-6" aria-hidden="true" /> : <Sparkles className="h-6 w-6" aria-hidden="true" />}
      </button>
    </>
  );
}

export default AiChatLauncher;
