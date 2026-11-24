import React, { useEffect } from 'react';
import toast from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resolvePayosReturn } from '@/lib/booking';

const BookingPaymentResultPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const result = resolvePayosReturn(searchParams, {
      idParam: 'bookingId',
      buildTargetPath: (id) => `/organizer/services/bookings/${encodeURIComponent(id)}/pay`,
      fallbackPath: '/organizer/services',
    });

    if (result.found) {
      navigate(result.targetPath, {
        replace: true,
        state: { payosReturn: result.payosReturn },
      });
      return;
    }

    toast.error('Không tìm thấy mã đơn thuê dịch vụ trong liên kết thanh toán.', {
      id: 'booking-payment-result-missing-id',
    });
    navigate(result.targetPath, { replace: true });
  }, [navigate, searchParams]);

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-slate-50/70 flex items-center justify-center p-6 text-sm text-slate-500 font-sans">
      Đang chuyển hướng đến trang thanh toán...
    </div>
  );
};

export default BookingPaymentResultPage;
