import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { notificationService } from '@/services/core/notificationService';
import {
  Bell,
  MapPin,
  Clock,
  CheckCircle2,
  RefreshCcw,
  ChevronRight,
  Settings,
  AlertTriangle,
  XCircle,
  Briefcase,
  ShieldCheck,
  ShieldAlert,
  X,
  ArrowRight,
  Video,
  Laptop
} from 'lucide-react';

const NotificationDropdown = ({ isOpen, onClose, onNotificationStateChanged }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await notificationService.list();
      setNotifications(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      console.error('Lỗi khi tải thông báo:', err);
      setError('Không thể tải thông báo. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  // Click outside and escape key handling
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      // If modal detail is currently displayed, do not close dropdown
      if (selectedNotif) return;

      // If clicking inside the dropdown, do nothing
      if (dropdownRef.current && dropdownRef.current.contains(event.target)) {
        return;
      }

      // If clicking on a trigger button that controls this dropdown, let the button handle it
      if (event.target.closest('[data-notification-trigger]')) {
        return;
      }

      onClose?.();
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (selectedNotif) {
          setSelectedNotif(null);
        } else {
          onClose?.();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, selectedNotif]);

  // Auto close dropdown on route navigation
  useEffect(() => {
    if (isOpen) {
      onClose?.();
    }
  }, [location.pathname]);

  if (!isOpen) return null;

  const handleSelectNotif = async (notif) => {
    setSelectedNotif(notif);
    if (notif.unread) {
      try {
        await notificationService.markRead(notif.id);
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, unread: false, isNew: false } : n));
        onNotificationStateChanged?.();
      } catch (error) {
        console.error('Lỗi khi đánh dấu đã đọc:', error);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (!notifications.some(notification => notification.unread)) return;
    try {
      await notificationService.markAllRead();
      setNotifications(prev => prev.map(notification => ({ ...notification, unread: false, isNew: false })));
      onNotificationStateChanged?.();
    } catch (error) {
      console.error('Lỗi khi đánh dấu tất cả đã đọc:', error);
    }
  };

  const getIcon = (type, notif) => {
    if (notif?.isOnline || notif?.actionLabel === 'VÀO PHÒNG CHỜ') {
      return <Video className="w-4 h-4 text-sky-600" />;
    }
    switch(type) {
      case 'location': return <MapPin className="w-4 h-4 text-indigo-600" />;
      case 'reminder': return <Clock className="w-4 h-4 text-purple-600" />;
      case 'approval': return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'update': return <RefreshCcw className="w-4 h-4 text-amber-600" />;
      case 'revision': return <AlertTriangle className="w-4 h-4 text-amber-600" />;
      case 'reject': case 'rejection': return <XCircle className="w-4 h-4 text-rose-600" />;
      case 'service': return <Briefcase className="w-4 h-4 text-blue-600" />;
      case 'UPGRADE_REQUEST': return <ShieldCheck className="w-4 h-4 text-indigo-600" />;
      case 'ROLE_REVOCATION': return <ShieldAlert className="w-4 h-4 text-amber-600" />;
      default: return <Bell className="w-4 h-4 text-primary" />;
    }
  };

  const getBgColor = (type, notif) => {
    if (notif?.isOnline || notif?.actionLabel === 'VÀO PHÒNG CHỜ') {
      return 'bg-sky-50';
    }
    switch(type) {
      case 'location': return 'bg-indigo-50';
      case 'reminder': return 'bg-purple-50';
      case 'approval': return 'bg-emerald-50';
      case 'update': return 'bg-amber-50';
      case 'revision': return 'bg-amber-50';
      case 'reject': case 'rejection': return 'bg-rose-50';
      case 'service': return 'bg-blue-50';
      case 'UPGRADE_REQUEST': return 'bg-indigo-50';
      case 'ROLE_REVOCATION': return 'bg-amber-50';
      default: return 'bg-primary/5';
    }
  };

  const handleViewAll = () => {
    onClose?.();
    if (location.pathname.startsWith('/admin')) {
      navigate('/admin/notifications');
    } else if (location.pathname.startsWith('/attendee')) {
      navigate('/attendee/notifications');
    } else if (location.pathname.startsWith('/organizer')) {
      navigate('/organizer/notifications');
    } else if (location.pathname.startsWith('/vendor')) {
      navigate('/vendor/notifications');
    } else {
      navigate('/attendee/notifications');
    }
  };

  return (
    <>
      <div
        ref={dropdownRef}
        aria-busy={loading}
        className="absolute top-[calc(100%+12px)] -right-12 w-[400px] bg-white rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-slate-100 overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-300 z-[101]"
      >
        {/* Arrow */}
        <div className="absolute -top-2 right-16 w-4 h-4 bg-white border-l border-t border-slate-100 rotate-45"></div>

        {/* Header */}
        <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
             <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Thông báo</h3>
             <span className="bg-primary text-white text-[10px] font-black px-2 py-0.5 rounded-full">
               {notifications.filter(n => n.unread).length} MỚI
             </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              if (location.pathname.startsWith('/admin')) {
                navigate('/admin/settings');
              } else if (location.pathname.startsWith('/attendee')) {
                navigate('/attendee/settings');
              } else if (location.pathname.startsWith('/organizer')) {
                navigate('/organizer/settings');
              } else if (location.pathname.startsWith('/vendor')) {
                navigate('/vendor/settings');
              }
            }}
            title="Cài đặt"
            className="text-slate-400 hover:text-primary transition-colors cursor-pointer"
          >
             <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Notifications List */}
        <div className="max-h-[480px] overflow-y-auto no-scrollbar">
          {error ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-10 h-10 bg-rose-50 rounded-2xl flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
              </div>
              <p className="text-xs font-semibold text-slate-600">{error}</p>
              <button
                type="button"
                onClick={fetchNotifications}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-[11px] font-black uppercase tracking-wider hover:bg-primary-hover transition-colors cursor-pointer"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          ) : notifications.length === 0 && !loading ? (
            <div className="p-8 text-center">
              <p className="text-xs font-semibold text-slate-400">Không có thông báo nào.</p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleSelectNotif(notif)}
                className="p-6 border-b border-slate-50 hover:bg-slate-50 transition-all cursor-pointer group relative flex items-start gap-4"
              >
                {notif.isNew && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary"></div>
                )}

                <div className={`w-10 h-10 ${getBgColor(notif.type, notif)} rounded-2xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110`}>
                    {getIcon(notif.type, notif)}
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <h4 className="text-[13px] font-black text-slate-800 group-hover:text-primary transition-colors truncate">{notif.title}</h4>
                      {notif.isOnline && (
                        <span className="shrink-0 text-[9px] font-black uppercase tracking-wider text-sky-700 bg-sky-100/90 px-1.5 py-0.5 rounded">
                          Trực tuyến
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold shrink-0">{notif.time}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-relaxed line-clamp-2">
                    {notif.description || notif.subtitle}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white">
          <button
            onClick={handleMarkAllRead}
            className="w-full mb-2 py-3 text-slate-500 hover:text-primary text-[10px] font-black uppercase tracking-[0.15em] rounded-2xl transition-all"
          >
            Đánh dấu tất cả đã đọc
          </button>
          <button
            onClick={handleViewAll}
            className="w-full py-4 bg-slate-50 hover:bg-primary/5 text-primary text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl transition-all flex items-center justify-center gap-2"
          >
             Xem tất cả thông báo
             <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Detail Modal Overlay */}
      {selectedNotif && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedNotif(null);
          }}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="bg-white w-full max-w-[420px] rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-2xl shadow-slate-900/15 flex flex-col gap-4 animate-in zoom-in-95 slide-in-from-bottom-2 duration-200">

            {/* Header: Icon + Status tag on left, Close button on right */}
            <div className="flex items-center justify-between pb-0.5">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 ${getBgColor(selectedNotif.type, selectedNotif)} rounded-xl flex items-center justify-center shrink-0 shadow-2xs`}>
                  {getIcon(selectedNotif.type, selectedNotif)}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                      selectedNotif.isNew ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {selectedNotif.isNew ? 'Mới' : 'Đã xem'}
                    </span>
                    {selectedNotif.isOnline && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 flex items-center gap-1">
                        <Video className="w-2.5 h-2.5" />
                        Trực tuyến
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {selectedNotif.time}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition flex items-center justify-center cursor-pointer active:scale-95"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Title */}
            <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug">
              {selectedNotif.title}
            </h3>

            {/* Content Preview Box */}
            <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-100 text-slate-600 text-xs sm:text-[13px] leading-relaxed font-medium">
              {selectedNotif.description || selectedNotif.subtitle}
            </div>

            {/* Location info if present */}
            {selectedNotif.location && (
              <div className="flex items-center gap-2 text-xs font-bold text-slate-600 bg-indigo-50/60 border border-indigo-100/60 p-2.5 rounded-xl">
                <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">Địa điểm: {selectedNotif.location}</span>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center gap-2.5 pt-1">
              {selectedNotif.actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNotif(null);
                    onClose?.();
                    if (selectedNotif.actionLabel === 'XEM DỊCH VỤ' || selectedNotif.actionLabel === 'BỔ SUNG THÔNG TIN') {
                      navigate('/vendor/services');
                    } else if (selectedNotif.actionLabel === 'KIỂM DUYỆT') {
                      navigate('/admin/services');
                    } else if (selectedNotif.actionLabel === 'VÀO PHÒNG CHỜ') {
                      const eventId = selectedNotif.eventId || selectedNotif.data?.eventId;
                      if (eventId) {
                        navigate(`/events/${eventId}/room`);
                      } else {
                        navigate('/attendee/tickets');
                      }
                    } else if (selectedNotif.actionLabel === 'CHI TIẾT VÉ') {
                      navigate('/attendee/tickets');
                    } else if (selectedNotif.actionLabel === 'XEM PHẢN HỒI') {
                      navigate('/support');
                    }
                  }}
                  className={`flex-1 py-2.5 px-4 ${
                    selectedNotif.actionLabel === 'VÀO PHÒNG CHỜ'
                      ? 'bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white shadow-indigo-200'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200'
                  } font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer`}
                >
                  {selectedNotif.actionLabel === 'VÀO PHÒNG CHỜ' ? (
                    <Video className="w-3.5 h-3.5" />
                  ) : null}
                  <span>
                    {selectedNotif.actionLabel === 'CHI TIẾT VÉ' ? 'Xem vé ngay' : selectedNotif.actionLabel === 'VÀO PHÒNG CHỜ' ? 'Vào phòng chờ sự kiện' : selectedNotif.actionLabel}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className={`py-2.5 px-4 font-bold text-xs rounded-xl transition-all active:scale-95 cursor-pointer ${
                  selectedNotif.actionLabel ? 'bg-slate-100 hover:bg-slate-200 text-slate-600' : 'w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-black'
                }`}
              >
                Đóng
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default NotificationDropdown;
