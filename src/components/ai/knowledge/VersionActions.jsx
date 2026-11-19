import React from 'react';
import {
  Send,
  CheckCircle,
  Ban,
  RefreshCw,
  Trash2,
  FilePlus2,
  ClipboardCheck,
} from 'lucide-react';
import { getAllowedVersionActions } from './knowledgeState.js';

export function VersionActions({
  document,
  busyAction = null,
  allowReview = true,
  onSubmitForReview,
  onActivate,
  onWithdraw,
  onDelete,
  onReindex,
  onOpenNewVersion,
  onOpenReview,
}) {
  const actions = getAllowedVersionActions(document);
  const isBusy = Boolean(busyAction);

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Thao tác phiên bản">
      <button
        type="button"
        disabled={!actions.canSubmit || isBusy}
        onClick={onSubmitForReview}
        title={
          actions.canSubmit
            ? 'Gửi phiên bản nháp đi duyệt'
            : 'Chỉ gửi duyệt được khi phiên bản ở trạng thái Bản nháp (DRAFT)'
        }
        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <Send className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{busyAction === 'submit' ? 'Đang gửi...' : 'Gửi duyệt'}</span>
      </button>

      {allowReview && actions.canReview && (
        <button
          type="button"
          disabled={isBusy}
          onClick={onOpenReview}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Xem &amp; Duyệt</span>
        </button>
      )}

      <button
        type="button"
        disabled={!actions.canActivate || isBusy}
        onClick={onActivate}
        title={
          actions.canActivate
            ? 'Kích hoạt phiên bản này cho RAG'
            : 'Chỉ kích hoạt được khi Đã duyệt (APPROVED), Chỉ mục Sẵn sàng (READY) và chưa kích hoạt'
        }
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{busyAction === 'activate' ? 'Đang kích hoạt...' : 'Kích hoạt'}</span>
      </button>

      <button
        type="button"
        disabled={!actions.canReindex || isBusy}
        onClick={onReindex}
        title={
          actions.canReindex
            ? 'Tạo tác vụ lập lại chỉ mục (reindex)'
            : 'Chỉ lập lại chỉ mục khi Đã duyệt (APPROVED) và không có tác vụ đang chạy'
        }
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${busyAction === 'reindex' ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{busyAction === 'reindex' ? 'Đang gửi reindex...' : 'Lập lại chỉ mục'}</span>
      </button>

      <button
        type="button"
        disabled={!actions.canCreateNewVersion || isBusy}
        onClick={onOpenNewVersion}
        title={
          actions.canCreateNewVersion
            ? 'Tạo phiên bản nháp mới từ phiên bản hiện tại'
            : 'Phiên bản Đã duyệt/Chờ duyệt/Đã thu hồi không thể chỉnh sửa; chỉ tạo phiên bản mới từ DRAFT hoặc REJECTED'
        }
        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Tạo phiên bản mới</span>
      </button>

      <button
        type="button"
        disabled={!actions.canWithdraw || isBusy}
        onClick={onWithdraw}
        title={
          actions.canWithdraw
            ? 'Thu hồi phiên bản đã duyệt (ngừng truy xuất ngay)'
            : 'Chỉ thu hồi được khi phiên bản đang ở trạng thái Đã duyệt (APPROVED)'
        }
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{busyAction === 'withdraw' ? 'Đang thu hồi...' : 'Thu hồi'}</span>
      </button>

      <button
        type="button"
        disabled={!actions.canDelete || isBusy}
        onClick={onDelete}
        title="Xóa tài liệu và thu hồi truy xuất ngay"
        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{busyAction === 'delete' ? 'Đang xóa...' : 'Xóa tài liệu'}</span>
      </button>
    </div>
  );
}

export default VersionActions;
