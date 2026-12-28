import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, HelpCircle, Home, ShieldCheck, Wrench } from 'lucide-react';

const SCOPE_COPY = {
  ticket: {
    badge: 'Thanh toán vé tạm ngưng',
    title: 'Hệ thống thanh toán đang bảo trì',
    description:
      'Hiện tại bạn chưa thể thực hiện thanh toán mua vé do hệ thống thanh toán đang trong quá trình bảo trì. Vui lòng quay lại sau ít phút.',
    primaryLabel: 'Khám phá sự kiện',
    primaryTo: '/events',
    supportTo: '/faq',
    supportLabel: 'Câu hỏi thường gặp',
  },
  booking: {
    badge: 'Đặt cọc dịch vụ tạm ngưng',
    title: 'Chức năng thanh toán đặt cọc đang bảo trì',
    description:
      'Hiện tại bạn chưa thể thanh toán tiền đặt cọc dịch vụ do hệ thống thanh toán đang trong quá trình bảo trì. Vui lòng quay lại sau khi hoàn tất bảo trì.',
    primaryLabel: 'Quay lại Chợ dịch vụ',
    primaryTo: '/organizer/services',
    supportTo: '/organizer/help',
    supportLabel: 'Liên hệ hỗ trợ',
  },
};

const PaymentMaintenancePage = ({ scope = 'ticket' }) => {
  const navigate = useNavigate();
  const isBooking = scope === 'booking';
  const copy = SCOPE_COPY[isBooking ? 'booking' : 'ticket'];

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(copy.primaryTo);
  };

  return (
    <div
      className={
        isBooking
          ? 'w-full min-h-[70vh] flex items-center justify-center px-4 py-10'
          : 'min-h-screen bg-[#f6f8fc] flex items-center justify-center px-4 py-12'
      }
    >
      <div className="w-full max-w-xl bg-white border border-slate-200/80 rounded-3xl shadow-sm p-7 sm:p-10 text-center">
        <div className="mx-auto mb-5 w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600">
          <Wrench className="w-8 h-8" strokeWidth={1.8} />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700 mb-4">
          <Clock className="w-3.5 h-3.5" />
          {copy.badge}
        </span>

        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-3">
          {copy.title}
        </h1>

        <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
          {copy.description}
        </p>

        <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 text-left space-y-2.5 mb-7">
          <div className="flex items-start gap-2.5 text-sm text-slate-700">
            <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
            <span>
              Không có giao dịch nào được thực hiện và tài khoản của bạn không bị trừ tiền.
            </span>
          </div>
          <div className="flex items-start gap-2.5 text-sm text-slate-700">
            <Clock className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
            <span>
              Đội ngũ kỹ thuật đang xử lý để khôi phục chức năng thanh toán sớm nhất có thể.
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleGoBack}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại
          </button>

          <Link
            to={copy.primaryTo}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
          >
            <Home className="w-4 h-4" />
            {copy.primaryLabel}
          </Link>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <Link
            to={copy.supportTo}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
            {copy.supportLabel}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PaymentMaintenancePage;

