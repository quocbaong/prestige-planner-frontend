import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * 'Prestige Planner AI' entry pinned at the top of the Chat conversation list.
 * Presentational only: ChatPage decides visibility (ATTENDEE/ORGANIZER, aiChat capability, build flag)
 * and what selecting it shows. It is never rendered as a locked item when AI is off.
 */
export function AiChatTabEntry({ active = false, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`group relative w-full flex items-center gap-2.5 rounded-xl p-2.5 text-left cursor-pointer transition-all border ${
        active
          ? 'bg-blue-50/90 border-[#0066ff]/40 shadow-xs dark:bg-blue-950/40 dark:border-blue-700/60'
          : 'bg-slate-50/70 border-slate-200/60 hover:bg-blue-50/50 hover:border-blue-200 text-slate-700 dark:bg-slate-800/50 dark:border-slate-700/60 dark:text-slate-200 dark:hover:bg-slate-800'
      }`}
    >
      {active && (
        <span className="absolute left-0 top-2 bottom-2 w-1 bg-[#0066ff] rounded-r-full" />
      )}
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-xs"
        aria-hidden="true"
      >
        <Sparkles className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
            Prestige Planner AI
          </span>
          <span className="rounded-full px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wide bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
            AI
          </span>
        </span>
        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Trợ lý ảo hỗ trợ thông tin sự kiện
        </span>
      </span>
    </button>
  );
}

export default AiChatTabEntry;
