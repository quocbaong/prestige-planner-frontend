import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Info,
  QrCode,
  RefreshCw,
} from 'lucide-react';

// Common Vietnamese NAPAS Bank BIN mapping for clear UX display & official BankHub logos
const BANK_BIN_MAP = {
  '970422': { code: 'MB', shortName: 'MBBank', fullName: 'Ngân hàng TMCP Quân đội (MB)' },
  '970436': { code: 'VCB', shortName: 'Vietcombank', fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  '970407': { code: 'TCB', shortName: 'Techcombank', fullName: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  '970418': { code: 'BIDV', shortName: 'BIDV', fullName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  '970415': { code: 'ICB', shortName: 'VietinBank', fullName: 'Ngân hàng TMCP Công thương Việt Nam' },
  '970405': { code: 'VBA', shortName: 'Agribank', fullName: 'Ngân hàng NN & PTNT Việt Nam' },
  '970432': { code: 'VPB', shortName: 'VPBank', fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  '970416': { code: 'ACB', shortName: 'ACB', fullName: 'Ngân hàng TMCP Á Châu' },
  '970423': { code: 'TPB', shortName: 'TPBank', fullName: 'Ngân hàng TMCP Tiên Phong' },
  '970403': { code: 'STB', shortName: 'Sacombank', fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  '970437': { code: 'HDB', shortName: 'HDBank', fullName: 'Ngân hàng TMCP Phát triển TP.HCM' },
  '970441': { code: 'VIB', shortName: 'VIB', fullName: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  '970443': { code: 'SHB', shortName: 'SHB', fullName: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  '970426': { code: 'MSB', shortName: 'MSB', fullName: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
  '970448': { code: 'OCB', shortName: 'OCB', fullName: 'Ngân hàng TMCP Phương Đông' },
};

const resolveBankInfo = (bin) => {
  if (!bin) {
    return {
      code: '',
      shortName: 'Ngân hàng thụ hưởng',
      fullName: 'Hệ thống chuyển khoản nhanh Napas 247',
    };
  }
  return (
    BANK_BIN_MAP[String(bin).trim()] || {
      code: '',
      shortName: `Ngân hàng (BIN: ${bin})`,
      fullName: 'Chuyển khoản nhanh VietQR Napas 247',
    }
  );
};

const formatExactNumber = (val) => {
  if (val === undefined || val === null) return '0';
  return new Intl.NumberFormat('en-US').format(val);
};

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 VND';
  return `${new Intl.NumberFormat('vi-VN').format(val)} VND`;
};

const VietQrPaymentPanel = ({
  paymentAuth,
  fallbackAmount,
  isExpired,
  onRefresh,
  isRefreshing = false,
  refreshLabel = 'Tạo lại mã VietQR mới',
  allowPaymentUrlFallback = false,
}) => {
  const [copiedField, setCopiedField] = useState(null);

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const bankInfo = resolveBankInfo(paymentAuth?.bin);
  const displayAmount = paymentAuth?.amount ?? fallbackAmount;

  return (
    <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/5 border border-slate-200/90 overflow-hidden">
      {/* Payment Card Top Banner */}
      <div className="px-6 sm:px-8 py-5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border-b border-slate-200/80 flex items-center gap-4">
        <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-200 shrink-0">
          <QrCode className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Chuyển khoản nhanh bằng mã VietQR
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Mở ứng dụng Ngân hàng hoặc Ví điện tử bất kỳ để quét mã
          </p>
        </div>
      </div>

      <div className="p-6 sm:p-8 space-y-7">
        {/* CASE A: LINK EXPIRED */}
        {isExpired ? (
          <div className="py-10 text-center space-y-5">
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-200/70">
              <Clock className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-black text-slate-900">
                Phiên thanh toán đã hết hạn
              </h3>
              <p className="text-slate-500 text-sm max-w-md mx-auto leading-relaxed">
                Thời gian giữ mã QR thanh toán đã kết thúc. Vui lòng nhấn nút bên dưới để làm mới mã VietQR và tiếp tục thanh toán.
              </p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="px-7 py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-2xl text-sm font-black transition shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 mx-auto cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              {refreshLabel}
            </button>
          </div>
        ) : (
          <>
            {/* QR Code + Manual Transfer Split Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-center">
              {/* Left Sub-column: Official PayOS VietQR PRO Frame (5 Cols) */}
              <div className="md:col-span-5 flex flex-col items-center">
                {paymentAuth?.qrCode ? (
                  <div className="relative flex justify-center w-full max-w-[280px] aspect-square select-none">
                    <img
                      src="/images/payos/VietQRPro.jpg"
                      alt="VietQR PRO"
                      className="w-full h-full object-contain rounded-[10px]"
                      style={{ boxShadow: '0px 0px 16px 0px rgba(0, 0, 0, 0.10)' }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="relative w-[65%] h-[65%] flex items-center justify-center bg-white">
                        <QRCodeSVG
                          value={paymentAuth.qrCode}
                          size={256}
                          level="H"
                          marginSize={0}
                          className="w-full h-full object-contain block"
                        />
                        <img
                          src="/images/payos/logovietQR.png"
                          alt="VietQR"
                          className="absolute w-[20%] h-[20%] object-contain pointer-events-none"
                        />
                      </div>
                    </div>
                    {bankInfo.code && (
                      <div className="absolute bottom-[1%] right-[23%] h-[10%] flex items-center">
                        <img
                          src={`https://img.bankhub.dev/${bankInfo.code.toUpperCase()}.png`}
                          alt={bankInfo.shortName}
                          className="h-full w-auto object-contain"
                        />
                      </div>
                    )}
                  </div>
                ) : allowPaymentUrlFallback && paymentAuth?.paymentUrl ? (
                  <div className="w-full max-w-[280px] aspect-square flex flex-col items-center justify-center text-center p-6 space-y-4 rounded-[10px] border border-slate-200 bg-slate-50/70">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
                      <ExternalLink className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-600 font-medium leading-relaxed">
                      Mã QR trực tiếp chưa sẵn sàng. Bạn có thể mở cổng thanh toán PayOS để hoàn tất giao dịch.
                    </p>
                    <a
                      href={paymentAuth.paymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Mở trang thanh toán PayOS
                    </a>
                  </div>
                ) : (
                  <div className="w-full max-w-[280px] aspect-square flex flex-col items-center justify-center text-center p-6 space-y-4 rounded-[10px] border border-slate-200 bg-white">
                    <div className="w-10 h-10 border-3 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                    <p className="text-xs text-slate-500 font-medium">
                      Chưa nhận được dữ liệu QR. Nhấn bên dưới để tải lại mã.
                    </p>
                    <button
                      type="button"
                      onClick={onRefresh}
                      disabled={isRefreshing}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-bold text-xs transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      Làm mới lấy mã QR
                    </button>
                  </div>
                )}
              </div>

              {/* Right Sub-column: Manual Bank Transfer Details (7 Cols) */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-indigo-600" />
                    Thông tin chuyển khoản
                  </span>
                </div>

                <div className="bg-slate-50/90 rounded-none border border-slate-200/80 divide-y divide-slate-200/70 overflow-hidden">
                  {/* Row 1: Receiving Bank */}
                  <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {bankInfo.code ? (
                        <img
                          src={`https://img.bankhub.dev/rounded/${bankInfo.shortName.toLowerCase().replace(/\s/g, '_')}.png`}
                          alt={bankInfo.shortName}
                          className="w-9 h-9 rounded-full object-cover shrink-0 shadow-2xs bg-white"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-indigo-600 font-black text-xs shrink-0 shadow-2xs">
                          <Building2 className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                          Ngân hàng thụ hưởng
                        </span>
                        <p className="text-sm sm:text-base text-slate-900 leading-snug mt-0.5">
                          <span className="font-bold">{bankInfo.shortName}</span>
                          <span className="font-normal text-xs sm:text-sm text-slate-600">
                            {' '}
                            — {bankInfo.fullName}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Account Number */}
                  <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                        Số tài khoản nhận
                      </span>
                      <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-wide mt-0.5 whitespace-nowrap">
                        {paymentAuth?.accountNumber || 'Đang cập nhật'}
                      </p>
                    </div>
                    {paymentAuth?.accountNumber && (
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentAuth.accountNumber, 'accountNumber')}
                        className="w-[96px] h-8 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-indigo-600 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 select-none cursor-pointer"
                      >
                        {copiedField === 'accountNumber' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-600">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Row 3: Account Holder Name */}
                  <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                        Chủ tài khoản
                      </span>
                      <p className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wide mt-0.5 whitespace-nowrap">
                        {paymentAuth?.accountName || 'PRESTIGE PLANNER'}
                      </p>
                    </div>
                  </div>

                  {/* Row 4: Exact Transfer Amount */}
                  <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                        Số tiền chuyển
                      </span>
                      <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-tight mt-0.5 whitespace-nowrap">
                        {formatCurrency(displayAmount)}
                      </p>
                    </div>
                  </div>

                  {/* Row 5: Transfer Description (Memo) */}
                  {paymentAuth?.description && (
                    <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                          Nội dung chuyển khoản
                        </span>
                        <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-tight whitespace-nowrap overflow-x-auto scrollbar-none mt-0.5 select-all">
                          {paymentAuth.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentAuth.description, 'description')}
                        className="w-[96px] h-8 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-indigo-600 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 select-none cursor-pointer"
                      >
                        {copiedField === 'description' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-600">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Dynamic Transfer Notice */}
            <div className="pt-2.5 flex items-center gap-2 border-t border-slate-100 text-[13px] text-slate-500">
              <Info className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>
                Nhập chính xác số tiền{' '}
                <strong className="font-bold text-slate-800">
                  {formatExactNumber(displayAmount)}
                </strong>
                {paymentAuth?.description ? (
                  <>
                    , nội dung{' '}
                    <strong className="font-bold text-slate-800">
                      {paymentAuth.description}
                    </strong>
                  </>
                ) : null}{' '}
                khi chuyển khoản
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default VietQrPaymentPanel;
