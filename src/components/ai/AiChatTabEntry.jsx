import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { shouldShowCopilotEntry } from './copilotEntry.js';

/**
 * 'Prestige Planner AI' entry pinned at the top of the Chat conversation list.
 * ChatPage decides visibility (ATTENDEE/ORGANIZER, aiChat capability, build flag)
 * and what selecting it shows. It is never rendered as a locked item when AI is off.
 * For ORGANIZER with copilot enabled, also renders a clear entry button to open Event Copilot.
 */
export function AiChatTabEntry({ active = false, onSelect, role, capabilities }) {
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const aiCapabilities = useAiCapabilities();

  const effectiveRole = role ?? user?.role;
  const effectiveCapabilities = capabilities ?? aiCapabilities?.states;
  const showCopilot =
    isAiBuildEnabled(import.meta.env) &&
    shouldShowCopilotEntry(effectiveRole, effectiveCapabilities);

  const mainButton = (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`group relative w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left cursor-pointer transition-all border ${
        active
          ? 'bg-blue-50/80 border-blue-100 dark:bg-blue-950/40 dark:border-blue-900/40 shadow-2xs'
          : 'bg-slate-50/70 border-slate-200/60 hover:bg-slate-100/80 text-slate-700 dark:bg-slate-800/50 dark:border-slate-700/60 dark:text-slate-200 dark:hover:bg-slate-800'
      }`}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-xs"
        aria-hidden="true"
      >
        <Sparkles className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
            Prestige Planner AI
          </span>
          <span className="rounded-md px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wide bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
            AI
          </span>
        </span>
        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Trợ lý ảo hỗ trợ thông tin sự kiện
        </span>
      </span>
    </button>
  );

  if (!showCopilot) {
    return mainButton;
  }

  return (
    <div className="space-y-1.5">
      {mainButton}
      <button
        type="button"
        onClick={() => navigate('/organizer/events/create/ai')}
        className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100/80 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50 transition cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Mở Copilot tạo sự kiện</span>
      </button>
    </div>
  );
}

export default AiChatTabEntry;
