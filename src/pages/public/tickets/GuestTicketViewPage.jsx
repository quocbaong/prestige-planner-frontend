import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calendar,
  MapPin,
  Clock,
  ShieldCheck,
  Ticket,
  Mail,
  User,
  Sparkles,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Video,
  Share2
} from 'lucide-react';

const GuestTicketViewPage = () => {
  const [searchParams] = useSearchParams();

  // Params from Magic Link: e.g. /tickets/guest-view?code=TCK-9281&email=friend@gmail.com&seat=A12&event=Concert
  const ticketCode = searchParams.get('code') || searchParams.get('ticketCode') || 'PP-VIP-8892';
  const assignedEmail = searchParams.get('email') || 'Khách mời danh dự';
  const attendeeName = searchParams.get('name') || 'Khách mời';
  const seatNumber = searchParams.get('seat') || '';
  const eventTitle = searchParams.get('event') || 'Sự kiện Prestige Planner';
  const venue = searchParams.get('venue') || 'Trung tâm Hội nghị Quốc gia';
  const isOnline = searchParams.get('online') === 'true';

  // Dynamic QR Code countdown timer state (30 seconds window - TOTP standard)
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [timeStep, setTimeStep] = useState(Math.floor(Date.now() / 30000));
  const [qrKey, setQrKey] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          // New 30s window reached -> rotate QR code token
          setTimeStep(Math.floor(Date.now() / 30000));
          setQrKey((k) => k + 1);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Simulated TOTP Dynamic Payload
  const dynamicQrValue = `TOTP_${ticketCode}_STEP_${timeStep}_HASH_${((timeStep * 9301 + 49297) % 233280).toString(16)}`;

  // Progress percentage (100% -> 0%)
  const progressPercent = (secondsLeft / 30) * 100;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 font-sans select-none">
      {/* Top Header */}
      <header className="max-w-md mx-auto w-full flex items-center justify-between py-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/40">
            <Ticket className="w-4 h-4" />
          </div>
          <span className="font-black text-sm tracking-tight text-white">Prestige Ticket</span>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          Vé chính chủ
        </span>
      </header>

      {/* Main Ticket Pass Card */}
      <main className="max-w-md mx-auto w-full my-auto py-6">
        <div className="bg-slate-900 rounded-[32px] border border-slate-800 shadow-2xl overflow-hidden relative">
          
          {/* Header Banner */}
          <div className="p-6 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-400 text-[10px] font-black uppercase tracking-wider border border-indigo-500/30">
                {isOnline ? 'Online Webinar' : 'Vé vào cổng chính thức'}
              </span>
              <span className="text-[11px] font-mono text-slate-400 font-bold">
                #{ticketCode}
              </span>
            </div>

            <h1 className="text-xl font-black text-white tracking-tight leading-snug mb-3">
              {eventTitle}
            </h1>

            <div className="space-y-1.5 text-xs text-slate-300 font-medium">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>Vé có giá trị cho 01 người tham dự</span>
              </div>
              <div className="flex items-center gap-2">
                {isOnline ? (
                  <>
                    <Video className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="text-indigo-300">Tham gia trực tuyến</span>
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="truncate">{venue}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Ticket Body / Dynamic QR Code Section */}
          <div className="p-6 flex flex-col items-center bg-white text-slate-900">
            <div className="w-full flex items-center justify-between text-xs font-bold text-slate-500 mb-4 px-2">
              <span>Người thụ hưởng:</span>
              <span className="text-indigo-700 truncate max-w-[200px]">{assignedEmail}</span>
            </div>

            {/* Dynamic QR Display with Active Watermark */}
            <div className="relative p-4 bg-slate-50 rounded-3xl border-2 border-indigo-100 shadow-inner flex flex-col items-center">
              <div className="relative bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
                <QRCodeSVG
                  key={qrKey}
                  value={dynamicQrValue}
                  size={200}
                  level="H"
                  marginSize={1}
                  className="rounded-lg transition-transform duration-300"
                />

                {/* Animated scanline effect to prove live screen, not screenshot */}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-500/10 to-transparent pointer-events-none rounded-2xl animate-pulse"></div>
              </div>

              {/* Countdown Progress Bar (30s) */}
              <div className="w-full mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-500 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 animate-spin text-indigo-600" />
                    Làm mới sau:
                  </span>
                  <span className={`font-mono font-black ${secondsLeft <= 5 ? 'text-rose-600' : 'text-indigo-600'}`}>
                    {secondsLeft}s
                  </span>
                </div>

                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-1000 rounded-full ${
                      secondsLeft <= 5 ? 'bg-rose-500' : 'bg-indigo-600'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Anti-Screenshot Security Notice */}
            <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-center w-full">
              <p className="text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Không dùng ảnh chụp màn hình
              </p>
              <p className="text-[10px] text-amber-800/80 font-medium mt-0.5">
                Mã QR xoay vòng liên tục theo chuẩn TOTP. Ảnh chụp tĩnh sẽ bị máy quét từ chối tại cổng.
              </p>
            </div>

            {/* Seat Info Badge */}
            {seatNumber && (
              <div className="mt-4 w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">Vị trí chỗ ngồi:</span>
                <span className="text-base font-black font-mono text-indigo-400">GHẾ {seatNumber}</span>
              </div>
            )}
          </div>

          {/* Cut-out ticket notch effect */}
          <div className="relative h-6 bg-slate-900 flex items-center justify-between px-[-12px]">
            <div className="w-6 h-6 rounded-full bg-slate-950 -ml-3"></div>
            <div className="flex-1 border-t-2 border-dashed border-slate-700 mx-2"></div>
            <div className="w-6 h-6 rounded-full bg-slate-950 -mr-3"></div>
          </div>

          {/* Footer Info */}
          <div className="p-4 bg-slate-900 text-center text-[11px] text-slate-400">
            <p className="font-semibold">Mở trực tiếp trên trình duyệt điện thoại để soát vé</p>
            <p className="text-slate-600 text-[10px] mt-0.5">Hệ sinh thái Quản lý Sự kiện Prestige Planner</p>
          </div>
        </div>
      </main>

      {/* Bottom Legal / Help */}
      <footer className="max-w-md mx-auto w-full text-center text-xs text-slate-500 pb-2">
        <p>Cần hỗ trợ? Vui lòng liên hệ Người mua hoặc Ban tổ chức sự kiện.</p>
      </footer>
    </div>
  );
};

export default GuestTicketViewPage;

