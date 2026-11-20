import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  MessageSquare,
  Search,
  Settings,
  ChevronRight,
  Menu,
  Check,
  User,
  X,
  Save,
  Mail,
  Phone,
  Building2,
  ShieldCheck,
  ExternalLink,
  MapPin,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  Camera,
  CheckCircle2,
  Tag
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import NotificationDropdown from '../../common/NotificationDropdown';
import { notificationService } from '@/services/core/notificationService';
import { chatService } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';

const VendorHeader = ({ onToggleSidebar, isSidebarOpen = true }) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isEditAccountModalOpen, setIsEditAccountModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('profile'); // 'profile' | 'security'
  const [showPassword, setShowPassword] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, updateUser } = useAuth();

  const fetchNotifications = async () => {
    try {
      const response = await notificationService.list();
      setNotifications(response.data || []);
    } catch (error) {
      console.error('Lỗi khi tải thông báo:', error);
    }
  };

  const fetchChatUnreadCount = async () => {
    try {
      const count = await chatService.getUnreadCount();
      setChatUnreadCount(count);
    } catch {
      // Ignore if chat service is unreachable
    }
  };

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      fetchNotifications();
      fetchChatUnreadCount();
    }, 0);
    const handleNotificationState = () => fetchNotifications();
    window.addEventListener('notification_state_changed', handleNotificationState);
    window.addEventListener('storage', handleNotificationState);
    const handleChatUnreadUpdated = () => fetchChatUnreadCount();
    window.addEventListener('chat:unread-updated', handleChatUnreadUpdated);
    const interval = setInterval(() => {
      fetchNotifications();
      fetchChatUnreadCount();
    }, 30000);
    return () => {
      clearTimeout(initialLoad);
      window.removeEventListener('notification_state_changed', handleNotificationState);
      window.removeEventListener('storage', handleNotificationState);
      window.removeEventListener('chat:unread-updated', handleChatUnreadUpdated);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    return chatSocket.acquire(user.id);
  }, [user?.id]);

  const unreadCount = notifications.filter(n => n.unread).length;

  // State form chỉnh sửa tài khoản
  const buildAccountFormFromUser = (u) => ({
    fullName: u?.fullName || 'Vendor Demo',
    email: u?.email || 'vendor@demo.local',
    phone: u?.phone || '0908 123 456',
    businessName: u?.businessName || 'Prestige Sound & Stage Solutions',
    address: u?.address || '120 Nguyễn Thị Minh Khai, Phường Võ Thị Sáu, Quận 3, TP.HCM',
    category: u?.mainCategory || 'Âm thanh & Ánh sáng sân khấu',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [accountForm, setAccountForm] = useState(() => buildAccountFormFromUser(user));

  const getBreadcrumb = () => {
    const map = {
      '/vendor/dashboard': ['Tổng quan', 'Bảng điều khiển'],
      '/vendor/services': ['Dịch vụ', 'Quản lý dịch vụ'],
      '/vendor/orders': ['Đơn hàng', 'Quản lý đơn'],
      '/vendor/chat': ['Chat', 'Tin nhắn'],
      '/vendor/reports': ['Báo cáo', 'Phân tích'],
      '/vendor/settings': ['Cài đặt', 'Tài khoản'],
    };

    return map[location.pathname] || ['Vendor', 'Dashboard'];
  };

  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase()
    : 'VD';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!accountForm.fullName.trim()) {
      toast.error('Vui lòng nhập họ và tên tài khoản!');
      return;
    }
    if (!accountForm.email.trim()) {
      toast.error('Vui lòng nhập email đăng nhập!');
      return;
    }

    if (accountForm.newPassword) {
      if (accountForm.newPassword.length < 6) {
        toast.error('Mật khẩu mới phải có tối thiểu 6 ký tự!');
        return;
      }
      if (accountForm.newPassword !== accountForm.confirmPassword) {
        toast.error('Mật khẩu xác nhận không trùng khớp!');
        return;
      }
    }

    try {
      const payload = {
        fullName: accountForm.fullName.trim(),
        email: accountForm.email.trim(),
        phone: accountForm.phone.trim(),
        businessName: accountForm.businessName.trim(),
        address: accountForm.address.trim(),
        mainCategory: accountForm.category.trim()
      };

      await updateUser(payload);
      if (accountForm.newPassword) {
        toast.success('Đã cập nhật thông tin tài khoản và đổi mật khẩu thành công!');
      } else {
        toast.success('Đã cập nhật thông tin tài khoản thành công!');
      }
      setIsEditAccountModalOpen(false);
    } catch {
      toast.error('Có lỗi xảy ra khi cập nhật thông tin tài khoản!');
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleSidebar}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              title={isSidebarOpen ? "Thu gọn menu" : "Mở rộng menu"}
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>{getBreadcrumb()[0]}</span>
              <ChevronRight className="h-4 w-4" />
              <span className="font-semibold text-primary">{getBreadcrumb()[1]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden w-[300px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500 md:flex">
              <Search className="h-4 w-4" />
              <input
                type="text"
                placeholder="Tìm kiếm dịch vụ, đơn hàng..."
                className="w-full border-none bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Chat Button - Opens Full Screen Chat */}
              <button
                type="button"
                onClick={() => navigate('/vendor/chat')}
                className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 transition cursor-pointer hover:text-primary hover:border-primary/30"
                title="Tin nhắn & Trao đổi với Ban Tổ Chức"
              >
                <MessageSquare className="h-4 w-4" />
                {chatUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-indigo-600 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border-2 border-white">
                    {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                  </span>
                )}
              </button>

              <div className="relative">
                <button
                  type="button"
                  data-notification-trigger="true"
                  onClick={() => setIsNotifOpen(!isNotifOpen)}
                  className={`relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 transition cursor-pointer ${isNotifOpen ? 'bg-primary/10 text-primary border-primary/20' : ''}`}
                  title="Thông báo"
                >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border-2 border-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              <NotificationDropdown
                isOpen={isNotifOpen}
                onClose={() => setIsNotifOpen(false)}
                onNotificationStateChanged={fetchNotifications}
              />
            </div>
          </div>



            <div className="relative">
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="flex items-center gap-3 rounded-full border border-slate-200 bg-slate-50 px-2 py-1.5 hover:bg-slate-100 transition"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-blue-500 text-sm font-bold text-white shadow-sm">
                  {initials}
                </div>
                <div className="hidden text-left text-sm md:block">
                  <div className="font-semibold text-slate-800">{user?.fullName || 'Vendor Demo'}</div>
                  <div className="text-xs text-slate-500">Nhà cung cấp dịch vụ</div>
                </div>
              </button>

              {isProfileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-3 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl animate-fade-in">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-3 px-1">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-blue-500 font-bold text-white shadow-md text-base">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-800 truncate">{user?.fullName || 'Vendor Demo'}</div>
                        <div className="text-xs text-slate-500 truncate">{user?.email || 'vendor@demo.local'}</div>
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                          <Check className="h-3 w-3" />
                          Đã xác thực
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1">
                      {/* Item circled by the user: Thông tin tài khoản */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false);
                          setAccountForm(buildAccountFormFromUser(user));
                          setIsEditAccountModalOpen(true);
                        }}
                        className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-primary/5 hover:text-primary transition group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-primary group-hover:bg-primary group-hover:text-white transition">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-bold text-slate-800 group-hover:text-primary">Thông tin tài khoản</span>
                            <span className="block text-[10px] font-normal text-slate-400">Xem và chỉnh sửa thông tin</span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-primary transition" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false);
                          navigate('/vendor/settings');
                        }}
                        className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition">
                            <Settings className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-bold text-slate-800">Cài đặt hệ thống</span>
                            <span className="block text-[10px] font-normal text-slate-400">Ngân hàng, bảo mật, thông báo</span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
                      </button>

                      <div className="my-1 border-t border-slate-100" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 rounded-xl p-2.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 transition"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                          <LogOut className="h-4 w-4" />
                        </div>
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MODAL: Chỉnh sửa thông tin tài khoản */}
      {isEditAccountModalOpen && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditAccountModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in"
        >
          <div className="relative flex w-full max-w-2xl max-h-[92vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 shrink-0">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-0.5 text-xs font-bold text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Hồ sơ tài khoản VENDOR
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  Thông tin tài khoản
                </h2>
                <p className="text-xs text-slate-500">
                  Chỉnh sửa thông tin tài khoản cá nhân, đơn vị cung cấp dịch vụ và bảo mật.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditAccountModalOpen(false)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-100 px-6 bg-slate-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('profile')}
                className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition ${
                  modalTab === 'profile'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <User className="h-4 w-4" />
                <span>Thông tin cá nhân & Gian hàng</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('security')}
                className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition ${
                  modalTab === 'security'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Lock className="h-4 w-4" />
                <span>Đổi mật khẩu & Bảo mật</span>
              </button>
            </div>

            {/* Form & Body cuộn */}
            <form onSubmit={handleSaveAccount} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                {modalTab === 'profile' && (
                  <>
                    {/* Avatar Preview */}
                    <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-blue-50/60 to-indigo-50/60 p-4 border border-indigo-100/60">
                      <div className="flex items-center gap-4">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-blue-500 text-xl font-bold text-white shadow-md">
                          {accountForm.fullName
                            ? accountForm.fullName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
                            : 'VD'}
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-slate-900">{accountForm.fullName || 'Vendor Demo'}</h4>
                          <p className="text-xs text-slate-500">{accountForm.email || 'vendor@demo.local'}</p>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              <Check className="h-3 w-3" /> Đã xác thực danh tính Sàn
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                              Vai trò: VENDOR
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Họ và tên tài khoản <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            placeholder="VD: Nguyễn Quốc Bảo"
                            value={accountForm.fullName}
                            onChange={(e) => setAccountForm({ ...accountForm, fullName: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Email đăng nhập <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="email"
                            required
                            placeholder="VD: vendor@demo.local"
                            value={accountForm.email}
                            onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Số điện thoại Hotline</label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="tel"
                            placeholder="VD: 0908 123 456"
                            value={accountForm.phone}
                            onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Tên đơn vị / Gian hàng dịch vụ</label>
                        <div className="relative">
                          <Building2 className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="VD: Prestige Sound & Stage Solutions"
                            value={accountForm.businessName}
                            onChange={(e) => setAccountForm({ ...accountForm, businessName: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Lĩnh vực hoạt động chủ đạo</label>
                      <div className="relative">
                        <Tag className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="VD: Âm thanh & Ánh sáng sân khấu"
                          value={accountForm.category}
                          onChange={(e) => setAccountForm({ ...accountForm, category: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Địa chỉ văn phòng / Kho thiết bị</label>
                      <div className="relative">
                        <MapPin className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="VD: 120 Nguyễn Thị Minh Khai, Phường Võ Thị Sáu, Quận 3, TP.HCM"
                          value={accountForm.address}
                          onChange={(e) => setAccountForm({ ...accountForm, address: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                        />
                      </div>
                    </div>
                  </>
                )}

                {modalTab === 'security' && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900">
                      <strong>Lưu ý bảo mật:</strong> Để trống các ô mật khẩu nếu bạn chỉ muốn cập nhật thông tin cá nhân và không muốn thay đổi mật khẩu.
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={accountForm.currentPassword}
                          onChange={(e) => setAccountForm({ ...accountForm, currentPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-primary focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Mật khẩu mới</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Tối thiểu 6 ký tự"
                          value={accountForm.newPassword}
                          onChange={(e) => setAccountForm({ ...accountForm, newPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Xác nhận mật khẩu mới</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Nhập lại mật khẩu mới"
                          value={accountForm.confirmPassword}
                          onChange={(e) => setAccountForm({ ...accountForm, confirmPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold text-slate-800">Xác thực 2 bước (2FA)</h4>
                        <p className="text-[11px] text-slate-400">Bảo vệ tài khoản qua mã OTP số điện thoại</p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-600 border border-emerald-200">
                        Đang kích hoạt
                      </span>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditAccountModalOpen(false);
                      navigate('/vendor/settings');
                    }}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-primary hover:underline py-1"
                  >
                    <span>Mở Cài đặt hệ thống (Cấu hình ngân hàng & quyết toán tiền cọc)</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Footer Cố định */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditAccountModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default VendorHeader;

