import React from 'react';
import {
  FileCheck2,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Building2,
  Clock,
} from 'lucide-react';
import {
  ENTITY_TYPE_LABELS,
  TARGET_ROLE_LABELS,
  UPGRADE_STATUS_META,
  formatDateTime,
  normalizeName,
} from './kycUtils';

const STATUS_TABS = [
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'APPROVING', label: 'Đang xử lý' },
  { id: 'APPROVED', label: 'Đã duyệt' },
  { id: 'REJECTED', label: 'Đã từ chối' },
  { id: 'WITHDRAWN', label: 'Đã rút' },
  { id: 'ALL', label: 'Tất cả' },
];

const KycReviewSection = ({
  requests,
  loading,
  refreshing,
  error,
  statusFilter,
  onStatusFilterChange,
  page,
  totalPages,
  totalElements,
  onPageChange,
  onRetry,
  onSelectRequest,
  onApprove,
  onOpenReject,
  approvingId,
}) => {
  const renderStatusBadge = (status) => {
    const meta = UPGRADE_STATUS_META[status] || {
      label: status || 'Không rõ',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      dotClass: 'bg-slate-400',
    };
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${meta.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
        {meta.label}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Status filter bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-2xl">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusFilterChange(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-indigo-700 shadow-sm border border-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              loading || refreshing ? 'animate-spin text-indigo-600' : 'text-slate-500'
            }`}
          />
          <span>Làm mới hồ sơ</span>
        </button>
      </div>

      {/* Requests Table */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        {error ? (
          <div className="py-16 px-6 text-center">
            <AlertTriangle className="w-12 h-12 mx-auto text-rose-400 mb-3" />
            <p className="font-bold text-slate-800 text-sm">
              Không thể tải danh sách hồ sơ nâng cấp
            </p>
            <p className="text-xs text-rose-600 mt-1 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : (
          <>
            <div className="w-full">
              <table className="w-full text-left border-collapse table-fixed">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="w-[22%] py-3.5 px-4">Người nộp / Pháp nhân</th>
                    <th className="w-[16%] py-3.5 px-3">Vai trò yêu cầu</th>
                    <th className="w-[22%] py-3.5 px-3">Ngân hàng đối chiếu</th>
                    <th className="w-[13%] py-3.5 px-3">Ngày gửi</th>
                    <th className="w-[11%] py-3.5 px-2 text-center">Trạng thái</th>
                    <th className="w-[16%] py-3.5 px-3 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="py-3.5 px-4">
                          <div className="space-y-1.5">
                            <div className="w-32 h-3.5 bg-slate-200 rounded" />
                            <div className="w-24 h-3 bg-slate-100 rounded" />
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="w-24 h-5 bg-slate-200 rounded-md" />
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="w-28 h-4 bg-slate-100 rounded" />
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="w-20 h-4 bg-slate-100 rounded" />
                        </td>
                        <td className="py-3.5 px-2 text-center">
                          <div className="w-16 h-5 bg-slate-200 rounded-md mx-auto" />
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <div className="w-20 h-7 bg-slate-200 rounded-lg mx-auto" />
                        </td>
                      </tr>
                    ))
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-slate-400">
                        <FileCheck2 className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="font-bold text-slate-600">
                          Không có hồ sơ nâng cấp nào
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Chưa có hồ sơ phù hợp với bộ lọc trạng thái hiện tại.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    requests.map((req) => {
                      const isPending = req.status === 'PENDING';
                      const isApproving = req.status === 'APPROVING';
                      const hasNameMismatch =
                        normalizeName(req.legalName) !==
                        normalizeName(req.bankAccountName);

                      return (
                        <tr
                          key={req.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4 min-w-0">
                            <div className="font-bold text-slate-900 truncate" title={req.legalName}>
                              {req.legalName || 'Chưa cập nhật'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={req.userEmail}>
                              {req.userEmail || 'Không rõ email'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 min-w-0">
                            <div className="inline-flex items-center gap-1.5 font-bold text-slate-800 truncate max-w-full">
                              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className="truncate">
                                {TARGET_ROLE_LABELS[req.targetRole] || req.targetRole}
                              </span>
                            </div>
                            <div
                              className="text-[11px] text-slate-500 mt-0.5 truncate"
                              title={`${ENTITY_TYPE_LABELS[req.entityType] || req.entityType}${req.taxCode ? ` • MST: ${req.taxCode}` : ''}`}
                            >
                              {ENTITY_TYPE_LABELS[req.entityType] || req.entityType}
                              {req.taxCode ? ` • MST: ${req.taxCode}` : ''}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 min-w-0">
                            <div className="font-semibold text-slate-800 truncate" title={req.bankAccountName}>
                              {req.bankAccountName || '—'}
                            </div>
                            <div
                              className="text-[11px] text-slate-500 mt-0.5 truncate"
                              title={`${req.bankName} • ${req.bankAccountNumber}`}
                            >
                              <span>{req.bankName?.split(' - ')[0] || req.bankName}</span>
                              {req.bankAccountNumber && (
                                <span className="text-slate-600 font-mono"> • {req.bankAccountNumber}</span>
                              )}
                            </div>
                            {hasNameMismatch && (
                              <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Khác tên pháp lý
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 min-w-0 text-slate-600">
                            <div className="inline-flex items-center gap-1 text-[11px] whitespace-nowrap">
                              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{formatDateTime(req.createdAt)}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-2 text-center min-w-0">
                            {renderStatusBadge(req.status)}
                          </td>

                          <td className="py-3.5 px-3 text-center min-w-0">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => onSelectRequest(req)}
                                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-600 transition flex items-center justify-center cursor-pointer shrink-0"
                                title="Xem chi tiết hồ sơ"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {isPending && !isApproving && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onApprove(req)}
                                    disabled={approvingId === req.id}
                                    className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 shadow-sm"
                                    title="Duyệt hồ sơ"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>
                                      {approvingId === req.id ? '...' : 'Duyệt'}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onOpenReject(req)}
                                    disabled={approvingId === req.id}
                                    className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                                    title="Từ chối hồ sơ"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Từ chối</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!loading && totalElements > 0 && (
              <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                <div>
                  Trang <strong className="text-slate-800">{page + 1}</strong> /{' '}
                  <strong className="text-slate-800">{Math.max(1, totalPages)}</strong> — Tổng{' '}
                  <strong className="text-slate-800">{totalElements}</strong> hồ sơ
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page <= 0}
                    className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page + 1 >= totalPages}
                    className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default KycReviewSection;
