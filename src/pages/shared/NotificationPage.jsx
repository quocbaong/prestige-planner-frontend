import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { notificationService } from '@/services/core/notificationService';
import {
  Bell,
  MapPin,
  Clock,
  Calendar as CalendarIcon,
  CheckCircle2,
  QrCode,
  ChevronRight,
  MoreHorizontal,
  RefreshCcw,
  ArrowRight,
  Filter,
  AlertTriangle,
  XCircle,
  Briefcase,
  ShieldCheck,
  ShieldAlert,
  X,
  Video,
  Laptop
} from 'lucide-react';

const NotificationPage = () => {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState('all');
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
      setError('Không thể tải danh sách thông báo. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const handleNotificationState = () => fetchNotifications();
    window.addEventListener('notification_state_changed', handleNotificationState);
    window.addEventListener('storage', handleNotificationState);
    return () => {
      window.removeEventListener('notification_state_changed', handleNotificationState);
      window.removeEventListener('storage', handleNotificationState);
    };
  }, []);

  const unreadCount = notifications.filter(n => n.unread).length;

  const filters = [
    { id: 'all', label: 'Tất cả' },
    { id: 'unread', label: `Chưa đọc (${unreadCount})` },
    { id: 'calendar', label: 'Cập nhật lịch' },
    { id: 'confirmation', label: 'Xác nhận' }
  ];

  const filteredNotifications = notifications.filter(notif => {
    if (activeFilter === 'unread') return notif.unread;
    if (activeFilter === 'calendar') return notif.type === 'location' || notif.type === 'reminder' || notif.type === 'update';
    if (activeFilter === 'confirmation') return notif.type === 'approval';
    return true;
  });

  const handleSelectNotification = async (notif) => {
    setSelectedNotif(notif);
    if (notif.unread) {
      try {
        await notificationService.markRead(notif.id);
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, unread: false, isNew: false } : n));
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
    } catch (error) {
      console.error('Lỗi khi đánh dấu tất cả đã đọc:', error);
    }
  };

  const getIcon = (type, notif) => {
    if (notif?.isOnline || notif?.actionLabel === 'VÀO PHÒNG CHỜ') {
      return <Video className="w-6 h-6 text-sky-600" />;
    }
    switch(type) {
      case 'location': return <MapPin className="w-6 h-6 text-indigo-600" />;
      case 'reminder': return <Clock className="w-6 h-6 text-purple-600" />;
      case 'approval': return <CheckCircle2 className="w-6 h-6 text-emerald-600" />;
      case 'update': return <RefreshCcw className="w-6 h-6 text-slate-500" />;
      case 'revision': return <AlertTriangle className="w-6 h-6 text-amber-600" />;
      case 'reject': case 'rejection': return <XCircle className="w-6 h-6 text-rose-600" />;
      case 'service': return <Briefcase className="w-6 h-6 text-blue-600" />;
      case 'UPGRADE_REQUEST': return <ShieldCheck className="w-6 h-6 text-indigo-600" />;
      case 'ROLE_REVOCATION': return <ShieldAlert className="w-6 h-6 text-amber-600" />;
      default: return <Bell className="w-6 h-6 text-indigo-600" />;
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
      case 'update': return 'bg-slate-100';
      case 'revision': return 'bg-amber-50';
      case 'reject': case 'rejection': return 'bg-rose-50';
      case 'service': return 'bg-blue-50';
      case 'UPGRADE_REQUEST': return 'bg-indigo-50';
      case 'ROLE_REVOCATION': return 'bg-amber-50';
      default: return 'bg-indigo-50/20';
    }
  };

  return (
    <div aria-busy={loading} className="flex flex-col h-full bg-[#f8fafc] font-sans overflow-hidden">
      {/* Header Section */}
      <div className="bg-white border-b border-slate-100 px-10 py-10 flex-shrink-0">
        <div className="max-w-[1200px] mx-auto">
          <h1 className="text-4xl font-black text-indigo-600 tracking-tight mb-2">Trung tâm Thông báo</h1>
          <p className="text-slate-400 font-bold text-sm">Theo dõi cập nhật quan trọng từ các sự kiện của bạn.</p>

          <div className="flex items-center gap-3 mt-8">
            {filters.map(filter => (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id)}
                className={`px-6 py-2.5 rounded-full text-sm font-black transition-all duration-300 ${
                  activeFilter === filter.id
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                {filter.label}
              </button>
            ))}
            <button
              onClick={handleMarkAllRead}
              className="ml-auto px-4 py-2.5 rounded-full text-sm font-black text-slate-500 bg-slate-100 hover:bg-slate-200"
            >
              Đánh dấu tất cả đã đọc
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto no-scrollbar bg-slate-50/50">
        <div className="max-w-[1000px] mx-auto p-10 space-y-4">
          {error ? (
            <div className="bg-white rounded-[32px] p-10 border border-rose-100 text-center space-y-4">
              <div className="w-14 h-14 bg-rose-50 rounded-[20px] flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-slate-800">Không thể tải thông báo</h3>
                <p className="text-sm text-slate-500 font-medium">{error}</p>
              </div>
              <button
                type="button"
                onClick={fetchNotifications}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-widest transition-all cursor-pointer"
              >
                <RefreshCcw className="w-4 h-4" />
                Thử lại
              </button>
            </div>
          ) : (
            <>
              {filteredNotifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => handleSelectNotification(notif)}
              className={`relative group bg-white rounded-[32px] p-8 border-2 transition-all duration-500 hover:shadow-xl hover:-translate-y-1 flex items-start gap-6 cursor-pointer ${
                notif.unread ? 'border-indigo-600/30' : 'border-white'
              }`}
            >
              {/* Status Badge */}
              {notif.isNew && (
                <span className="absolute top-6 right-8 bg-indigo-100 text-indigo-600 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                  Mới
                </span>
              )}
              {!notif.unread && !notif.isNew && (
                <span className="absolute top-6 right-8 text-slate-300 text-[10px] font-black uppercase tracking-widest">
                  Đã đọc
                </span>
              )}

              {/* Icon Container */}
              <div className={`w-14 h-14 ${getBgColor(notif.type, notif)} rounded-[20px] flex items-center justify-center flex-shrink-0 shadow-sm transition-transform duration-500 group-hover:scale-110`}>
                {getIcon(notif.type, notif)}
              </div>

              {/* Text Content */}
              <div className="flex-1 pt-1">
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-lg font-black text-slate-800 group-hover:text-indigo-600 transition-colors">
                    {notif.title}
                  </h3>
                  {notif.isOnline && (
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 flex items-center gap-1">
                      <Video className="w-2.5 h-2.5" />
                      Trực tuyến
                    </span>
                  )}
                </div>
                <p className="text-slate-500 text-[13px] leading-relaxed font-medium max-w-[80%]">
                  {notif.description}
                </p>

                {/* Footer Info & Actions */}
                <div className="flex items-center justify-between mt-6">
                  <div className="flex items-center gap-5 text-[11px] font-bold text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{notif.time || notif.date}</span>
                    </div>
                    {notif.location && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{notif.location}</span>
                      </div>
                    )}
                  </div>

                  {notif.actionLabel && (
                    <button className="flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] hover:opacity-70 transition-opacity">
                      {notif.actionLabel}
                    </button>
                  )}
                </div>
              </div>

              {/* Gradient Border Overlay for Unread */}
              {notif.unread && (
                <div className="absolute inset-0 rounded-[32px] pointer-events-none border-2 border-indigo-600 opacity-0 group-hover:opacity-10 transition-opacity"></div>
              )}
            </div>
          ))}

          {/* Load More */}
          <div className="pt-10 pb-20 flex flex-col items-center gap-4">
            <button className="bg-white px-10 py-4 rounded-2xl border border-slate-100 font-bold text-sm text-indigo-600 shadow-sm hover:shadow-md transition-all">
              Tải thêm thông báo
            </button>
            <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest">
              Hiển thị {filteredNotifications.length} trên tổng số {notifications.length} thông báo
            </p>
          </div>
            </>
          )}
        </div>
      </div>

      {/* Floating Action Button (FAB) - For marking all as read or settings */}
      <button className="fixed bottom-10 right-10 w-16 h-16 bg-indigo-600 text-white rounded-2xl shadow-2xl shadow-indigo-300 flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-50">
         <Filter className="w-6 h-6" />
      </button>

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
                      selectedNotif.unread ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {selectedNotif.unread ? 'Mới' : 'Đã xem'}
                    </span>
                    {selectedNotif.isOnline && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 flex items-center gap-1">
                        <Video className="w-2.5 h-2.5" />
                        Trực tuyến
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {selectedNotif.time || selectedNotif.date}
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
              {selectedNotif.description}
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
    </div>
  );
};

export default NotificationPage;
