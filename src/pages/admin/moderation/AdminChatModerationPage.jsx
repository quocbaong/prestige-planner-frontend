import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  RotateCw,
  FileText,
  AlertTriangle,
  Clock,
  ExternalLink,
  Flag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { chatService, formatMessageTime, formatFileSize, ROLE_LABELS } from '@/services/core/chatService';

const STATUS_TABS = [
  { key: 'OPEN', label: 'Chờ xử lý' },
  { key: 'RESOLVED', label: 'Đã xử lý' },
  { key: 'DISMISSED', label: 'Đã bỏ qua' },
  { key: 'ALL', label: 'Tất cả' },
];

const AdminChatModerationPage = () => {
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [redactTarget, setRedactTarget] = useState(null);
  const [redactReason, setRedactReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inspectedReports, setInspectedReports] = useState({});
  const [inspectingIds, setInspectingIds] = useState(new Set());

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await chatService.getAdminReports({ status: statusFilter, limit: 50 });
      setReports(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(err?.apiError?.message || 'Không thể tải danh sách báo cáo kiểm duyệt tin nhắn.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleResolveOrDismiss = async (reportId, nextStatus) => {
    setIsSubmitting(true);
    try {
      await chatService.resolveAdminReport(reportId, { status: nextStatus });
      toast.success(
        nextStatus === 'RESOLVED' ? 'Đã đánh dấu xử lý báo cáo' : 'Đã bỏ qua báo cáo vi phạm'
      );
      loadReports();
    } catch (err) {
      toast.error(err?.apiError?.message || 'Không thể cập nhật trạng thái báo cáo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenRedactModal = (report) => {
    const inspected = inspectedReports[report.id];
    setRedactTarget(report);
    setRedactReason(
      report.reason && report.reason.length >= 10
        ? `Vi phạm tiêu chuẩn cộng đồng: ${report.reason}`
        : inspected?.originalBody
        ? `Nội dung vi phạm phát hiện qua kiểm duyệt: ${inspected.originalBody.slice(0, 100)}`
        : 'Tin nhắn vi phạm quy định cộng đồng và chính sách bảo mật giao dịch trên sàn'
    );
  };

  const handleInspectReport = async (reportId) => {
    setInspectingIds((prev) => new Set(prev).add(reportId));
    try {
      const data = await chatService.inspectAdminReport(reportId);
      setInspectedReports((prev) => ({ ...prev, [reportId]: data }));
      toast.success('Đã tải nội dung kiểm duyệt và lưu vết Audit Log');
    } catch (err) {
      toast.error(err?.apiError?.message || 'Không thể mở nội dung gốc của báo cáo này.');
    } finally {
      setInspectingIds((prev) => {
        const next = new Set(prev);
        next.delete(reportId);
        return next;
      });
    }
  };

  const handleConfirmRedact = async (e) => {
    e?.preventDefault();
    if (!redactTarget || isSubmitting) return;
    if (redactReason.trim().length < 10) {
      toast.error('Lý do ẩn tin nhắn cần tối thiểu 10 ký tự để lưu nhật ký kiểm toán (Audit Log).');
      return;
    }
    setIsSubmitting(true);
    try {
      await chatService.redactMessage(redactTarget.message_id, redactReason.trim());
      toast.success('Đã ẩn tin nhắn vi phạm và cập nhật trạng thái báo cáo.');
      setRedactTarget(null);
      setRedactReason('');
      loadReports();
    } catch (err) {
      toast.error(err?.apiError?.message || 'Không thể ẩn tin nhắn này.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelSpamSla = async (conversationId) => {
    setIsSubmitting(true);
    try {
      await chatService.cancelSpamSla(conversationId);
      toast.success('Đã hủy tính SLA 24h cho cuộc hội thoại spam này.');
    } catch (err) {
      toast.error(err?.apiError?.message || 'Không thể hủy SLA cho hội thoại này.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 border border-red-200">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Kiểm duyệt Tin nhắn & Báo cáo Chat</h1>
              <p className="text-xs text-slate-500">
                Giám sát tin nhắn bị người dùng báo cáo hoặc hệ thống tự động gắn cờ do vi phạm chia sẻ liên hệ ngoài sàn
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadReports}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer self-start"
        >
          <RotateCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#0066ff]' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              statusFilter === tab.key
                ? 'bg-[#0066ff] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report List */}
      {isLoading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-16 text-center text-slate-400">
          <RotateCw className="h-7 w-7 mx-auto mb-2 animate-spin text-[#0066ff]" />
          <p className="text-xs font-medium">Đang tải danh sách báo cáo kiểm duyệt...</p>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-16 text-center text-slate-400">
          <CheckCircle2 className="h-9 w-9 mx-auto mb-2 text-emerald-500 opacity-70" />
          <p className="text-sm font-bold text-slate-700">Không có báo cáo nào trong mục này</p>
          <p className="text-xs text-slate-400 mt-1">
            Mọi báo cáo vi phạm mới từ người dùng hoặc hệ thống tự động sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => {
            const isAutoFlag = report.source === 'AUTO_MODERATION';
            const isRedacted = report.moderation_status === 'REDACTED';
            const isOpen = report.status === 'OPEN';
            const attachment = report.message_kind === 'ATTACHMENT' ? report.message_payload : null;

            return (
              <div
                key={report.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isAutoFlag
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {isAutoFlag ? (
                        <>
                          <AlertTriangle className="h-3 w-3" />
                          <span>Hệ thống tự động gắn cờ (Vi phạm SĐT/Liên hệ ≥ 3 lần/24h)</span>
                        </>
                      ) : (
                        <>
                          <Flag className="h-3 w-3" />
                          <span>Người dùng báo cáo</span>
                        </>
                      )}
                    </span>

                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      {report.context_type} • {report.conversation_title || `#${String(report.conversation_id).slice(0, 8)}`}
                    </span>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        report.status === 'OPEN'
                          ? 'bg-blue-50 text-[#0066ff]'
                          : report.status === 'RESOLVED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {report.status === 'OPEN'
                        ? 'Chờ xử lý'
                        : report.status === 'RESOLVED'
                        ? 'Đã xử lý'
                        : 'Đã bỏ qua'}
                    </span>
                  </div>

                  <span className="text-xs text-slate-400">
                    Báo cáo lúc: {formatMessageTime(report.created_at)}
                  </span>
                </div>

                {/* Metadata & Reason */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="text-slate-500">
                      Người gửi tin nhắn:{' '}
                      <strong className="text-slate-900">
                        {report.sender_display_name || report.sender_id}
                      </strong>{' '}
                      <span className="text-slate-400">
                        ({ROLE_LABELS[report.sender_role] || report.sender_role})
                      </span>
                    </p>
                    {report.reporter_id && (
                      <p className="text-slate-500">
                        Người báo cáo:{' '}
                        <strong className="text-slate-800">
                          {report.reporter_display_name || report.reporter_id}
                        </strong>
                      </p>
                    )}
                    <p className="text-slate-500">
                      Lý do báo cáo: <strong className="text-red-600">{report.reason}</strong>
                    </p>
                  </div>

                  {/* Message Content Inspection */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">
                        Nội dung tin nhắn (#seq {report.message_seq})
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                        Trạng thái: {report.moderation_status}
                      </span>
                    </div>

                    {inspectedReports[report.id]?.originalBody && (
                      <div className="rounded-lg bg-amber-50/90 border border-amber-200 p-2.5 text-xs">
                        <p className="text-[10px] font-bold text-amber-800 uppercase mb-0.5 flex items-center justify-between">
                          <span>Nội dung gốc trước khi che / ẩn:</span>
                          <span className="text-[9px] text-amber-700 font-normal">Đã lưu nhật ký Audit Log</span>
                        </p>
                        <p className="font-semibold text-amber-950 whitespace-pre-wrap break-words">
                          {inspectedReports[report.id].originalBody}
                        </p>
                      </div>
                    )}

                    <div className="text-xs text-slate-800 whitespace-pre-wrap break-words">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                        Nội dung hiển thị hiện tại:
                      </span>
                      {report.message_body || <em className="text-slate-400">(Không có văn bản)</em>}
                    </div>

                    {attachment && inspectedReports[report.id]?.downloadUrl && (
                      <div className="pt-1">
                        <a
                          href={inspectedReports[report.id].downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0066ff] hover:bg-blue-50 transition"
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span>{attachment.fileName || 'Tệp đính kèm'}</span>
                          <span className="text-[10px] text-slate-400">
                            ({formatFileSize(attachment.sizeBytes)})
                          </span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    )}

                    {(report.has_original_body || report.message_kind === 'ATTACHMENT') && !inspectedReports[report.id] && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={inspectingIds.has(report.id)}
                          onClick={() => handleInspectReport(report.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 px-3 py-1.5 text-xs font-bold text-[#0066ff] transition cursor-pointer"
                        >
                          {inspectingIds.has(report.id) ? (
                            <RotateCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {inspectingIds.has(report.id)
                              ? 'Đang kiểm tra & ghi log...'
                              : 'Xem nội dung gốc & Tệp đính kèm (Yêu cầu Audit)'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Admin Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  {['SERVICE', 'BOOKING'].includes(report.context_type) && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleCancelSpamSla(report.conversation_id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>Hủy tính SLA do Spam</span>
                    </button>
                  )}

                  {!isRedacted && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleOpenRedactModal(report)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Ẩn tin nhắn vi phạm (Redact)</span>
                    </button>
                  )}

                  {isOpen && (
                    <>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleResolveOrDismiss(report.id, 'DISMISSED')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Bỏ qua báo cáo</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleResolveOrDismiss(report.id, 'RESOLVED')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Đánh dấu Đã xử lý</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Redact Message Modal */}
      {redactTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <EyeOff className="h-5 w-5 text-red-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Xác nhận ẩn tin nhắn vi phạm (Redact)
              </h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Tin nhắn sẽ bị thay thế bằng thông báo ẩn của Quản trị viên trên màn hình của cả hai bên theo thời gian thực, đồng thời lưu vết vào bảng <code>chat_audit_logs</code>.
            </p>

            <form onSubmit={handleConfirmRedact} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Lý do kiểm duyệt (tối thiểu 10 ký tự):
                </label>
                <textarea
                  rows={3}
                  value={redactReason}
                  onChange={(e) => setRedactReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0066ff]"
                  placeholder="Nhập lý do ẩn tin nhắn..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRedactTarget(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || redactReason.trim().length < 10}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40 cursor-pointer"
                >
                  {isSubmitting ? 'Đang xử lý...' : 'Xác nhận ẩn tin nhắn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminChatModerationPage;

