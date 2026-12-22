import React from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  FileSignature,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import {
  getContractBadgeMeta,
  getSurveyBadgeMeta,
  isSurveyReady,
} from '@/components/modals/BookingComplianceModal';
import {
  acceptanceRemaining,
  canCancel,
  getBookingStatusMeta,
  hasOpenShortfall,
} from '@/services/vendor/bookingStatus';

const DISPUTE_OUTCOME_LABELS = {
  PAY_VENDOR: 'Thanh toán cho nhà cung cấp',
  REFUND_ORGANIZER: 'Hoàn tiền cọc cho nhà tổ chức',
};

const OrganizerBookingCard = ({
  booking,
  nowMs,
  isReviewed,
  isBusy,
  formatVND,
  formatBookingTime,
  onPayDeposit,
  onPayShortfall,
  onAcceptWork,
  onOpenDispute,
  onOpenReview,
  onOpenChat,
  onCancel,
  onOpenCompliance,
}) => {
  const statusCfg = getBookingStatusMeta(booking);
  const isCancelled = booking.status === 'CANCELLED';
  const remaining = booking.status === 'COMPLETED'
    ? acceptanceRemaining(booking.acceptanceDeadline, nowMs)
    : null;
  const openShortfall = hasOpenShortfall(booking);
  const surveyReady = !booking.surveyStatus || isSurveyReady(booking.surveyStatus);
  const contractSigned = !booking.contractStatus || booking.contractStatus === 'SIGNED';
  const readyForDeposit = surveyReady && contractSigned;
  const surveyMeta = booking.surveyStatus ? getSurveyBadgeMeta(booking.surveyStatus) : null;
  const contractMeta = booking.contractStatus ? getContractBadgeMeta(booking.contractStatus) : null;
  const showCancel = canCancel(booking, nowMs);
  const hasResolutionInfo = Boolean(booking.disputeResolutionNote || booking.disputeResolution);

  return (
    <div
      className={`p-5 rounded-[28px] border bg-white shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition hover:border-indigo-200 ${
        isCancelled ? 'border-slate-200 opacity-75 bg-slate-50/60' : 'border-slate-200/80'
      }`}
    >
      <div className="space-y-2 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-400">
            {booking.id}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusCfg.badge}`}
          >
            {statusCfg.label}
          </span>
          <span className="text-xs text-slate-400">&bull; {formatBookingTime(booking.createdAt)}</span>
        </div>

        <h3 className="text-base font-black text-slate-900">
          {booking.serviceName}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-2xl">
          <div className="flex items-center gap-1.5">
            <CalendarCheck className="h-4 w-4 text-indigo-600 shrink-0" />
            <span><strong>Sự kiện:</strong> {booking.eventName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              <strong>Ngày diễn ra:</strong>{' '}
              {formatBookingTime(booking.eventDate || booking.eventStartAt) || 'Theo thỏa thuận'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Building2 className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              <strong>Vendor:</strong> {booking.vendorName}
              {booking.vendorPhone ? ` (${booking.vendorPhone})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-indigo-600 shrink-0" />
            <span className="truncate"><strong>Địa điểm:</strong> {booking.eventLocation}</span>
          </div>
        </div>

        {(surveyMeta || contractMeta) && !isCancelled && (
          <div className="flex flex-wrap items-center gap-2">
            {surveyMeta && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${surveyMeta.badge}`}>
                <ClipboardCheck className="h-3 w-3" />
                {surveyMeta.label}
              </span>
            )}
            {contractMeta && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${contractMeta.badge}`}>
                <FileSignature className="h-3 w-3" />
                {contractMeta.label}
              </span>
            )}
          </div>
        )}

        {booking.notes && (() => {
          const notesText = booking.notes || '';
          const setupMatch = notesText.match(/\[BÀN GIAO MẶT BẰNG & SETUP:\s*(.*?)\]/i);
          const setupInfo = setupMatch ? setupMatch[1] : null;
          const cleanNotes = notesText.replace(/\[BÀN GIAO MẶT BẰNG & SETUP:\s*.*?\]\s*/i, '').trim();

          return (
            <div className="space-y-1.5">
              {setupInfo && (
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-950 bg-indigo-50/90 border border-indigo-200/80 px-3 py-2 rounded-xl">
                  <Clock className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span>
                    <strong>Bàn giao mặt bằng & Setup:</strong> {setupInfo}
                  </span>
                </div>
              )}
              {cleanNotes && (
                <p className="text-xs text-slate-500 italic bg-amber-50/50 p-2.5 rounded-xl border border-amber-100">
                  <strong>Ghi chú yêu cầu:</strong> &quot;{cleanNotes}&quot;
                </p>
              )}
            </div>
          );
        })()}

        {booking.status === 'COMPLETED' && remaining && (
          <div className="flex items-center gap-2 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-3 py-2 rounded-xl">
            <Clock className="h-4 w-4 shrink-0 text-orange-600" />
            <span>
              {remaining.expired
                ? 'Đã hết thời hạn nghiệm thu (đang chờ hệ thống tự động nghiệm thu)'
                : `Còn ${remaining.hours}h ${remaining.minutes}m để nghiệm thu`}
            </span>
          </div>
        )}

        {booking.status === 'DISPUTED' && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>Đang chờ Ban Quản Trị xử lý</span>
            </div>
            {booking.disputeReason && (
              <p className="text-rose-800">
                <strong>Lý do khiếu nại:</strong> {booking.disputeReason}
              </p>
            )}
          </div>
        )}

        {(booking.status === 'WORK_ACCEPTED' || booking.status === 'REFUNDED' || hasResolutionInfo) && hasResolutionInfo && (
          <div
            className={`text-xs p-3 rounded-xl border space-y-1 ${
              booking.status === 'REFUNDED'
                ? 'bg-teal-50 border-teal-200 text-teal-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {booking.disputeResolution && (
              <div className="font-bold">
                Kết quả xử lý: {DISPUTE_OUTCOME_LABELS[booking.disputeResolution] || booking.disputeResolution}
              </div>
            )}
            {booking.disputeResolutionNote && (
              <p>
                <strong>Ghi chú xử lý:</strong> {booking.disputeResolutionNote}
              </p>
            )}
          </div>
        )}

        {booking.settledAt && (
          <div className="text-xs bg-emerald-50/70 border border-emerald-200 text-emerald-800 p-3 rounded-xl space-y-1">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Đã quyết toán
              </span>
              <span className="text-[11px] font-medium text-emerald-700">
                {formatBookingTime(booking.settledAt)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-900">
              <span>
                Trích từ doanh thu vé: <strong>{formatVND(booking.amountFromTickets || 0)}</strong>
              </span>
              {!openShortfall && (
                <span>
                  Phần còn thiếu: <strong>{formatVND(booking.shortfallAmount || 0)}</strong>
                  {Number(booking.shortfallAmount) > 0 && booking.shortfallPaidAt ? ' (Đã thanh toán)' : ''}
                </span>
              )}
            </div>
          </div>
        )}

        {openShortfall && (
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Phần còn thiếu: <strong>{formatVND(booking.shortfallAmount)}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
        <div className="text-left lg:text-right">
          <div className="text-xs text-slate-400">Tổng chi phí dự tính</div>
          <div className="text-lg font-black text-slate-900">
            {formatVND(booking.quotedPrice)}
          </div>
          <div className="text-xs font-semibold text-emerald-600">
            Tiền cọc cam kết: {formatVND(booking.depositAmount)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {booking.status === 'ACCEPTED' && (
            <div className="flex flex-col items-start lg:items-end gap-1">
              <button
                type="button"
                disabled={isBusy || !readyForDeposit}
                onClick={() => onPayDeposit(booking)}
                title={!readyForDeposit ? 'Hoàn tất khảo sát mặt bằng & ký hợp đồng điện tử trước khi cọc' : ''}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {isBusy ? 'Đang chuyển...' : 'Thanh toán cọc'}
              </button>
              {!readyForDeposit && (
                <span className="text-[11px] font-semibold text-amber-700">
                  Cần chốt khảo sát &amp; ký hợp đồng trước khi cọc
                </span>
              )}
            </div>
          )}

          {(booking.surveyStatus || booking.contractStatus) && !isCancelled && (
            <button
              type="button"
              onClick={() => onOpenCompliance?.(booking, surveyReady ? 'contract' : 'survey')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              {surveyReady ? <FileSignature className="h-3.5 w-3.5 text-indigo-600" /> : <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />}
              <span>{surveyReady ? 'Hợp đồng & Khảo sát' : 'Khảo sát & Hợp đồng'}</span>
            </button>
          )}

          {openShortfall && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onPayShortfall(booking)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {isBusy ? 'Đang chuyển...' : 'Thanh toán phần còn thiếu'}
            </button>
          )}

          {booking.status === 'COMPLETED' && (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAcceptWork(booking)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Xác nhận nghiệm thu
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenDispute(booking)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Yêu cầu khiếu nại
              </button>
            </>
          )}

          {booking.status === 'WORK_ACCEPTED' && (
            isReviewed ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                Đã đánh giá
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onOpenReview(booking)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-500/20 transition cursor-pointer"
              >
                <Star className="h-3.5 w-3.5 fill-white text-white" />
                Đánh giá dịch vụ
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onOpenChat(booking)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Trao đổi với Vendor
          </button>

          {showCancel && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onCancel(booking)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Hủy đơn dịch vụ này"
            >
              <X className="h-3.5 w-3.5" />
              Hủy đơn
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrganizerBookingCard;
