import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, FileEdit, Sparkles } from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { shouldShowCopilotEntry } from '@/components/ai/copilotEntry.js';

/**
 * Shared "Tạo sự kiện mới" trigger with an inline popover menu ("Tạo thủ công" / "Tạo bằng AI").
 * When AI / copilot is disabled, acts as a direct button to /organizer/events/create with no menu.
 */
export default function CreateEventMenu({
  label = 'Tạo sự kiện mới',
  className = '',
  icon = null,
  align = 'right',
}) {
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const aiBuildEnabled = isAiBuildEnabled(import.meta.env);
  const { loading: capabilitiesLoading, states } = useAiCapabilities();
  const aiAvailable =
    aiBuildEnabled &&
    !capabilitiesLoading &&
    shouldShowCopilotEntry(user?.role || 'ORGANIZER', states);

  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const firstItemRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    firstItemRef.current?.focus();

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleTriggerClick = () => {
    if (!aiAvailable) {
      navigate('/organizer/events/create');
      return;
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (path) => {
    setOpen(false);
    navigate(path);
  };

  const popoverAlignClass =
    align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0 sm:left-auto sm:right-0';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        aria-haspopup={aiAvailable ? 'menu' : undefined}
        aria-expanded={aiAvailable ? open : undefined}
        className={className}
      >
        {icon}
        <span>{label}</span>
        {aiAvailable && (
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        )}
      </button>

      {aiAvailable && open && (
        <div
          role="menu"
          aria-label="Chọn cách tạo sự kiện"
          className={`absolute top-full mt-2 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 text-left ${popoverAlignClass}`}
        >
          <button
            ref={firstItemRef}
            type="button"
            role="menuitem"
            onClick={() => handleSelect('/organizer/events/create')}
            className="w-full flex items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition cursor-pointer"
          >
            <span className="mt-0.5 w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <FileEdit className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold text-slate-900">Tạo thủ công</span>
              <span className="block text-[11px] text-slate-500 leading-snug">
                Tự điền thông tin, lịch trình và ảnh bìa theo từng bước.
              </span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('/organizer/events/create/ai')}
            className="w-full flex items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-indigo-50/70 focus:bg-indigo-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition cursor-pointer"
          >
            <span className="mt-0.5 w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-900">Tạo bằng AI</span>
                <span className="px-1.5 py-0.2 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700">
                  AI
                </span>
              </span>
              <span className="block text-[11px] text-slate-500 leading-snug">
                Nhập mô tả ngắn để AI gợi ý bản nháp, lịch trình và banner.
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
