import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import {
  QrCode,
  WifiOff,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Calendar,
  MapPin,
  RefreshCw,
  ArrowLeft,
  Users,
} from 'lucide-react';
import { checkinService } from '@/services/organizer/checkinService';
import {
  filterEligibleEvents,
  label as getWindowLabel,
  isCheckinOpen,
  formatTimeHHmm,
} from '@/lib/checkin/checkinWindow';
import {
  mapCheckinResponse,
  mapCheckinError,
  shouldIgnore,
  isNetworkError,
} from '@/lib/checkin/scanResult';

const RESULT_DISPLAY_MS = 2000;

const TONE_STYLES = {
  green: {
    container: 'bg-emerald-600 text-white border-emerald-500',
    badge: 'bg-emerald-500/40 text-white',
    Icon: CheckCircle2,
  },
  yellow: {
    container: 'bg-amber-500 text-slate-950 border-amber-400',
    badge: 'bg-amber-600/20 text-slate-950',
    Icon: AlertTriangle,
  },
  red: {
    container: 'bg-rose-600 text-white border-rose-500',
    badge: 'bg-rose-500/40 text-white',
    Icon: XCircle,
  },
};

function stopVideoElement(videoEl) {
  const stream = videoEl?.srcObject;
  if (stream && typeof stream.getTracks === 'function') {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
}

const OrganizerCheckinPage = () => {
  const [events, setEvents] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [metrics, setMetrics] = useState({ activeTickets: 0, checkedInTickets: 0 });
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  const [cameraError, setCameraError] = useState('');
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const isPendingRef = useRef(false);
  const isShowingResultRef = useRef(false);
  const isOfflineRef = useRef(isOffline);
  const lastScanRef = useRef(null);
  const resultTimerRef = useRef(null);

  useEffect(() => {
    isOfflineRef.current = isOffline;
  }, [isOffline]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => {
      setIsOffline(true);
      setScanResult(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const fetchEventsAndPolicy = useCallback(async () => {
    try {
      setLoadError('');
      const [rawEvents, policyData] = await Promise.all([
        checkinService.getOrganizerEvents(),
        checkinService.getCheckInPolicy(),
      ]);
      setEvents(filterEligibleEvents(rawEvents));
      setPolicy(policyData);
    } catch (error) {
      if (isNetworkError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setIsOffline(true);
      } else {
        setLoadError('Không thể tải danh sách sự kiện hoặc chính sách check-in.');
      }
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    fetchEventsAndPolicy();
  }, [fetchEventsAndPolicy]);

  const refreshMetrics = useCallback(async (eventId) => {
    if (!eventId) return;
    try {
      const data = await checkinService.getEventTicketMetrics(eventId);
      setMetrics({
        activeTickets: Number(data?.activeTickets ?? 0),
        checkedInTickets: Number(data?.checkedInTickets ?? 0),
      });
    } catch (error) {
      if (isNetworkError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setIsOffline(true);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedEvent?.id) {
      refreshMetrics(selectedEvent.id);
    }
  }, [selectedEvent?.id, refreshMetrics]);

  const clearResultTimer = useCallback(() => {
    if (resultTimerRef.current) {
      clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
  }, []);

  const scheduleResultReset = useCallback(() => {
    clearResultTimer();
    isShowingResultRef.current = true;
    resultTimerRef.current = setTimeout(() => {
      setScanResult(null);
      isShowingResultRef.current = false;
      resultTimerRef.current = null;
    }, RESULT_DISPLAY_MS);
  }, [clearResultTimer]);

  const handleDecodedText = useCallback(
    async (rawText, eventId) => {
      if (isOfflineRef.current || isPendingRef.current || isShowingResultRef.current) {
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOffline(true);
        return;
      }
      if (shouldIgnore(rawText, lastScanRef.current, Date.now())) {
        return;
      }

      lastScanRef.current = { payload: rawText, atMs: Date.now() };
      isPendingRef.current = true;
      setIsProcessing(true);

      try {
        const result = await checkinService.checkIn(eventId, rawText);
        setScanResult(mapCheckinResponse(result));
        refreshMetrics(eventId);
        scheduleResultReset();
      } catch (error) {
        if (isNetworkError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          setIsOffline(true);
          setScanResult(null);
          isShowingResultRef.current = false;
        } else {
          setScanResult(mapCheckinError(error));
          scheduleResultReset();
        }
      } finally {
        isPendingRef.current = false;
        setIsProcessing(false);
      }
    },
    [refreshMetrics, scheduleResultReset]
  );

  useEffect(() => {
    const eventId = selectedEvent?.id;
    const videoEl = videoRef.current;

    if (!eventId || isOffline || !videoEl) {
      return undefined;
    }

    let cancelled = false;
    const reader = new BrowserQRCodeReader();

    const startScanner = async () => {
      try {
        setCameraError('');
        const controls = await reader.decodeFromVideoDevice(undefined, videoEl, (result) => {
          if (cancelled || !result) return;
          handleDecodedText(result.getText(), eventId);
        });
        if (cancelled) {
          controls?.stop();
          stopVideoElement(videoEl);
          return;
        }
        controlsRef.current = controls;
      } catch (err) {
        if (cancelled) return;
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Trình duyệt chưa được cấp quyền camera. Vui lòng cho phép truy cập camera rồi thử lại.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('Không tìm thấy camera trên thiết bị này.');
        } else {
          setCameraError('Không thể khởi động camera. Vui lòng kiểm tra thiết bị và thử lại.');
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      stopVideoElement(videoEl);
      clearResultTimer();
      isPendingRef.current = false;
      isShowingResultRef.current = false;
    };
  }, [selectedEvent?.id, isOffline, cameraRetryKey, handleDecodedText, clearResultTimer]);

  const handleSelectEvent = (event) => {
    if (!policy || !isCheckinOpen(event, policy, new Date())) return;
    lastScanRef.current = null;
    setScanResult(null);
    setCameraError('');
    setSelectedEvent(event);
  };

  const handleBackToEvents = () => {
    clearResultTimer();
    isPendingRef.current = false;
    isShowingResultRef.current = false;
    lastScanRef.current = null;
    setScanResult(null);
    setCameraError('');
    setSelectedEvent(null);
  };

  const checkedInCount = metrics.checkedInTickets;
  const totalCount = metrics.activeTickets + metrics.checkedInTickets;
  const now = new Date();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Soát vé QR
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Quét mã QR động của người tham dự bằng camera
              </p>
            </div>
          </div>

          {selectedEvent && (
            <button
              type="button"
              onClick={handleBackToEvents}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Đổi sự kiện
            </button>
          )}
        </div>

        {isOffline && (
          <div
            role="alert"
            className="flex items-center gap-3 p-4 rounded-2xl bg-rose-600 text-white shadow-md"
          >
            <WifiOff className="w-6 h-6 shrink-0" />
            <div>
              <p className="font-black text-base">Mất kết nối – không thể soát vé</p>
              <p className="text-xs text-rose-100">
                Quét vé yêu cầu kết nối mạng trực tiếp với máy chủ. Vui lòng kiểm tra lại Internet.
              </p>
            </div>
          </div>
        )}

        {!selectedEvent ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Chọn sự kiện đang mở check-in
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Chỉ hiển thị các sự kiện offline chưa huỷ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoadingEvents(true);
                  fetchEventsAndPolicy();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Làm mới
              </button>
            </div>

            {loadingEvents ? (
              <div className="p-10 flex justify-center">
                <div className="w-8 h-8 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
              </div>
            ) : loadError ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-rose-600">{loadError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoadingEvents(true);
                    fetchEventsAndPolicy();
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700"
                >
                  Thử lại
                </button>
              </div>
            ) : events.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Chưa có sự kiện offline nào khả dụng để soát vé.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {events.map((event) => {
                  const statusLabel = policy ? getWindowLabel(event, policy, now) : 'Đã đóng';
                  const open = policy ? isCheckinOpen(event, policy, now) : false;

                  return (
                    <li key={event.id}>
                      <button
                        type="button"
                        disabled={!open}
                        onClick={() => handleSelectEvent(event)}
                        className={`w-full text-left p-5 flex items-center justify-between gap-4 transition-colors ${
                          open
                            ? 'hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 cursor-pointer'
                            : 'opacity-55 cursor-not-allowed bg-slate-50/50 dark:bg-slate-900/50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {event.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {event.startDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {formatTimeHHmm(event.startDate)}
                              </span>
                            )}
                            {event.venue && (
                              <span className="inline-flex items-center gap-1 truncate">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                {event.venue}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${
                            open
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Đang soát vé
                </p>
                <h2 className="text-lg font-black text-slate-900 dark:text-white truncate">
                  {selectedEvent.title}
                </h2>
              </div>

              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-black text-sm">
                <Users className="w-4 h-4" />
                <span>
                  Đã vào {checkedInCount} / {totalCount}
                </span>
              </div>
            </div>

            {scanResult && (() => {
              const style = TONE_STYLES[scanResult.tone] || TONE_STYLES.red;
              const Icon = style.Icon;
              return (
                <div
                  role="status"
                  className={`rounded-2xl border p-6 shadow-lg flex items-center gap-4 ${style.container}`}
                >
                  <Icon className="w-10 h-10 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xl font-black tracking-tight">{scanResult.title}</p>
                    {scanResult.detail && (
                      <p className="text-sm font-semibold opacity-95 mt-0.5 truncate">
                        {scanResult.detail}
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="relative bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-sm aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              {isOffline ? (
                <div className="absolute inset-0 z-10 bg-slate-900 flex items-center justify-center p-6 text-center text-white">
                  <div className="space-y-2">
                    <WifiOff className="w-10 h-10 mx-auto text-rose-400" />
                    <p className="font-bold">Camera tạm dừng do mất kết nối mạng</p>
                  </div>
                </div>
              ) : cameraError ? (
                <div className="absolute inset-0 z-10 bg-slate-900 flex items-center justify-center p-6 text-center text-white">
                  <div className="space-y-4 max-w-sm">
                    <CameraOff className="w-10 h-10 mx-auto text-rose-400" />
                    <p className="text-sm font-medium text-slate-200">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraError('');
                        setCameraRetryKey((k) => k + 1);
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
                    >
                      Thử mở lại camera
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-56 h-56 border-2 border-white/80 rounded-2xl shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                  </div>
                  {isProcessing && (
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-950/80 text-white text-xs font-bold">
                      Đang kiểm tra vé...
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrganizerCheckinPage;
