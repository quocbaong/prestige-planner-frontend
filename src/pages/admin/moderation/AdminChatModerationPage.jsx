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
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Chờ xử lý' },
  { key: 'RESOLVED', label: 'Đã xử lý' },
  { key: 'DISMISSED', label: 'Đã bỏ qua' },
];

const AdminChatModerationPage = () => {
  const [statusFilter, setStatusFilter] = useState('ALL');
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
    <div className="max-w-7xl mx-auto space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 border border-red-200">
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

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
              statusFilter === tab.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report List */}
      {isLoading ? (
        <div className="rounded-lg bg-white border border-slate-200 p-16 text-center text-slate-400">
          <RotateCw className="h-7 w-7 mx-auto mb-2 animate-spin text-blue-600" />
          <p className="text-xs font-medium">Đang tải danh sách báo cáo kiểm duyệt...</p>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-lg bg-white border border-slate-200 p-16 text-center text-slate-400">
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
                className="rounded-lg bg-white border border-slate-200 p-5 shadow-xs space-y-4"
              >
                {/* Top Badges Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                        isAutoFlag
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {isAutoFlag ? (
                        <>
                          <AlertTriangle className="h-3 w-3" />
                          <span>Hệ thống tự động gắn cờ</span>
                        </>
                      ) : (
                        <>
                          <Flag className="h-3 w-3" />
                          <span>Người dùng báo cáo</span>
                        </>
                      )}
                    </span>

                    <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      {report.context_type} • {report.conversation_title || `#${String(report.conversation_id).slice(0, 8)}`}
                    </span>

                    <span
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                        report.status === 'OPEN'
                          ? 'bg-blue-50 text-blue-600'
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

                {/* Metadata & Message Content */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Left Column: People & Reason */}
                  <div className="space-y-1.5 py-0.5">
                    <p className="text-slate-500">
                      Người gửi tin nhắn:{' '}
                      <strong className="text-slate-900 font-bold">
                        {report.sender_display_name || report.sender_id}
                      </strong>{' '}
                      <span className="text-slate-400">
                        ({ROLE_LABELS[report.sender_role] || report.sender_role})
                      </span>
                    </p>

                    {report.reporter_id && (
                      <p className="text-slate-500">
                        Người báo cáo:{' '}
                        <strong className="text-slate-800 font-bold">
                          {report.reporter_display_name || report.reporter_id}
                        </strong>
                      </p>
                    )}

                    <p className="text-slate-500">
                      Lý do báo cáo:{' '}
                      <strong className="text-red-600 font-bold">
                        {report.reason}
                      </strong>
                    </p>
                  </div>

                  {/* Right Column: Message inspection box */}
                  <div className="rounded-md bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                        Nội dung tin nhắn (#seq {report.message_seq})
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                        Trạng thái: {report.moderation_status}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                        Nội dung hiển thị hiện tại:
                      </span>
                      <p className="text-xs text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                        {report.message_body || <em className="text-slate-400 font-normal">(Không có văn bản)</em>}
                      </p>
                    </div>

                    {/* Amber Audit Box - crisp rounded-md corners */}
                    {inspectedReports[report.id]?.originalBody && (
                      <div className="rounded-md bg-amber-50/90 border border-amber-200 p-2.5 text-xs space-y-1">
                        <p className="text-[10px] font-bold text-amber-800 uppercase flex items-center justify-between">
                          <span>Nội dung gốc trước khi che / ẩn:</span>
                          <span className="text-[9px] text-amber-700 font-normal">Đã lưu Audit Log</span>
                        </p>
                        <p className="font-semibold text-amber-950 whitespace-pre-wrap break-words leading-relaxed">
                          {inspectedReports[report.id].originalBody}
                        </p>
                      </div>
                    )}

                    {attachment && inspectedReports[report.id]?.downloadUrl && (
                      <div className="pt-1">
                        <a
                          href={inspectedReports[report.id].downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-md bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 transition"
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
                          className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/80 hover:bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-600 transition cursor-pointer"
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

                {/* Bottom Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                  <div>
                    {['SERVICE', 'BOOKING'].includes(report.context_type) && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleCancelSpamSla(report.conversation_id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5 text-amber-600" />
                        <span>Hủy tính SLA do Spam</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isRedacted && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleOpenRedactModal(report)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5 text-slate-400" />
                          <span>Bỏ qua báo cáo</span>
                        </button>

                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleResolveOrDismiss(report.id, 'RESOLVED')}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Đánh dấu Đã xử lý</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Redact Message Modal */}
      {redactTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 p-5 shadow-2xl space-y-4">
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
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                  placeholder="Nhập lý do ẩn tin nhắn..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRedactTarget(null)}
                  className="rounded-md px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || redactReason.trim().length < 10}
                  className="rounded-md bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40 cursor-pointer"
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
