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
      className={`w-full flex items-center gap-3 rounded-2xl p-2.5 text-left cursor-pointer transition ${
        active
          ? 'bg-[#0066ff] text-white shadow-md shadow-blue-500/25'
          : 'bg-blue-50/70 text-slate-700 hover:bg-blue-50 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800'
      }`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          active ? 'bg-white/20 text-white' : 'bg-gradient-to-tr from-blue-600 to-indigo-600 text-white'
        }`}
        aria-hidden="true"
      >
        <Sparkles className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold">Prestige Planner AI</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              active ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
            }`}
          >
            AI
          </span>
        </span>
        <span className={`block truncate text-xs ${active ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
          Trợ lý ảo trả lời câu hỏi về sự kiện
        </span>
      </span>
    </button>
  );
}

export default AiChatTabEntry;
