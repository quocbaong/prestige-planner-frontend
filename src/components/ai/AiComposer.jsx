import React, { useRef, useEffect } from 'react';
import { Send, Clock, Archive } from 'lucide-react';

export function AiComposer({
  draft = '',
  onChangeDraft,
  onSend,
  disabled = false,
  isTurnActive = false,
  isArchived = false,
  onNewConversation,
  className = '',
}) {
  const textareaRef = useRef(null);

  // Auto-resize textarea height as draft grows
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  if (isArchived) {
    return (
      <div
        className={`p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 ${className}`}
      >
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Archive className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
          <span>
            Cuộc trò chuyện này đã được lưu trữ (chỉ đọc). Bắt đầu cuộc trò chuyện mới để tiếp tục hỏi đáp.
          </span>
        </div>
        {onNewConversation && (
          <button
            type="button"
            onClick={onNewConversation}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer shrink-0 shadow-sm"
            aria-label="Bắt đầu cuộc trò chuyện mới"
          >
            Cuộc trò chuyện mới
          </button>
        )}
      </div>
    );
  }

  const trimmed = draft.trim();
  const isLengthValid = trimmed.length >= 1 && trimmed.length <= 4000;
  const canSend = !disabled && !isTurnActive && isLengthValid;
  const isOverLimit = draft.length > 4000;

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend && onSend) {
        onSend();
      }
    }
  };

  const handleSendClick = (e) => {
    e.preventDefault();
    if (canSend && onSend) {
      onSend();
    }
  };

  return (
    <div className={`p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 ${className}`}>
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 focus-within:border-blue-500 dark:focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition bg-slate-50/50 dark:bg-slate-800/50">
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => onChangeDraft && onChangeDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isTurnActive
              ? 'Đang chờ AI phản hồi... Bạn vẫn có thể soạn nội dung câu hỏi tiếp theo'
              : 'Nhập câu hỏi cho Prestige Planner AI... (Enter để gửi, Shift+Enter để xuống dòng)'
          }
          rows={2}
          className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-transparent outline-none resize-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed"
          aria-label="Soạn tin nhắn cho AI"
        />

        <div className="flex items-center justify-between px-3 pb-2 pt-1">
          <div className="flex items-center gap-2">
            {/* Character counter (no aria-live per user decision) */}
            <span
              className={`text-[11px] font-mono ${
                isOverLimit
                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
              aria-label={`Bộ đếm ký tự: ${draft.length} trên 4000`}
            >
              {draft.length}/4000
            </span>

            {isTurnActive && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-medium">
                <Clock className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                <span>Đang xử lý</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSendClick}
            disabled={!canSend}
            aria-label="Gửi tin nhắn"
            title="Gửi tin nhắn (Enter)"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              canSend
                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 border border-slate-200/60 dark:border-slate-700/60 cursor-not-allowed'
            }`}
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gửi</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default AiComposer;
