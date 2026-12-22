import React, { useEffect, useState } from 'react';
import {
  X,
  ClipboardCheck,
  FileSignature,
  CheckCircle2,
  AlertTriangle,
  Download,
  Loader2,
  Building2,
  Zap,
  Clock,
  Truck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { formatBookingDateTime } from '@/services/vendor/bookingStatus';

const formatVND = (amount) => `${(Number(amount) || 0).toLocaleString('vi-VN')} đ`;

export function isSurveyReady(status) {
  return status === 'CONFIRMED' || status === 'SKIPPED';
}

export function getSurveyBadgeMeta(status) {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Đã chốt khảo sát', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'SKIPPED':
      return { label: 'Không cần khảo sát', badge: 'bg-slate-100 text-slate-700 border-slate-200' };
    case 'SUBMITTED':
      return { label: 'Chờ Vendor xác nhận', badge: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'REVISION_NEEDED':
      return { label: 'Cần bổ sung thông số', badge: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { label: 'Chưa khảo sát mặt bằng', badge: 'bg-slate-50 text-slate-600 border-slate-200' };
  }
}

export function getContractBadgeMeta(status) {
  switch (status) {
    case 'SIGNED':
      return { label: 'Đã ký đủ 2 bên', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'PARTIALLY_SIGNED':
      return { label: 'Chờ bên còn lại ký', badge: 'bg-amber-50 text-amber-700 border-amber-200' };
    default:
      return { label: 'Chưa ký hợp đồng', badge: 'bg-slate-50 text-slate-600 border-slate-200' };
  }
}

const BookingComplianceModal = ({
  isOpen,
  initialTab = 'survey',
  booking,
  role = 'ORGANIZER', // 'ORGANIZER' | 'VENDOR'
  currentUserName = '',
  onClose,
  onUpdated,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [survey, setSurvey] = useState(null);
  const [surveyForm, setSurveyForm] = useState({
    requiresSurvey: true,
    venueType: 'Trong nhà (Indoor)',
    dimensions: '',
    powerSupply: '',
    accessLogistics: '',
    setupTime: '',
    teardownTime: '',
    technicalNotes: '',
  });
  const [vendorReviewNote, setVendorReviewNote] = useState('');

  const [contract, setContract] = useState(null);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [signerName, setSignerName] = useState(currentUserName || '');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    setSignerName(currentUserName || '');
    setAgreedTerms(false);
    setVendorReviewNote('');
  }, [booking?.id, currentUserName, isOpen]);

  useEffect(() => {
    if (!isOpen || !booking?.id) return;
    let active = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const [surveyRes, contractRes] = await Promise.all([
          marketplaceService.getBookingSurvey(booking.id),
          marketplaceService.getBookingContract(booking.id),
        ]);
        if (!active) return;
        setSurvey(surveyRes);
        setSurveyForm({
          requiresSurvey: surveyRes?.requiresSurvey !== false,
          venueType: surveyRes?.venueType || 'Trong nhà (Indoor)',
          dimensions: surveyRes?.dimensions || '',
          powerSupply: surveyRes?.powerSupply || '',
          accessLogistics: surveyRes?.accessLogistics || '',
          setupTime: surveyRes?.setupTime || '',
          teardownTime: surveyRes?.teardownTime || '',
          technicalNotes: surveyRes?.technicalNotes || '',
        });
        setVendorReviewNote(surveyRes?.vendorNote || '');
        setContract(contractRes);
      } catch (err) {
        if (active) {
          toast.error(err?.response?.data?.message || 'Không thể tải thông tin khảo sát & hợp đồng');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [isOpen, booking?.id]);

  if (!isOpen || !booking) return null;

  const isOrganizer = role === 'ORGANIZER';
  const isVendor = role === 'VENDOR';
  const canEditSurvey = isOrganizer && (booking.status === 'ACCEPTED' || booking.status === 'REQUESTED');
  const canReviewSurvey = isVendor && survey?.surveyStatus === 'SUBMITTED';
  const surveyCompleted = isSurveyReady(survey?.surveyStatus || booking.surveyStatus);
  const myAlreadySigned = isOrganizer ? Boolean(contract?.organizerSigned) : Boolean(contract?.vendorSigned);
  const canSignContract = booking.status === 'ACCEPTED' && surveyCompleted && !myAlreadySigned;

  const handleSaveSurvey = async (e) => {
    e.preventDefault();
    if (surveyForm.requiresSurvey && (!surveyForm.dimensions.trim() || !surveyForm.powerSupply.trim())) {
      toast.error('Vui lòng nhập kích thước khu vực và thông tin nguồn điện');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await marketplaceService.submitBookingSurvey(booking.id, surveyForm);
      setSurvey(updated);
      toast.success(
        surveyForm.requiresSurvey
          ? 'Đã gửi phiếu khảo sát mặt bằng cho Đối tác xác nhận'
          : 'Đã xác nhận không cần khảo sát mặt bằng'
      );
      onUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể lưu phiếu khảo sát');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVendorReviewSurvey = async (approved) => {
    if (!approved && !vendorReviewNote.trim()) {
      toast.error('Vui lòng nhập nội dung cần Nhà tổ chức bổ sung');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await marketplaceService.reviewBookingSurvey(booking.id, approved, vendorReviewNote);
      setSurvey(updated);
      toast.success(approved ? 'Đã xác nhận đủ điều kiện thi công' : 'Đã gửi yêu cầu bổ sung thông số');
      onUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể xử lý phiếu khảo sát');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignContract = async () => {
    if (!agreedTerms) {
      toast.error('Vui lòng tick xác nhận đồng ý điều khoản hợp đồng');
      return;
    }
    if (!signerName.trim()) {
      toast.error('Vui lòng nhập họ tên người ký xác nhận');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await marketplaceService.signBookingContract(booking.id, {
        signerName: signerName.trim(),
        signatureData: signerName.trim(),
      });
      setContract(updated);
      toast.success(
        updated.contractStatus === 'SIGNED'
          ? 'Hợp đồng đã được hai bên ký kết hoàn tất!'
          : 'Đã ký xác nhận điện tử, đang chờ bên còn lại ký'
      );
      onUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể ký hợp đồng');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const blob = await marketplaceService.downloadBookingContractPdf(booking.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hop-dong-${booking.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể tải file PDF hợp đồng');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const surveyMeta = getSurveyBadgeMeta(survey?.surveyStatus || booking.surveyStatus);
  const contractMeta = getContractBadgeMeta(contract?.contractStatus || booking.contractStatus);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-[10px] bg-white shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-extrabold text-indigo-600">{booking.id}</span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-bold text-slate-700 truncate max-w-[300px]">
                {booking.serviceName}
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-0.5">
              Khảo sát kỹ thuật &amp; Hợp đồng điện tử
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[10px] border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-100 flex items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('survey')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
              activeTab === 'survey'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>1. Phiếu khảo sát mặt bằng</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${surveyMeta.badge}`}>
              {surveyMeta.label}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('contract')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
              activeTab === 'contract'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileSignature className="w-4 h-4" />
            <span>2. Hợp đồng điện tử</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${contractMeta.badge}`}>
              {contractMeta.label}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-semibold">Đang tải dữ liệu...</span>
            </div>
          ) : activeTab === 'survey' ? (
            <form onSubmit={handleSaveSurvey} className="space-y-4">
              {survey?.surveyStatus === 'REVISION_NEEDED' && survey?.vendorNote && (
                <div className="p-3.5 rounded-[10px] bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Yêu cầu bổ sung từ Đối tác:</p>
                    <p className="mt-0.5">{survey.vendorNote}</p>
                  </div>
                </div>
              )}

              {isOrganizer && (
                <label className="flex items-center gap-2.5 p-3.5 rounded-[10px] bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditSurvey}
                    checked={!surveyForm.requiresSurvey}
                    onChange={(e) =>
                      setSurveyForm((prev) => ({ ...prev, requiresSurvey: !e.target.checked }))
                    }
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Gói dịch vụ không yêu cầu khảo sát mặt bằng (ví dụ: MC, nhân sự, dịch vụ online...)
                  </span>
                </label>
              )}

              {surveyForm.requiresSurvey && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      Không gian tổ chức
                    </label>
                    <select
                      disabled={!canEditSurvey}
                      value={surveyForm.venueType}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, venueType: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-semibold bg-white disabled:bg-slate-50"
                    >
                      <option value="Trong nhà (Indoor)">Trong nhà (Indoor)</option>
                      <option value="Ngoài trời (Outdoor)">Ngoài trời (Outdoor)</option>
                      <option value="Kết hợp (Indoor & Outdoor)">Kết hợp (Indoor &amp; Outdoor)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      Kích thước khu vực / sân khấu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSurvey}
                      placeholder="VD: 10m x 6m, trần cao 4.5m"
                      value={surveyForm.dimensions}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, dimensions: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-500" />
                      Nguồn điện &amp; công suất <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSurvey}
                      placeholder="VD: Điện 3 pha, tủ 63A cách sân khấu 15m"
                      value={surveyForm.powerSupply}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, powerSupply: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-slate-500" />
                      Lối vận chuyển / thang máy
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSurvey}
                      placeholder="VD: Có thang hàng tải 1.5 tấn, bãi đỗ xe tải"
                      value={surveyForm.accessLogistics}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, accessLogistics: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" />
                      Khung giờ lắp đặt (Setup)
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSurvey}
                      placeholder="VD: 14:00 - 18:00 ngày trước sự kiện"
                      value={surveyForm.setupTime}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, setupTime: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      Khung giờ tháo dỡ (Teardown)
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSurvey}
                      placeholder="VD: 22:00 - 24:00 sau sự kiện"
                      value={surveyForm.teardownTime}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, teardownTime: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-slate-700">Ghi chú điều kiện mặt bằng &amp; kỹ thuật</label>
                    <textarea
                      rows={3}
                      disabled={!canEditSurvey}
                      placeholder="Lưu ý thêm về âm thanh, ánh sáng, quy định tòa nhà..."
                      value={surveyForm.technicalNotes}
                      onChange={(e) => setSurveyForm((prev) => ({ ...prev, technicalNotes: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 text-xs font-medium disabled:bg-slate-50 resize-none"
                    />
                  </div>
                </div>
              )}

              {canEditSurvey && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{surveyForm.requiresSurvey ? 'Gửi phiếu khảo sát' : 'Xác nhận bỏ qua khảo sát'}</span>
                  </button>
                </div>
              )}

              {canReviewSurvey && (
                <div className="p-4 rounded-[10px] bg-indigo-50/50 border border-indigo-100 space-y-3">
                  <label className="text-xs font-bold text-indigo-950 block">
                    Xác nhận của Đối tác dịch vụ
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ghi chú xác nhận hoặc nội dung cần Nhà tổ chức bổ sung (bắt buộc nếu từ chối)..."
                    value={vendorReviewNote}
                    onChange={(e) => setVendorReviewNote(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-[10px] border border-slate-200 bg-white text-xs"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleVendorReviewSurvey(false)}
                      className="px-4 py-2 rounded-[10px] border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      Yêu cầu bổ sung
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleVendorReviewSurvey(true)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Xác nhận đủ điều kiện thi công</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-4">
              {!surveyCompleted && (
                <div className="p-3.5 rounded-[10px] bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Hai bên cần hoàn tất xác nhận Phiếu khảo sát mặt bằng ở tab 1 trước khi ký hợp đồng.</span>
                </div>
              )}

              <div className="p-5 rounded-[10px] border border-slate-200 bg-slate-50/60 space-y-4 text-xs text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-[11px] text-slate-400 font-bold uppercase">Số hợp đồng</p>
                    <p className="font-mono font-black text-slate-900 text-sm">{contract?.contractNumber}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-xs shadow-2xs cursor-pointer"
                  >
                    {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-indigo-600" />}
                    <span>Tải hợp đồng PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-[10px] bg-white border border-slate-200/80">
                    <span className="text-[11px] text-slate-400 block">Tổng giá trị</span>
                    <strong className="text-sm text-slate-900">{formatVND(contract?.quotedPrice)}</strong>
                  </div>
                  <div className="p-3 rounded-[10px] bg-white border border-slate-200/80">
                    <span className="text-[11px] text-slate-400 block">Tiền cọc ký quỹ</span>
                    <strong className="text-sm text-emerald-600">{formatVND(contract?.depositAmount)}</strong>
                  </div>
                  <div className="p-3 rounded-[10px] bg-white border border-slate-200/80">
                    <span className="text-[11px] text-slate-400 block">Còn lại sau nghiệm thu</span>
                    <strong className="text-sm text-indigo-600">{formatVND(contract?.remainderAmount)}</strong>
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-900 mb-1">Phạm vi công việc</p>
                  <p className="whitespace-pre-line leading-relaxed bg-white p-3 rounded-[10px] border border-slate-200/80">
                    {contract?.scopeOfWork}
                  </p>
                </div>

                <div>
                  <p className="font-bold text-slate-900 mb-1">Điều khoản cam kết &amp; Ký quỹ sàn</p>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed bg-white p-3 rounded-[10px] border border-slate-200/80 text-slate-600">
                    {contract?.termsSummary}
                  </pre>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className={`p-3.5 rounded-[10px] border ${contract?.organizerSigned ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white border-slate-200'}`}>
                    <p className="font-bold text-slate-900">Đại diện Bên A (Nhà tổ chức)</p>
                    {contract?.organizerSigned ? (
                      <p className="text-emerald-700 font-semibold mt-1">
                        Đã ký: {contract.organizerSignedBy} ({formatBookingDateTime(contract.organizerSignedAt)})
                      </p>
                    ) : (
                      <p className="text-slate-400 mt-1">Chưa ký xác nhận</p>
                    )}
                  </div>
                  <div className={`p-3.5 rounded-[10px] border ${contract?.vendorSigned ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white border-slate-200'}`}>
                    <p className="font-bold text-slate-900">Đại diện Bên B (Đối tác dịch vụ)</p>
                    {contract?.vendorSigned ? (
                      <p className="text-emerald-700 font-semibold mt-1">
                        Đã ký: {contract.vendorSignedBy} ({formatBookingDateTime(contract.vendorSignedAt)})
                      </p>
                    ) : (
                      <p className="text-slate-400 mt-1">Chưa ký xác nhận</p>
                    )}
                  </div>
                </div>
              </div>

              {canSignContract && (
                <div className="p-4 rounded-[10px] bg-indigo-50/50 border border-indigo-100 space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-indigo-950">
                      Họ tên người đại diện ký xác nhận <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Nhập đầy đủ họ tên..."
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-slate-200 bg-white text-xs font-bold"
                    />
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded text-indigo-600"
                    />
                    <span>
                      Tôi xác nhận đã đọc kỹ nội dung hợp đồng, thông số khảo sát mặt bằng và đồng ý thực hiện theo cam kết ký quỹ trên Prestige Planner.
                    </span>
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSignContract}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSignature className="w-4 h-4" />}
                      <span>Ký xác nhận điện tử</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BookingComplianceModal;
