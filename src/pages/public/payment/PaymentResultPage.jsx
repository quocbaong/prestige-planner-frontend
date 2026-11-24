import React, { useEffect } from 'react';
import toast from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resolvePayosReturn } from '@/lib/booking';

const PaymentResultPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const result = resolvePayosReturn(searchParams, {
      fallbackId: sessionStorage.getItem('pendingRegistrationId'),
    });

    if (result.found) {
      navigate(result.targetPath, {
        replace: true,
        state: { payosReturn: result.payosReturn },
      });
      return;
    }

    toast.error('Không tìm thấy mã đơn hàng trong liên kết thanh toán.', {
      id: 'payment-result-missing-id',
    });
    navigate(result.targetPath, { replace: true });
  }, [navigate, searchParams]);

  return (
    <div className="min-h-screen bg-[#f6f8fc] flex items-center justify-center p-6 text-sm text-slate-500 font-sans">
      Đang chuyển hướng đến trang thanh toán...
    </div>
  );
};

export default PaymentResultPage;
