import React, { useState } from 'react';
import {
  User,
  CreditCard,
  Bell,
  ShieldCheck,
  Lock,
  Heart,
  Ticket,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Save,
  CheckCircle2,
  Sparkles,
  Eye,
  EyeOff,
  Smartphone,
  ShieldAlert,
  Sliders,
  Receipt
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../stores/useAuth';

const navTabs = [
  { id: 'profile', label: 'Hồ sơ cá nhân & Sở thích', icon: User },
  { id: 'tickets', label: 'Thanh toán & Vé điện tử', icon: CreditCard },
  { id: 'notifications', label: 'Cài đặt thông báo & Lịch nhắc', icon: Bell },
  { id: 'security', label: 'Bảo mật & Mật khẩu', icon: ShieldCheck },
  { id: 'privacy', label: 'Quyền riêng tư & Hiển thị', icon: Sliders },
];

const EVENT_CATEGORIES = [
  'Hội thảo chuyên ngành & Tech Summit',
  'Âm nhạc, Concert & Lễ hội ngoài trời',
  'Triển lãm & Trưng bày nghệ thuật',
  'Workshop phát triển kỹ năng',
  'Khởi nghiệp & Kết nối đầu tư',
  'Ẩm thực & Rượu vang cao cấp',
  'Thể thao, Marathon & Yoga',
  'Giao lưu cộng đồng & Networking'
];

const AttendeeSettingsPage = () => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');

  // Form State - Profile
  const [profileData, setProfileData] = useState({
    fullName: user?.fullName || 'Nguyễn Minh Quân',
    email: user?.email || 'attendee@prestigeplanner.com',
    phone: user?.phone || '0912 345 678',
    address: user?.address || 'Quận Bình Thạnh, TP. Hồ Chí Minh',
    dob: user?.dob || '1998-05-15',
    gender: user?.gender || 'Nam',
    bio: user?.bio || 'Đam mê công nghệ, âm nhạc indie và các sự kiện triển lãm sáng tạo.',
    selectedCategories: ['Hội thảo chuyên ngành & Tech Summit', 'Âm nhạc, Concert & Lễ hội ngoài trời', 'Workshop phát triển kỹ năng']
  });

  // Đồng bộ khi user thay đổi
  React.useEffect(() => {
    if (user) {
      setProfileData((prev) => ({
        ...prev,
        fullName: user.fullName || prev.fullName,
        email: user.email || prev.email,
        phone: user.phone || prev.phone,
        address: user.address || prev.address,
      }));
    }
  }, [user]);

  // Form State - Thanh toán & Vé
  const [ticketPaymentData, setTicketPaymentData] = useState({
    defaultPayment: 'vnpay', // 'momo' | 'vnpay' | 'card'
    autoSendTicketEmail: true,
    autoSendTicketSMS: true,
    requestVatInvoice: false,
    vatCompanyName: '',
    vatTaxId: '',
    vatCompanyAddress: '',
  });

  // Form State - Thông báo
  const [notifData, setNotifData] = useState({
    ticketPurchased: true,
    reminder24h: true,
    reminder2h: true,
    eventRecommendations: true,
    earlyBirdPromo: true,
    emailMarketing: false
  });

  // Form State - Mật khẩu
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);

  // Form State - Quyền riêng tư
  const [privacyData, setPrivacyData] = useState({
    showInAttendeeList: true,
    allowDirectMessages: false,
    shareInterestsWithOrganizers: true
  });

  const toggleCategory = (cat) => {
    setProfileData((prev) => {
      const exists = prev.selectedCategories.includes(cat);
      if (exists) {
        return { ...prev, selectedCategories: prev.selectedCategories.filter((c) => c !== cat) };
      } else {
        return { ...prev, selectedCategories: [...prev.selectedCategories, cat] };
      }
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await updateUser({
        fullName: profileData.fullName,
        phone: profileData.phone,
        address: profileData.address,
        dob: profileData.dob,
        gender: profileData.gender,
        bio: profileData.bio,
        interests: profileData.selectedCategories.join(', ')
      });
      toast.success('Cập nhật hồ sơ cá nhân thành công!');
    } catch {
      toast.error('Có lỗi xảy ra khi lưu thông tin!');
    }
  };

  const handleSavePayment = (e) => {
    e.preventDefault();
    toast.success('Đã lưu cấu hình thanh toán và nhận vé!');
  };

  const handleSaveNotif = (e) => {
    e.preventDefault();
    toast.success('Đã cập nhật cài đặt thông báo & lịch nhắc!');
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    if (!passwordData.currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại!');
      return;
    }
    if (passwordData.newPassword.length < 6) {
      toast.error('Mật khẩu mới phải từ 6 ký tự trở lên!');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp!');
      return;
    }
    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    toast.success('Đã đổi mật khẩu bảo mật tài khoản thành công!');
  };

  const handleSavePrivacy = (e) => {
    e.preventDefault();
    toast.success('Đã lưu cài đặt quyền riêng tư!');
  };

  const getInitials = (name) => {
    if (!name) return 'KH';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  };

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 pt-4">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-800 p-8 text-white shadow-xl shadow-indigo-600/10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/10 text-2xl font-black backdrop-blur-md border border-white/20 shadow-inner">
                {getInitials(profileData.fullName)}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-black tracking-tight">{profileData.fullName}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/30">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Khách hàng thành viên
                  </span>
                </div>
                <p className="text-sm text-indigo-100/90">{profileData.email} • {profileData.phone}</p>
                <p className="text-xs text-indigo-200">Quản lý vé điện tử, sở thích sự kiện và bảo mật tài khoản cá nhân</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 backdrop-blur-md border border-white/10 text-center">
                <span className="block text-xl font-black text-white">5</span>
                <span className="block text-[11px] text-indigo-100 font-medium">Vé đã sở hữu</span>
              </div>
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 backdrop-blur-md border border-white/10 text-center">
                <span className="block text-xl font-black text-white">12</span>
                <span className="block text-[11px] text-indigo-100 font-medium">Đã quan tâm</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Navigation Sidebar */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm space-y-1">
            <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Cài đặt & Tùy chọn
            </div>
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all text-left ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panel */}
          <div className="lg:col-span-8">
            {/* TAB 1: Profile & Interests */}
            {activeTab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Hồ sơ cá nhân & Thông tin liên lạc</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Thông tin dùng để xuất vé điện tử, check-in sự kiện và nhận thông báo quan trọng.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Họ và tên hiển thị *
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={profileData.fullName}
                        onChange={(e) => setProfileData({ ...profileData, fullName: e.target.value })}
                        required
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Email nhận vé *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        value={profileData.email}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm text-slate-500 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Số điện thoại nhận mã QR *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={profileData.phone}
                        onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                        required
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Tỉnh / Thành phố sinh sống
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={profileData.address}
                        onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Ngày sinh
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="date"
                        value={profileData.dob}
                        onChange={(e) => setProfileData({ ...profileData, dob: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Giới tính
                    </label>
                    <select
                      value={profileData.gender}
                      onChange={(e) => setProfileData({ ...profileData, gender: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-primary focus:outline-none bg-white"
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                      <option value="Khác">Khác / Không tiết lộ</option>
                    </select>
                  </div>
                </div>

                {/* Event Category Interests */}
                <div className="pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-2 mb-2">
                    <Heart className="h-4 w-4 text-rose-500" />
                    <label className="text-sm font-bold text-slate-800">
                      Chủ đề sự kiện yêu thích
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 mb-3">
                    Chọn các thể loại sự kiện bạn quan tâm để Prestige Planner gợi ý sự kiện phù hợp nhất trên bảng tin.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {EVENT_CATEGORIES.map((cat) => {
                      const isSelected = profileData.selectedCategories.includes(cat);
                      return (
                        <button
                          type="button"
                          key={cat}
                          onClick={() => toggleCategory(cat)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                            isSelected
                              ? 'bg-primary text-white shadow-sm ring-1 ring-primary'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {isSelected && '✓ '} {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Giới thiệu ngắn (Bio)
                  </label>
                  <textarea
                    rows={3}
                    value={profileData.bio}
                    onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-primary focus:outline-none"
                    placeholder="Mô tả sở thích, nghề nghiệp hoặc mong muốn kết nối khi tham gia các sự kiện..."
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition"
                  >
                    <Save className="h-4 w-4" />
                    Lưu thay đổi hồ sơ
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: Payment & Tickets */}
            {activeTab === 'tickets' && (
              <form onSubmit={handleSavePayment} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Phương thức Thanh toán & Nhận vé điện tử</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Tùy chỉnh cổng thanh toán ưu tiên và kênh tiếp nhận vé QR check-in.</p>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Cổng thanh toán ưu tiên
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      { id: 'vnpay', title: 'VNPay QR / Thẻ nội địa', desc: 'Thanh toán trực tiếp qua 30+ ngân hàng VN' },
                      { id: 'momo', title: 'Ví điện tử MoMo', desc: 'Xác nhận tức thì qua ứng dụng MoMo' },
                      { id: 'card', title: 'Visa / MasterCard', desc: 'Thẻ thanh toán quốc tế bảo mật 3D-Secure' },
                    ].map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setTicketPaymentData({ ...ticketPaymentData, defaultPayment: item.id })}
                        className={`cursor-pointer rounded-xl border p-4 transition-all ${
                          ticketPaymentData.defaultPayment === item.id
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-bold text-slate-800">{item.title}</span>
                          <input
                            type="radio"
                            name="defaultPayment"
                            checked={ticketPaymentData.defaultPayment === item.id}
                            onChange={() => {}}
                            className="text-primary focus:ring-primary"
                          />
                        </div>
                        <p className="text-xs text-slate-500">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <h4 className="text-sm font-bold text-slate-800">Kênh nhận vé điện tử & Mã QR</h4>
                  <div className="space-y-3">
                    <label className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <Mail className="h-5 w-5 text-indigo-500" />
                        <div>
                          <p className="text-sm font-bold text-slate-800">Gửi vé QR qua Email</p>
                          <p className="text-xs text-slate-500">Nhận kèm file vé PDF và file lịch .ics để thêm vào Google Calendar</p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={ticketPaymentData.autoSendTicketEmail}
                        onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, autoSendTicketEmail: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                    </label>

                    <label className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <Smartphone className="h-5 w-5 text-emerald-500" />
                        <div>
                          <p className="text-sm font-bold text-slate-800">Nhắn tin link vé SMS / Zalo ZNS</p>
                          <p className="text-xs text-slate-500">Mở vé nhanh chóng ngay tại quầy check-in không cần vào hòm thư</p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={ticketPaymentData.autoSendTicketSMS}
                        onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, autoSendTicketSMS: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                    </label>
                  </div>
                </div>

                {/* VAT Invoice Section */}
                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-slate-600" />
                      <h4 className="text-sm font-bold text-slate-800">Thông tin xuất hóa đơn đỏ (VAT)</h4>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ticketPaymentData.requestVatInvoice}
                        onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, requestVatInvoice: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  </div>

                  {ticketPaymentData.requestVatInvoice && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 border border-slate-200">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1">Tên công ty / Đơn vị nhận hóa đơn</label>
                        <input
                          type="text"
                          value={ticketPaymentData.vatCompanyName}
                          onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, vatCompanyName: e.target.value })}
                          placeholder="Ví dụ: Công ty TNHH Đầu tư & Phát triển ABC"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Mã số thuế (MST)</label>
                        <input
                          type="text"
                          value={ticketPaymentData.vatTaxId}
                          onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, vatTaxId: e.target.value })}
                          placeholder="0101234567"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Địa chỉ trụ sở theo ĐKKD</label>
                        <input
                          type="text"
                          value={ticketPaymentData.vatCompanyAddress}
                          onChange={(e) => setTicketPaymentData({ ...ticketPaymentData, vatCompanyAddress: e.target.value })}
                          placeholder="Số 10 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition"
                  >
                    <Save className="h-4 w-4" />
                    Lưu cấu hình thanh toán & vé
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: Notifications */}
            {activeTab === 'notifications' && (
              <form onSubmit={handleSaveNotif} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Cài đặt Thông báo & Lịch nhắc nhở</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Không bao giờ bỏ lỡ sự kiện yêu thích với hệ thống nhắc lịch tự động.</p>
                </div>

                <div className="space-y-4">
                  {[
                    {
                      key: 'ticketPurchased',
                      title: 'Xác nhận mua vé thành công',
                      desc: 'Thông báo xác nhận giao dịch, mã số đơn hàng và mã QR vé ngay khi thanh toán hoàn tất.'
                    },
                    {
                      key: 'reminder24h',
                      title: 'Nhắc lịch sự kiện trước 24 giờ',
                      desc: 'Gửi thông báo tổng hợp kèm thông tin địa điểm, bản đồ di chuyển và lịch trình diễn.'
                    },
                    {
                      key: 'reminder2h',
                      title: 'Nhắc giờ mở cửa check-in trước 2 giờ',
                      desc: 'Nhắc chuẩn bị sẵn mã QR để xếp hàng check-in qua cổng nhanh chóng.'
                    },
                    {
                      key: 'eventRecommendations',
                      title: 'Gợi ý sự kiện mới theo sở thích',
                      desc: 'Nhận thông báo khi các diễn giả, ban nhạc hoặc chủ đề bạn theo dõi có sự kiện mới.'
                    },
                    {
                      key: 'earlyBirdPromo',
                      title: 'Ưu đãi vé sớm (Early Bird) & Mã giảm giá VIP',
                      desc: 'Nhận đặc quyền mua vé đợt mở bán đầu tiên với mức chiết khấu tốt nhất.'
                    },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer transition">
                      <div className="pr-4">
                        <p className="text-sm font-bold text-slate-800">{item.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifData[item.key]}
                        onChange={(e) => setNotifData({ ...notifData, [item.key]: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition"
                  >
                    <Save className="h-4 w-4" />
                    Lưu cài đặt thông báo
                  </button>
                </div>
              </form>
            )}

            {/* TAB 4: Security */}
            {activeTab === 'security' && (
              <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Bảo mật tài khoản & Đổi mật khẩu</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Bảo vệ tài khoản và thông tin vé điện tử của bạn bằng mật khẩu mạnh.</p>
                </div>

                <div className="space-y-4 max-w-lg">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Mật khẩu hiện tại *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={passwordData.currentPassword}
                        onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                        required
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-10 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Mật khẩu mới *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={passwordData.newPassword}
                        onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                        required
                        placeholder="Tối thiểu 6 ký tự"
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Xác nhận mật khẩu mới *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={passwordData.confirmPassword}
                        onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                        required
                        placeholder="Nhập lại mật khẩu mới"
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 p-4 border border-amber-200/80 flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-800 leading-relaxed">
                    <p className="font-bold">Khuyến nghị an toàn:</p>
                    <p>Không chia sẻ ảnh chụp mã QR vé hoặc mã OTP thanh toán với người lạ để tránh rủi ro mất quyền tham dự sự kiện.</p>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition"
                  >
                    <Save className="h-4 w-4" />
                    Cập nhật mật khẩu mới
                  </button>
                </div>
              </form>
            )}

            {/* TAB 5: Privacy */}
            {activeTab === 'privacy' && (
              <form onSubmit={handleSavePrivacy} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Quyền riêng tư & Hiển thị thông tin</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Kiểm soát mức độ hiển thị hồ sơ của bạn với những người tham gia khác và Ban tổ chức.</p>
                </div>

                <div className="space-y-4">
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer">
                    <div className="pr-4">
                      <p className="text-sm font-bold text-slate-800">Hiển thị trong danh sách người tham gia (Attendee Networking)</p>
                      <p className="text-xs text-slate-500 mt-0.5">Cho phép người tham gia cùng sự kiện nhìn thấy tên và bio của bạn để kết nối giao lưu.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacyData.showInAttendeeList}
                      onChange={(e) => setPrivacyData({ ...privacyData, showInAttendeeList: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer">
                    <div className="pr-4">
                      <p className="text-sm font-bold text-slate-800">Chia sẻ sở thích với Ban tổ chức</p>
                      <p className="text-xs text-slate-500 mt-0.5">Giúp Ban tổ chức tối ưu hóa nội dung chương trình và quà tặng sự kiện phù hợp với bạn.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacyData.shareInterestsWithOrganizers}
                      onChange={(e) => setPrivacyData({ ...privacyData, shareInterestsWithOrganizers: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer">
                    <div className="pr-4">
                      <p className="text-sm font-bold text-slate-800">Nhận tin nhắn kết nối trực tiếp từ người tham gia khác</p>
                      <p className="text-xs text-slate-500 mt-0.5">Chỉ bật tính năng này khi bạn muốn mở rộng mạng lưới quan hệ trong các hội nghị kinh doanh.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacyData.allowDirectMessages}
                      onChange={(e) => setPrivacyData({ ...privacyData, allowDirectMessages: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition"
                  >
                    <Save className="h-4 w-4" />
                    Lưu cài đặt quyền riêng tư
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendeeSettingsPage;
