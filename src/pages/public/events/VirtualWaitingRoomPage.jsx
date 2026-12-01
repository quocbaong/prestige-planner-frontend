import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useLocation, Navigate } from 'react-router-dom';
import {
  Video,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Lock,
  ExternalLink,
  Info,
  LogOut,
  Maximize2,
  Minimize2,
  Ticket,
  CheckCircle2,
  Loader2,
  HelpCircle,
  Copy,
  Check
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { liveEventService } from '@/services/events/liveEventService';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';

const getOrCreateSessionId = () => {
  let sid = sessionStorage.getItem('pp_live_session_id');
  if (!sid) {
    sid = 'sess_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
    sessionStorage.setItem('pp_live_session_id', sid);
  }
  return sid;
};

const formatTimePart = (val) => String(Math.max(0, val)).padStart(2, '0');

const VirtualWaitingRoomPage = () => {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading, sessionError, retrySession } = useAuth();

  const [loading, setLoading] = useState(true);
  const [accessData, setAccessData] = useState(null);
  const [meetingSession, setMeetingSession] = useState(null);
  const [error, setError] = useState(null);
  const [isJoining, setIsJoining] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);

  // Time remaining state for COUNTDOWN
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0, isTimeUp: false });

  const roomContainerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const countdownTimerRef = useRef(null);

  const sessionId = useMemo(() => getOrCreateSessionId(), []);

  // 2. Tải và kiểm tra quyền truy cập (Access Check)
  const fetchAccessStatus = async (forceKick = false) => {
    if (!eventId || !user) return;
    try {
      setLoading(true);
      setError(null);
      const res = await liveEventService.checkAccess(eventId, { sessionId, forceKick });
      const data = res?.data || res;
      setAccessData(data);
    } catch (err) {
      console.error('Lỗi kiểm tra quyền vào phòng:', err);
      const status = err.response?.status;
      const message =
        err.response?.data?.message ||
        (status === 403
          ? 'Bạn không sở hữu vé tham dự sự kiện trực tuyến này.'
          : status === 404
          ? 'Không tìm thấy thông tin sự kiện trực tuyến.'
          : 'Không thể kết nối trạm gác cổng bảo mật. Vui lòng thử lại sau.');
      setError({ status, message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !sessionError && user && eventId) {
      fetchAccessStatus();
    }
  }, [authLoading, sessionError, user, eventId]);

  // 3. Đồng hồ đếm ngược (Countdown Timer) khi trạng thái là COUNTDOWN
  useEffect(() => {
    if (!accessData?.opensAt || accessData.status !== 'COUNTDOWN') {
      return;
    }

    const targetTime = new Date(accessData.opensAt).getTime();

    const updateCountdown = () => {
      const now = Date.now();
      const diff = targetTime - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isTimeUp: true });
        // Tự động kiểm tra lại khi hết giờ đếm ngược
        fetchAccessStatus();
      } else {
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        setTimeLeft({ days, hours, minutes, seconds, isTimeUp: false });
      }
    };

    updateCountdown();
    countdownTimerRef.current = setInterval(updateCountdown, 1000);

    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, [accessData?.opensAt, accessData?.status]);

  // 4. Heartbeat duy trì phiên hoạt động khi đã JOINED
  useEffect(() => {
    if (meetingSession && eventId) {
      heartbeatTimerRef.current = setInterval(async () => {
        try {
          await liveEventService.sendHeartbeat(eventId, { sessionId });
        } catch (err) {
          console.warn('Live session heartbeat failed:', err);
        }
      }, 25000);
    }

    return () => {
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
    };
  }, [meetingSession, eventId, sessionId]);

  // 5. Thao tác tham gia phòng họp (Join Meeting)
  const handleJoinMeeting = async (forceKick = false) => {
    try {
      setIsJoining(true);
      const res = await liveEventService.joinMeeting(eventId, {}, { sessionId, forceKick });
      const sessionData = res?.data || res;
      setMeetingSession(sessionData);
      toast.success('Đã xác thực và kích hoạt phòng họp bảo mật!');
    } catch (err) {
      console.error('Lỗi khi tham gia phòng họp:', err);
      const status = err.response?.status;
      const message = err.response?.data?.message || 'Không thể kích hoạt phiên phòng họp. Vui lòng thử lại.';
      if (status === 409 && message.includes('thiết bị khác')) {
        setAccessData(prev => ({ ...prev, status: 'SESSION_CONFLICT' }));
      } else {
        toast.error(message);
      }
    } finally {
      setIsJoining(false);
    }
  };

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    toast.success(`Đã sao chép ${fieldName}`);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      roomContainerRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (sessionError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" className="text-slate-700">{sessionError}</p>
        <button
          type="button"
          onClick={retrySession}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  // 1. Kiểm tra xác thực (Smart Login Redirect)
  if (!authLoading && !user && !sessionError) {
    const queryEmail = new URLSearchParams(location.search).get('email') || '';
    const redirectUrl = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}${
      queryEmail ? `&email=${encodeURIComponent(queryEmail)}` : ''
    }`;
    return <Navigate to={redirectUrl} replace state={{ from: location.pathname + location.search }} />;
  }

  // Trạng thái đang tải xác thực ban đầu
  if (authLoading || (loading && !accessData && !error)) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white px-4">
        <div className="relative flex items-center justify-center mb-6">
          <div className="w-20 h-20 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
          <ShieldCheck className="w-8 h-8 text-indigo-400 absolute" />
        </div>
        <h2 className="text-xl font-bold mb-2">Trạm gác cổng Prestige Planner</h2>
        <p className="text-slate-400 text-sm max-w-sm text-center">
          Đang xác thực thông tin vé và phiên làm việc bảo mật của bạn...
        </p>
      </div>
    );
  }

  // Trạng thái LỖI (Từ chối truy cập / Không sở hữu vé)
  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lock className="w-8 h-8 text-rose-400" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Truy cập bị từ chối</h1>
          <p className="text-rose-300 text-sm font-medium mb-4">{error.message}</p>
          <div className="bg-slate-950/60 rounded-xl p-4 mb-6 border border-slate-800 text-left text-xs text-slate-400 space-y-1.5">
            <div className="flex justify-between">
              <span>Tài khoản hiện tại:</span>
              <strong className="text-slate-200">{user?.email}</strong>
            </div>
            <div className="flex justify-between">
              <span>Mã sự kiện:</span>
              <span className="font-mono text-slate-300">{eventId?.substring(0, 8)}...</span>
            </div>
          </div>
          <p className="text-xs text-slate-400 mb-6 leading-relaxed">
            Nếu bạn đã mua vé hoặc nhận vé bằng email khác, vui lòng đăng nhập bằng đúng tài khoản email đó để hệ thống cấp quyền vào phòng chờ.
          </p>
          <div className="space-y-3">
            <button
              onClick={() => navigate('/login')}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold text-sm transition-all"
            >
              Đổi tài khoản đăng nhập
            </button>
            <button
              onClick={() => navigate('/attendee/tickets')}
              className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium text-sm transition-all"
            >
              Xem vé của tôi
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Trạng thái 3: ĐÃ THAM GIA (JOINED) - Nhúng SDK an toàn trực tiếp
  if (meetingSession) {
    return (
      <div ref={roomContainerRef} className="fixed inset-0 bg-slate-950 flex flex-col z-50 text-white select-none">
        {/* Thanh Header Điều Khiển Phòng Họp */}
        <header className="h-14 bg-slate-900/90 backdrop-blur border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-rose-500/20 border border-rose-500/30 px-2.5 py-1 rounded-full text-xs font-semibold text-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>TRỰC TIẾP</span>
            </div>
            <h1 className="text-sm font-semibold text-slate-100 max-w-md truncate">
              {meetingSession.eventTitle || accessData?.eventTitle || 'Sự kiện trực tuyến'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowInstructions(!showInstructions)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition-all"
            >
              <Info className="w-3.5 h-3.5 text-indigo-400" />
              <span>Thông tin phòng</span>
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition-all"
              title="Toàn màn hình"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setIsLeaveConfirmOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white rounded-lg text-xs font-semibold transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Rời phòng</span>
            </button>
          </div>
        </header>

        {/* Nội dung họp trực tiếp / Iframe SDK */}
        <div className="flex-1 relative bg-slate-950 overflow-hidden flex">
          {/* Iframe nhúng trực tiếp an toàn */}
          <div className="flex-1 h-full relative">
            {meetingSession.meetingUrl ? (
              <iframe
                title="Hội thảo trực tuyến"
                src={meetingSession.meetingUrl}
                allow="camera; microphone; fullscreen; display-capture; autoplay"
                className="w-full h-full border-0"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <Video className="w-16 h-16 text-indigo-400 mb-4 animate-bounce" />
                <h3 className="text-xl font-bold mb-2">Đang kết nối phiên phòng họp bảo mật</h3>
                <p className="text-slate-400 text-sm max-w-md">
                  Vui lòng sử dụng thông tin ID và Mật mã trong bảng điều khiển bên phải nếu ứng dụng phòng họp yêu cầu xác thực.
                </p>
              </div>
            )}
          </div>

          {/* Drawer thông tin phòng & hướng dẫn (Bật/Tắt) */}
          {showInstructions && (
            <aside className="w-80 bg-slate-900 border-l border-slate-800 p-5 flex flex-col gap-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-400" />
                  Xác thực phòng họp
                </h3>
                <button
                  onClick={() => setShowInstructions(false)}
                  className="text-slate-400 hover:text-white text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              {meetingSession.meetingId && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">ID Cuộc họp:</span>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm text-indigo-300 font-bold">{meetingSession.meetingId}</span>
                    <button
                      onClick={() => copyToClipboard(meetingSession.meetingId, 'ID Cuộc họp')}
                      className="text-slate-400 hover:text-white p-1"
                    >
                      {copiedField === 'ID Cuộc họp' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {meetingSession.passcode && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">Mật mã phòng (Passcode):</span>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm text-amber-300 font-bold">{meetingSession.passcode}</span>
                    <button
                      onClick={() => copyToClipboard(meetingSession.passcode, 'Mật mã phòng')}
                      className="text-slate-400 hover:text-white p-1"
                    >
                      {copiedField === 'Mật mã phòng' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {meetingSession.accessInstructions && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">Hướng dẫn từ Ban tổ chức:</span>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                    {meetingSession.accessInstructions}
                  </p>
                </div>
              )}

              <div className="mt-auto p-3 bg-indigo-950/40 border border-indigo-800/40 rounded-xl text-[11px] text-indigo-200/80 leading-relaxed">
                🛡️ Phiên xem của bạn đang được bảo vệ bởi Prestige Planner Live Gatekeeper. Mỗi tài khoản chỉ được xem trên một màn hình duy nhất.
              </div>
            </aside>
          )}
        </div>

        <ConfirmActionModal
          isOpen={isLeaveConfirmOpen}
          onClose={() => setIsLeaveConfirmOpen(false)}
          onConfirm={() => {
            setIsLeaveConfirmOpen(false);
            setMeetingSession(null);
            fetchAccessStatus();
          }}
          actionType="warning"
          badgeText="Xác nhận rời phòng"
          title="Rời phòng họp trực tuyến"
          message="Bạn có chắc chắn muốn rời khỏi phòng họp trực tuyến?"
          description="Bạn có thể tham gia lại từ phòng chờ bất cứ lúc nào trong thời gian sự kiện diễn ra."
          confirmText="Rời phòng"
        />
      </div>
    );
  }

  // Trạng thái xung đột thiết bị (SESSION_CONFLICT)
  if (accessData?.status === 'SESSION_CONFLICT') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full bg-slate-900 border border-amber-500/30 rounded-2xl p-8 shadow-2xl text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <AlertTriangle className="w-8 h-8 text-amber-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">Phát hiện thiết bị khác đang hoạt động</h2>
          <p className="text-slate-300 text-sm mb-6 leading-relaxed">
            Tài khoản của bạn hiện đang xem sự kiện này trên một thiết bị khác. Để đảm bảo tính bảo mật và bản quyền nội dung, hệ thống chỉ cho phép mỗi tài khoản tham gia trên <strong>một thiết bị duy nhất</strong>.
          </p>
          <div className="space-y-3">
            <button
              onClick={() => handleJoinMeeting(true)}
              disabled={isJoining}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2"
            >
              {isJoining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang chuyển quyền sang thiết bị này...</span>
                </>
              ) : (
                <span>Đăng xuất thiết bị cũ &amp; Tiếp tục tại đây</span>
              )}
            </button>
            <button
              onClick={() => navigate('/attendee/tickets')}
              className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium text-sm transition-all"
            >
              Quay về trang Vé của tôi
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Trạng thái 1 (COUNTDOWN) hoặc Trạng thái 2 (READY)
  const isCountdown = accessData?.status === 'COUNTDOWN';
  const isReady = accessData?.status === 'READY';
  const isEnded = accessData?.status === 'ENDED';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between py-10 px-4">
      <div className="max-w-2xl w-full mx-auto">
        {/* Banner huy hiệu bảo mật */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-indigo-500/10 border border-indigo-500/30 rounded-full text-xs font-semibold text-indigo-300">
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
            <span>PHÒNG CHỜ TRỰC TUYẾN • BẢO MẬT CAO (GATED VENUE)</span>
          </div>
        </div>

        {/* Khối chính hiển thị trạng thái */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 md:p-10 shadow-2xl relative overflow-hidden text-center">
          {/* Background Ambient Glow */}
          <div className="absolute -top-24 -left-24 w-72 h-72 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

          {/* Tiêu đề sự kiện */}
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-3 tracking-tight">
            {accessData?.eventTitle || 'Sự kiện trực tuyến'}
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400 mb-8">
            <span className="px-3 py-1 bg-slate-800 rounded-lg border border-slate-700/60 font-medium">
              Nền tảng: <strong className="text-slate-200">{accessData?.platform || 'Zoom / Meet'}</strong>
            </span>
            <span className="px-3 py-1 bg-slate-800 rounded-lg border border-slate-700/60 font-medium flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-indigo-400" />
              Mã vé: <strong className="font-mono text-indigo-300">{accessData?.ticketCode || 'VÉ HỢP LỆ'}</strong>
            </span>
            {accessData?.checkedIn && (
              <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã điểm danh
              </span>
            )}
          </div>

          {/* KHỐI TRẠNG THÁI 1: COUNTDOWN (Đếm ngược) */}
          {isCountdown && (
            <div className="mb-8">
              <div className="text-xs uppercase font-bold tracking-widest text-indigo-400 mb-3 flex items-center justify-center gap-1.5">
                <Clock className="w-4 h-4 animate-spin" />
                CỔNG PHÒNG CHỜ SẼ MỞ SAU
              </div>

              {/* Lưới 4 ô đồng hồ đếm ngược */}
              <div className="grid grid-cols-4 gap-3 max-w-md mx-auto mb-6">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 md:p-4">
                  <div className="text-2xl md:text-4xl font-extrabold text-white font-mono">
                    {formatTimePart(timeLeft.days)}
                  </div>
                  <div className="text-[10px] md:text-xs text-slate-400 mt-1 uppercase font-semibold">Ngày</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 md:p-4">
                  <div className="text-2xl md:text-4xl font-extrabold text-white font-mono">
                    {formatTimePart(timeLeft.hours)}
                  </div>
                  <div className="text-[10px] md:text-xs text-slate-400 mt-1 uppercase font-semibold">Giờ</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 md:p-4">
                  <div className="text-2xl md:text-4xl font-extrabold text-white font-mono">
                    {formatTimePart(timeLeft.minutes)}
                  </div>
                  <div className="text-[10px] md:text-xs text-slate-400 mt-1 uppercase font-semibold">Phút</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 md:p-4">
                  <div className="text-2xl md:text-4xl font-extrabold text-indigo-400 font-mono">
                    {formatTimePart(timeLeft.seconds)}
                  </div>
                  <div className="text-[10px] md:text-xs text-slate-400 mt-1 uppercase font-semibold">Giây</div>
                </div>
              </div>

              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Cổng phòng họp sẽ mở trước giờ bắt đầu {accessData?.opensMinutesBefore || 30} phút. Vui lòng giữ nguyên trang này, nút tham gia sẽ tự động sáng lên khi đến giờ.
              </p>
            </div>
          )}

          {/* KHỐI TRẠNG THÁI 2: READY (Sẵn sàng mở cổng) */}
          {isReady && (
            <div className="mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full text-xs font-semibold text-emerald-400 mb-4 animate-bounce">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>CỔNG PHÒNG HỌP ĐÃ MỞ SẴN SÀNG</span>
              </div>
              <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed mb-6">
                Vé của bạn đã được xác nhận hợp lệ. Bấm nút bên dưới để điểm danh trực tuyến và vào ngay phòng họp hội thảo.
              </p>
            </div>
          )}

          {/* KHỐI TRẠNG THÁI: ENDED (Đã kết thúc) */}
          {isEnded && (
            <div className="mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-800 border border-slate-700 rounded-full text-xs font-semibold text-slate-400 mb-4">
                <span>SỰ KIỆN ĐÃ KẾT THÚC</span>
              </div>
              <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed mb-6">
                Thời gian diễn ra sự kiện trực tuyến này đã kết thúc. Cảm ơn bạn đã đồng hành cùng Prestige Planner.
              </p>
            </div>
          )}

          {/* NÚT THAM GIA PHÒNG HỌP (CTA) */}
          <div className="max-w-md mx-auto">
            {isReady ? (
              <button
                onClick={() => handleJoinMeeting(false)}
                disabled={isJoining}
                className="w-full py-4 px-8 bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-2xl font-bold text-base md:text-lg shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-3 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
              >
                {isJoining ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Đang kích hoạt phòng họp...</span>
                  </>
                ) : (
                  <>
                    <Video className="w-5 h-5" />
                    <span>THAM GIA PHÒNG HỌP NGAY</span>
                  </>
                )}
              </button>
            ) : isCountdown ? (
              <button
                disabled
                className="w-full py-4 px-8 bg-slate-800/80 border border-slate-700/60 text-slate-500 rounded-2xl font-semibold text-base cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 text-slate-500" />
                <span>Chờ đến giờ mở cổng...</span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/attendee/tickets')}
                className="w-full py-3.5 px-6 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium text-sm transition-all"
              >
                Quay lại Vé của tôi
              </button>
            )}
          </div>

          {/* Cam kết bản quyền & Zero Link Leak */}
          <div className="mt-8 pt-6 border-t border-slate-800/80 text-[11px] text-slate-500 flex flex-col md:flex-row items-center justify-center gap-4">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Bảo mật 1 tài khoản / 1 thiết bị
            </span>
            <span className="hidden md:inline">•</span>
            <span className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-indigo-400" />
              Kiểm soát link an toàn trên Web Prestige Planner
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-600 mt-6">
        &copy; 2026 Prestige Planner. Gated Virtual Venue Security Protocol.
      </footer>
    </div>
  );
};

export default VirtualWaitingRoomPage;
