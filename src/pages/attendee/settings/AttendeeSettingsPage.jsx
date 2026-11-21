import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
  Receipt,
  Building2,
  Briefcase,
  Store,
  Clock,
  XCircle,
  AlertCircle,
  FileText,
  UploadCloud,
  Globe,
  ArrowRight,
  RotateCcw,
  Check,
  X,
  ExternalLink,
  Award,
  Crown,
  Info,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { authService } from '@/services/core/authService';

const navTabs = [
  { id: 'profile', label: 'Hồ sơ cá nhân & Sở thích', icon: User },
  { id: 'upgrade', label: 'Nâng cấp Nhà tổ chức / Vendor', icon: Sparkles, badge: 'Ưu tiên' },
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
  const location = useLocation();
  const navigate = useNavigate();

  const getInitialTab = () => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['profile', 'upgrade', 'tickets', 'notifications', 'security', 'privacy'].includes(tabParam)) {
      return tabParam;
    }
    return 'profile';
  };

  const [activeTab, setActiveTab] = useState(getInitialTab);

  // Sync tab with URL query parameter
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['profile', 'upgrade', 'tickets', 'notifications', 'security', 'privacy'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [location.search]);

  // Form State - Profile
  const [profileData, setProfileData] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    dob: user?.dob || '',
    gender: user?.gender || '',
    bio: user?.bio || '',
    selectedCategories: Array.isArray(user?.interests)
      ? user.interests
      : typeof user?.interests === 'string' && user.interests.trim()
        ? user.interests.split(',').map((item) => item.trim()).filter(Boolean)
        : []
  });

  // State - Upgrade Role Request
  const UPGRADE_STORAGE_KEY = `prestige_upgrade_request_${user?.id || user?.email || 'attendee'}`;
  const [selectedUpgradeRole, setSelectedUpgradeRole] = useState('ORGANIZER');
  const [isEditingUpgrade, setIsEditingUpgrade] = useState(false);
  const [isSubmittingUpgrade, setIsSubmittingUpgrade] = useState(false);

  const [upgradeRequest, setUpgradeRequest] = useState(() => {
    try {
      const saved = localStorage.getItem(UPGRADE_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [upgradeForm, setUpgradeForm] = useState({
    // Entity Type: 'BUSINESS' | 'HOUSEHOLD' | 'INDIVIDUAL'
    entityType: 'BUSINESS',
    organizationName: '',
    taxCode: '',
    representativeName: user?.fullName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    address: user?.address || '',
    website: '',
    // Payout Bank Account Details
    bankName: 'Vietcombank - Ngân hàng Ngoại Thương Việt Nam',
    bankAccountNumber: '1028999888',
    // Domain & Experience
    eventScale: '100 - 500 khách',
    eventCategories: ['Hội thảo chuyên ngành & Tech Summit', 'Âm nhạc & Hòa nhạc'],
    experienceDescription: '',
    vendorCategory: 'Âm thanh - Ánh sáng & Sân khấu',
    serviceArea: 'TP. Hồ Chí Minh & Khu vực lân cận',
    priceRange: '5.000.000đ - 50.000.000đ',
    portfolioUrl: '',
    equipmentList: '',
    documentFileName: 'Giay_Phep_DKKD_Ho_So_Nang_Luc.pdf'
  });

  // Pre-fill representative info from user profile
  useEffect(() => {
    if (user) {
      setUpgradeForm((prev) => ({
        ...prev,
        representativeName: user.fullName || prev.representativeName,
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
        address: user.address || prev.address,
      }));
    }
  }, [user]);

  // Upgrade handlers
  const handleStartEdit = () => {
    if (upgradeRequest?.formData) {
      setUpgradeForm(upgradeRequest.formData);
      setSelectedUpgradeRole(upgradeRequest.targetRole || 'ORGANIZER');
    }
    setIsEditingUpgrade(true);
  };

  const handleSubmitUpgrade = (e) => {
    e.preventDefault();

    // Validation according to entity type
    if (upgradeForm.entityType === 'BUSINESS') {
      if (!upgradeForm.organizationName.trim()) {
        toast.error('Vui lòng nhập tên Doanh nghiệp / Công ty theo GPKD!');
        return;
      }
      if (!upgradeForm.taxCode.trim()) {
        toast.error('Doanh nghiệp bắt buộc phải có Mã số thuế (MST)!');
        return;
      }
      if (!upgradeForm.representativeName.trim()) {
        toast.error('Vui lòng nhập tên người đại diện pháp luật!');
        return;
      }
    } else if (upgradeForm.entityType === 'HOUSEHOLD') {
      if (!upgradeForm.organizationName.trim()) {
        toast.error('Vui lòng nhập tên Hộ kinh doanh cá thể!');
        return;
      }
      if (!upgradeForm.representativeName.trim()) {
        toast.error('Vui lòng nhập tên chủ Hộ kinh doanh!');
        return;
      }
    } else {
      // INDIVIDUAL
      if (!upgradeForm.representativeName.trim()) {
        toast.error('Vui lòng nhập họ và tên cá nhân!');
        return;
      }
    }

    if (!upgradeForm.phone.trim()) {
      toast.error('Vui lòng nhập số điện thoại liên hệ!');
      return;
    }
    if (!upgradeForm.bankAccountNumber.trim()) {
      toast.error('Vui lòng nhập số tài khoản ngân hàng để nhận giải ngân!');
      return;
    }
    if (!upgradeForm.experienceDescription.trim()) {
      toast.error('Vui lòng nhập mô tả năng lực & kinh nghiệm hoạt động!');
      return;
    }

    setIsSubmittingUpgrade(true);

    setTimeout(() => {
      // Compute effective bank account name
      const effectiveAccountName =
        upgradeForm.entityType === 'BUSINESS'
          ? upgradeForm.organizationName.toUpperCase()
          : upgradeForm.entityType === 'HOUSEHOLD'
          ? (upgradeForm.organizationName || upgradeForm.representativeName).toUpperCase()
          : upgradeForm.representativeName.toUpperCase();

      const requestData = {
        id: upgradeRequest?.id || 'REQ-' + Math.floor(100000 + Math.random() * 900000),
        userId: user?.id || 'att-01',
        userName: user?.fullName || 'Người tham gia',
        userEmail: user?.email || 'attendee@prestigeplanner.com',
        targetRole: selectedUpgradeRole,
        entityType: upgradeForm.entityType,
        status: 'PENDING',
        submittedAt: upgradeRequest?.submittedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        formData: {
          ...upgradeForm,
          targetRole: selectedUpgradeRole,
          bankAccountName: effectiveAccountName
        },
        adminNote: 'Hồ sơ đã được tiếp nhận. Ban Quản Trị đang đối soát thông tin pháp lý và tài khoản ngân hàng giải ngân.'
      };

      try {
        localStorage.setItem(UPGRADE_STORAGE_KEY, JSON.stringify(requestData));
        setUpgradeRequest(requestData);
        setIsEditingUpgrade(false);
        toast.success(
          `Đã gửi hồ sơ nâng cấp vai trò ${
            selectedUpgradeRole === 'ORGANIZER' ? 'Nhà tổ chức' : 'Nhà cung cấp'
          } (${upgradeForm.entityType === 'BUSINESS' ? 'Doanh nghiệp' : upgradeForm.entityType === 'HOUSEHOLD' ? 'Hộ kinh doanh' : 'Cá nhân'})! Admin sẽ xem xét và phản hồi trong 24h - 48h.`
        );
      } catch (err) {
        console.error(err);
        toast.error('Có lỗi xảy ra khi lưu yêu cầu.');
      } finally {
        setIsSubmittingUpgrade(false);
      }
    }, 600);
  };

  const handleCancelUpgrade = () => {
    if (window.confirm('Bạn có chắc chắn muốn hủy hồ sơ yêu cầu nâng cấp này không?')) {
      localStorage.removeItem(UPGRADE_STORAGE_KEY);
      setUpgradeRequest(null);
      setIsEditingUpgrade(false);
      toast.success('Đã hủy hồ sơ yêu cầu nâng cấp.');
    }
  };

  const handleDemoAdminApprove = () => {
    if (!upgradeRequest) return;
    const target = upgradeRequest.targetRole;
    const approved = {
      ...upgradeRequest,
      status: 'APPROVED',
      approvedAt: new Date().toISOString(),
      adminNote: `Ban Quản Trị Prestige Planner đã thẩm định và phê duyệt quyền ${
        target === 'ORGANIZER' ? 'Nhà tổ chức sự kiện' : 'Nhà cung cấp dịch vụ'
      } thành công!`
    };
    localStorage.setItem(UPGRADE_STORAGE_KEY, JSON.stringify(approved));
    setUpgradeRequest(approved);
    if (updateUser) {
      updateUser({ ...user, role: target });
    }
    toast.success(`[Demo Admin] Đã phê duyệt cấp quyền ${target} cho tài khoản!`);
  };

  const handleResetUpgrade = () => {
    localStorage.removeItem(UPGRADE_STORAGE_KEY);
    setUpgradeRequest(null);
    setIsEditingUpgrade(false);
    if (updateUser) {
      updateUser({ ...user, role: 'ATTENDEE' });
    }
    toast.success('Đã hoàn tác về tài khoản Khách tham dự mặc định.');
  };

  // Đồng bộ khi user thay đổi
  React.useEffect(() => {
    if (user) {
      setProfileData((prev) => ({
        ...prev,
        fullName: user.fullName || prev.fullName,
        email: user.email || prev.email,
        phone: user.phone || prev.phone,
        address: user.address || prev.address,
        dob: user.dob || prev.dob,
        gender: user.gender || prev.gender,
        bio: user.bio || prev.bio,
        selectedCategories:
          typeof user.interests === 'string' && user.interests.trim()
            ? user.interests.split(',').map((item) => item.trim()).filter(Boolean)
            : prev.selectedCategories,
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
        // An empty date input is "", which is not a date; null leaves the stored value alone.
        dob: profileData.dob || null,
        gender: profileData.gender,
        bio: profileData.bio,
        interests: profileData.selectedCategories.join(', ')
      });
      toast.success('Cập nhật hồ sơ cá nhân thành công!');
    } catch (error) {
      toast.error(error.apiError?.message || 'Có lỗi xảy ra khi lưu thông tin!');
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

  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isChangingPassword) return;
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
    try {
      setIsChangingPassword(true);
      await authService.changePassword(passwordData.currentPassword, passwordData.newPassword);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
    } catch (error) {
      // The typed passwords stay in place so a wrong current password can be corrected and retried.
      toast.error(error.apiError?.message || 'Đổi mật khẩu thất bại, vui lòng thử lại.');
    } finally {
      setIsChangingPassword(false);
    }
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
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all text-left ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                  </div>
                  {tab.badge && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      isActive ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Panel */}
          <div className="lg:col-span-8">
            {/* TAB 1: Profile & Interests */}
            {activeTab === 'profile' && (
              <>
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
                        className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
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
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm text-slate-500 cursor-not-allowed"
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
                        className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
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
                        className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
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
                        className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:outline-none"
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
                      className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:border-primary focus:outline-none bg-white"
                    >
                      <option value="">Chưa chọn</option>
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
                    className="w-full rounded-none border border-slate-200 p-3 text-sm focus:border-primary focus:outline-none"
                    placeholder="Mô tả sở thích, nghề nghiệp hoặc mong muốn kết nối khi tham gia các sự kiện..."
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    Lưu thay đổi hồ sơ
                  </button>
                </div>
              </form>

              {/* Promo Card: Upgrade to Organizer / Vendor */}
              <div className="mt-6 rounded-2xl bg-gradient-to-r from-indigo-50 via-purple-50 to-blue-50 border border-indigo-100 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/20">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Bạn muốn trở thành Nhà tổ chức sự kiện hoặc Đối tác cung cấp dịch vụ?
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Tạo sự kiện chuyên nghiệp, phân phối vé trực tuyến hoặc đăng tải gói dịch vụ lên sàn Marketplace.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('upgrade')}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm whitespace-nowrap self-start sm:self-auto cursor-pointer flex items-center gap-1.5 group shrink-0"
                >
                  <span>Nâng cấp vai trò</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </>
          )}

          {/* TAB 2: Upgrade to Organizer or Vendor */}
          {activeTab === 'upgrade' && (
            <div className="space-y-6 animate-fade-in">
              {upgradeRequest && !isEditingUpgrade ? (
                /* STATUS DASHBOARD FOR SUBMITTED REQUEST */
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-900">
                          Hồ sơ Nâng cấp Vai trò: {upgradeRequest.targetRole === 'ORGANIZER' ? 'Nhà tổ chức sự kiện (ORGANIZER)' : 'Nhà cung cấp dịch vụ (VENDOR)'}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Mã hồ sơ: <span className="font-mono font-bold text-slate-700">{upgradeRequest.id}</span> • Ngày gửi: {new Date(upgradeRequest.submittedAt).toLocaleString('vi-VN')}
                      </p>
                    </div>

                    <div>
                      {upgradeRequest.status === 'PENDING' && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-sm">
                          <Clock className="w-4 h-4 text-amber-600 animate-spin" />
                          Đang chờ Ban Quản Trị thẩm định
                        </span>
                      )}
                      {upgradeRequest.status === 'APPROVED' && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Đã được Admin phê duyệt
                        </span>
                      )}
                      {upgradeRequest.status === 'REJECTED' && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
                          <XCircle className="w-4 h-4 text-rose-600" />
                          Hồ sơ bị từ chối
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3-Step Visual Progress Stepper */}
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                      Tiến độ xét duyệt hồ sơ
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 relative">
                      {/* Step 1 */}
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm shadow-emerald-500/20">
                          <Check className="w-4 h-4" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-800">1. Gửi thông tin & Hồ sơ</p>
                          <p className="text-[11px] text-slate-500">Đã nộp thông tin pháp lý & năng lực</p>
                          <span className="text-[10px] text-emerald-600 font-bold block">Hoàn thành</span>
                        </div>
                      </div>

                      {/* Step 2 */}
                      <div className="flex items-start gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                          upgradeRequest.status === 'APPROVED'
                            ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/20'
                            : upgradeRequest.status === 'REJECTED'
                            ? 'bg-rose-500 text-white'
                            : 'bg-amber-500 text-white animate-pulse shadow-sm shadow-amber-500/20'
                        }`}>
                          {upgradeRequest.status === 'APPROVED' ? <Check className="w-4 h-4" /> : '2'}
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-800">2. Admin thẩm định</p>
                          <p className="text-[11px] text-slate-500">Kiểm tra thông tin & giấy tờ KYC</p>
                          <span className={`text-[10px] font-bold block ${
                            upgradeRequest.status === 'APPROVED'
                              ? 'text-emerald-600'
                              : upgradeRequest.status === 'REJECTED'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}>
                            {upgradeRequest.status === 'APPROVED' ? 'Đã duyệt' : upgradeRequest.status === 'REJECTED' ? 'Không đạt' : 'Đang xử lý (24h - 48h)'}
                          </span>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="flex items-start gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                          upgradeRequest.status === 'APPROVED'
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                            : 'bg-slate-200 text-slate-500'
                        }`}>
                          {upgradeRequest.status === 'APPROVED' ? <Sparkles className="w-4 h-4" /> : '3'}
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-800">3. Kích hoạt quyền truy cập</p>
                          <p className="text-[11px] text-slate-500">
                            {upgradeRequest.targetRole === 'ORGANIZER' ? 'Mở khóa Dashboard Nhà tổ chức' : 'Mở khóa Dashboard Vendor'}
                          </p>
                          <span className={`text-[10px] font-bold block ${
                            upgradeRequest.status === 'APPROVED' ? 'text-indigo-600' : 'text-slate-400'
                          }`}>
                            {upgradeRequest.status === 'APPROVED' ? 'Đã kích hoạt' : 'Chờ hoàn tất bước 2'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Admin note message box */}
                  <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
                    upgradeRequest.status === 'APPROVED'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : upgradeRequest.status === 'REJECTED'
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-blue-50/70 border-blue-200 text-blue-900'
                  }`}>
                    <Info className="w-5 h-5 shrink-0 mt-0.5 text-current opacity-80" />
                    <div className="space-y-1 text-xs">
                      <span className="font-bold block">Thông báo từ Ban Quản Trị Hệ Thống:</span>
                      <p className="leading-relaxed opacity-90">{upgradeRequest.adminNote}</p>
                    </div>
                  </div>

                  {/* Submitted Information Summary */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Chi tiết hồ sơ đăng ký
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-slate-500">Tư cách pháp lý:</span>
                        <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100">
                          {upgradeRequest.entityType === 'BUSINESS'
                            ? '🏢 Doanh nghiệp / Công ty (TNHH/CP)'
                            : upgradeRequest.entityType === 'HOUSEHOLD'
                            ? '🏪 Hộ kinh doanh cá thể'
                            : '👤 Cá nhân / Freelancer / CLB'}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-slate-500">
                          {upgradeRequest.entityType === 'BUSINESS' ? 'Tên Công ty:' : upgradeRequest.entityType === 'HOUSEHOLD' ? 'Tên Hộ kinh doanh:' : 'Họ và tên cá nhân:'}
                        </span>
                        <span className="font-bold text-slate-800 truncate max-w-[190px]">
                          {upgradeRequest.formData?.organizationName || upgradeRequest.formData?.representativeName}
                        </span>
                      </div>
                      {upgradeRequest.entityType !== 'INDIVIDUAL' && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                          <span className="text-slate-500">Mã số thuế (MST):</span>
                          <span className="font-mono font-bold text-slate-800">{upgradeRequest.formData?.taxCode || 'Chưa cung cấp'}</span>
                        </div>
                      )}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-slate-500">
                          {upgradeRequest.entityType === 'BUSINESS' ? 'Người đại diện pháp luật:' : upgradeRequest.entityType === 'HOUSEHOLD' ? 'Chủ hộ kinh doanh:' : 'Người liên hệ:'}
                        </span>
                        <span className="font-bold text-slate-800">{upgradeRequest.formData?.representativeName}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-slate-500">Số điện thoại:</span>
                        <span className="font-mono font-bold text-slate-800">{upgradeRequest.formData?.phone}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-slate-500">Email làm việc:</span>
                        <span className="font-bold text-slate-800">{upgradeRequest.formData?.email}</span>
                      </div>
                    </div>

                    {/* Bank Payout Account Summary Box */}
                    <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-blue-900 font-bold flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-blue-600" />
                          Tài khoản Ngân hàng nhận thanh toán / Giải ngân:
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                          {upgradeRequest.entityType === 'BUSINESS'
                            ? 'Tài khoản Doanh nghiệp'
                            : upgradeRequest.entityType === 'HOUSEHOLD'
                            ? 'Tài khoản Hộ kinh doanh'
                            : 'Tài khoản Cá nhân chính chủ'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-blue-950">
                        <div>
                          <span className="text-blue-700 block text-[10px]">Ngân hàng:</span>
                          <span className="font-bold">{upgradeRequest.formData?.bankName || 'Vietcombank'}</span>
                        </div>
                        <div>
                          <span className="text-blue-700 block text-[10px]">Số tài khoản:</span>
                          <span className="font-mono font-bold">{upgradeRequest.formData?.bankAccountNumber || 'Chưa cập nhật'}</span>
                        </div>
                        <div>
                          <span className="text-blue-700 block text-[10px]">Tên chủ tài khoản:</span>
                          <span className="font-bold uppercase">{upgradeRequest.formData?.bankAccountName || upgradeRequest.formData?.organizationName || upgradeRequest.formData?.representativeName}</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                      <span className="text-slate-500 font-bold block">
                        {upgradeRequest.targetRole === 'ORGANIZER' ? 'Năng lực tổ chức & Kinh nghiệm:' : 'Năng lực thiết bị & Dịch vụ:'}
                      </span>
                      <p className="text-slate-700 leading-relaxed italic">
                        "{upgradeRequest.formData?.experienceDescription}"
                      </p>
                    </div>

                    {upgradeRequest.formData?.documentFileName && (
                      <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 text-indigo-900">
                          <FileText className="w-4 h-4 text-indigo-600" />
                          <span className="font-medium">Tài liệu đính kèm:</span>
                          <span className="font-bold font-mono">{upgradeRequest.formData.documentFileName}</span>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Đã tải lên
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Demo Fast-Approval Box for Presentation */}
                  {upgradeRequest.status === 'PENDING' && (
                    <div className="p-4 rounded-2xl bg-indigo-50/80 border border-indigo-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-inner">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                          Chế độ Trình diễn / Chấm đồ án KLTN:
                        </span>
                        <p className="text-[11px] text-indigo-700">
                          Thử nghiệm quy trình Admin phê duyệt hồ sơ trực tiếp mà không cần chuyển tài khoản.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDemoAdminApprove}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition shadow-md whitespace-nowrap cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <Check className="w-4 h-4" />
                        <span>⚡ Admin phê duyệt ngay (Demo)</span>
                      </button>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      {upgradeRequest.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={handleStartEdit}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
                          >
                            Chỉnh sửa hồ sơ
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelUpgrade}
                            className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition cursor-pointer"
                          >
                            Hủy yêu cầu
                          </button>
                        </>
                      )}
                      {upgradeRequest.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={handleResetUpgrade}
                          className="px-3.5 py-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 text-xs font-medium transition cursor-pointer flex items-center gap-1"
                          title="Đặt lại về tài khoản khách tham dự để thử nghiệm lại"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Thử nghiệm lại từ đầu</span>
                        </button>
                      )}
                    </div>

                    <div>
                      {upgradeRequest.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (upgradeRequest.targetRole === 'ORGANIZER') {
                              navigate('/organizer/dashboard');
                            } else {
                              navigate('/vendor/dashboard');
                            }
                          }}
                          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-lg shadow-indigo-600/25 flex items-center gap-2 cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            Truy cập {upgradeRequest.targetRole === 'ORGANIZER' ? 'Dashboard Nhà tổ chức' : 'Dashboard Vendor'}
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* UPGRADE APPLICATION FORM */
                <form onSubmit={handleSubmitUpgrade} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {isEditingUpgrade ? 'Cập nhật Hồ sơ Nâng cấp Tài khoản' : 'Hồ sơ Đăng ký Nâng cấp Vai trò'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Vui lòng chọn vai trò mong muốn và cung cấp thông tin pháp lý / chuyên môn để Ban Quản Trị xem xét và phê duyệt quyền hạn.
                    </p>
                  </div>

                  {/* Step 1: Target Role Selection Cards */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      1. Chọn vai trò cần nâng cấp *
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Card A: ORGANIZER */}
                      <div
                        onClick={() => setSelectedUpgradeRole('ORGANIZER')}
                        className={`p-5 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          selectedUpgradeRole === 'ORGANIZER'
                            ? 'border-indigo-600 bg-indigo-50/40 ring-4 ring-indigo-500/10 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        {selectedUpgradeRole === 'ORGANIZER' && (
                          <div className="absolute top-4 right-4 w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3">
                          <Building2 className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Nhà tổ chức Sự kiện (ORGANIZER)</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Dành cho cá nhân, doanh nghiệp, công ty tổ chức hội nghị, hòa nhạc, workshop, phát hành vé và điều phối sự kiện.
                        </p>
                        <div className="mt-3 space-y-1.5 pt-3 border-t border-slate-100 text-[11px] text-slate-600 font-medium">
                          <div className="flex items-center gap-1.5 text-indigo-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Tạo & phát hành sự kiện trực tiếp / online
                          </div>
                          <div className="flex items-center gap-1.5 text-indigo-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Thiết kế sơ đồ chỗ ngồi & bán vé trực tuyến
                          </div>
                          <div className="flex items-center gap-1.5 text-indigo-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Báo cáo doanh thu & quản lý check-in QR
                          </div>
                        </div>
                      </div>

                      {/* Card B: VENDOR */}
                      <div
                        onClick={() => setSelectedUpgradeRole('VENDOR')}
                        className={`p-5 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          selectedUpgradeRole === 'VENDOR'
                            ? 'border-indigo-600 bg-indigo-50/40 ring-4 ring-indigo-500/10 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        {selectedUpgradeRole === 'VENDOR' && (
                          <div className="absolute top-4 right-4 w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center mb-3">
                          <Briefcase className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Đối tác Dịch vụ (VENDOR)</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Dành cho đơn vị cung ứng âm thanh, ánh sáng, màn hình LED, MC, quay phim chụp ảnh, sân khấu, ẩm thực sự kiện.
                        </p>
                        <div className="mt-3 space-y-1.5 pt-3 border-t border-slate-100 text-[11px] text-slate-600 font-medium">
                          <div className="flex items-center gap-1.5 text-purple-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Đăng bán gói dịch vụ lên Chợ Marketplace
                          </div>
                          <div className="flex items-center gap-1.5 text-purple-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Nhận yêu cầu đặt cọc từ các nhà tổ chức
                          </div>
                          <div className="flex items-center gap-1.5 text-purple-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Quản lý lịch cung ứng & doanh thu dịch vụ
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Entity Type Selection */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                        2. Chọn tư cách pháp lý (Chủ thể đăng ký) *
                      </label>
                      <span className="text-[11px] text-slate-500 font-medium">Quyết định cơ chế giải ngân & thuế</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* Option A: BUSINESS */}
                      <div
                        onClick={() => {
                          setUpgradeForm(prev => ({
                            ...prev,
                            entityType: 'BUSINESS',
                            documentFileName: 'Giay_Phep_DKKD_Cong_Ty.pdf'
                          }));
                        }}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          upgradeForm.entityType === 'BUSINESS'
                            ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                            <Building2 className="w-4 h-4" />
                          </div>
                          {upgradeForm.entityType === 'BUSINESS' && (
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-bold text-slate-900">Doanh nghiệp / Công ty</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          Công ty TNHH, CP, tập đoàn có pháp nhân độc lập & MST doanh nghiệp.
                        </p>
                        <span className="mt-2.5 inline-block text-[10px] font-bold text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                          Bắt buộc TK Doanh nghiệp
                        </span>
                      </div>

                      {/* Option B: HOUSEHOLD */}
                      <div
                        onClick={() => {
                          setUpgradeForm(prev => ({
                            ...prev,
                            entityType: 'HOUSEHOLD',
                            documentFileName: 'Giay_Chung_Nhan_Ho_Kinh_Doanh.pdf'
                          }));
                        }}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          upgradeForm.entityType === 'HOUSEHOLD'
                            ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                            <Store className="w-4 h-4" />
                          </div>
                          {upgradeForm.entityType === 'HOUSEHOLD' && (
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-bold text-slate-900">Hộ kinh doanh cá thể</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          Cửa hàng, tiệm âm thanh, studio dịch vụ gia đình có đăng ký kinh doanh.
                        </p>
                        <span className="mt-2.5 inline-block text-[10px] font-bold text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-md">
                          TK Hộ KD hoặc Chủ hộ
                        </span>
                      </div>

                      {/* Option C: INDIVIDUAL */}
                      <div
                        onClick={() => {
                          setUpgradeForm(prev => ({
                            ...prev,
                            entityType: 'INDIVIDUAL',
                            documentFileName: 'Ho_So_Nang_Luc_Portfolio_Ca_Nhan.pdf'
                          }));
                        }}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          upgradeForm.entityType === 'INDIVIDUAL'
                            ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                            <User className="w-4 h-4" />
                          </div>
                          {upgradeForm.entityType === 'INDIVIDUAL' && (
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-bold text-slate-900">Cá nhân / Freelancer / CLB</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          Diễn giả, thợ ảnh, MC, nghệ sĩ tự do, CLB sinh viên tổ chức sự kiện.
                        </p>
                        <span className="mt-2.5 inline-block text-[10px] font-bold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded-md">
                          TK Cá nhân chính chủ
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Adaptive Profile Details */}
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      3. Thông tin định danh & Liên hệ ({upgradeForm.entityType === 'BUSINESS' ? 'Doanh nghiệp' : upgradeForm.entityType === 'HOUSEHOLD' ? 'Hộ kinh doanh' : 'Cá nhân'})
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Name field */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {upgradeForm.entityType === 'BUSINESS'
                            ? 'Tên Doanh nghiệp / Công ty (theo GPKD) *'
                            : upgradeForm.entityType === 'HOUSEHOLD'
                            ? 'Tên Hộ kinh doanh cá thể *'
                            : 'Họ và tên cá nhân / Nghệ danh *'}
                        </label>
                        <div className="relative">
                          {upgradeForm.entityType === 'BUSINESS' ? (
                            <Building2 className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          ) : upgradeForm.entityType === 'HOUSEHOLD' ? (
                            <Store className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          ) : (
                            <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          )}
                          <input
                            type="text"
                            placeholder={
                              upgradeForm.entityType === 'BUSINESS'
                                ? "VD: Công ty TNHH Sự Kiện Sài Gòn"
                                : upgradeForm.entityType === 'HOUSEHOLD'
                                ? "VD: Hộ Kinh Doanh Dịch Vụ Âm Thanh Ánh Sáng Minh Quân"
                                : "VD: Nguyễn Minh Quân"
                            }
                            value={upgradeForm.organizationName}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, organizationName: e.target.value })}
                            required={upgradeForm.entityType !== 'INDIVIDUAL'}
                            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Tax code: only for Business and Household */}
                      {upgradeForm.entityType !== 'INDIVIDUAL' ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {upgradeForm.entityType === 'BUSINESS' ? 'Mã số thuế Doanh nghiệp (MST) *' : 'Mã số thuế Hộ KD (10 số) *'}
                          </label>
                          <input
                            type="text"
                            placeholder="VD: 0318999888"
                            value={upgradeForm.taxCode}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, taxCode: e.target.value })}
                            required
                            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none font-mono"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mã số định danh / CCCD (Tùy chọn)
                          </label>
                          <input
                            type="text"
                            placeholder="Không bắt buộc - Có thể bổ sung sau"
                            value={upgradeForm.taxCode}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, taxCode: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none font-mono"
                          />
                        </div>
                      )}

                      {/* Representative */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {upgradeForm.entityType === 'BUSINESS'
                            ? 'Người đại diện pháp luật *'
                            : upgradeForm.entityType === 'HOUSEHOLD'
                            ? 'Họ tên Chủ hộ kinh doanh *'
                            : 'Họ và tên người đại diện liên hệ *'}
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Nguyễn Văn A"
                            value={upgradeForm.representativeName}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, representativeName: e.target.value })}
                            required
                            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Phone */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Số điện thoại liên hệ *
                        </label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="0908 123 456"
                            value={upgradeForm.phone}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, phone: e.target.value })}
                            required
                            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Email */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email làm việc chính thức *
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="email"
                            placeholder="contact@company.vn"
                            value={upgradeForm.email}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, email: e.target.value })}
                            required
                            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Address */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {upgradeForm.entityType === 'BUSINESS' ? 'Địa chỉ trụ sở theo GPKD *' : 'Địa chỉ liên hệ / Hoạt động *'}
                        </label>
                        <div className="relative">
                          <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Số nhà, đường, quận/huyện, TP..."
                            value={upgradeForm.address}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, address: e.target.value })}
                            required
                            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Trang web / Trang Fanpage / Kênh Portfolio
                      </label>
                      <div className="relative">
                        <Globe className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <input
                          type="url"
                          placeholder="https://"
                          value={upgradeForm.website}
                          onChange={(e) => setUpgradeForm({ ...upgradeForm, website: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Step 4: Bank Payout Account Configuration */}
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                        4. Tài khoản Ngân hàng nhận thanh toán / Giải ngân tiền vé & cọc *
                      </label>
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                        {upgradeForm.entityType === 'BUSINESS'
                          ? 'Bắt buộc: Tài khoản Doanh nghiệp'
                          : upgradeForm.entityType === 'HOUSEHOLD'
                          ? 'Tài khoản Hộ kinh doanh'
                          : 'Tài khoản Cá nhân chính chủ'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Ngân hàng thụ hưởng *
                        </label>
                        <select
                          value={upgradeForm.bankName}
                          onChange={(e) => setUpgradeForm({ ...upgradeForm, bankName: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-600 focus:outline-none bg-white font-medium"
                        >
                          <option value="Vietcombank - Ngân hàng Ngoại Thương Việt Nam">Vietcombank (VCB)</option>
                          <option value="Techcombank - Ngân hàng Kỹ Thương Việt Nam">Techcombank (TCB)</option>
                          <option value="MB Bank - Ngân hàng Quân Đội">MB Bank (MB)</option>
                          <option value="ACB - Ngân hàng Á Châu">ACB</option>
                          <option value="BIDV - Ngân hàng Đầu Tư và Phát Triển VN">BIDV</option>
                          <option value="VietinBank - Ngân hàng Công Thương Việt Nam">VietinBank</option>
                          <option value="VPBank - Ngân hàng Việt Nam Thịnh Vượng">VPBank</option>
                          <option value="TPBank - Ngân hàng Tiên Phong">TPBank</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Số tài khoản ngân hàng *
                        </label>
                        <input
                          type="text"
                          placeholder="VD: 1028999888"
                          value={upgradeForm.bankAccountNumber}
                          onChange={(e) => setUpgradeForm({ ...upgradeForm, bankAccountNumber: e.target.value })}
                          required
                          className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tên chủ tài khoản (Tự động đối soát) *
                        </label>
                        <input
                          type="text"
                          disabled
                          value={
                            upgradeForm.entityType === 'BUSINESS'
                              ? (upgradeForm.organizationName || 'TÊN CÔNG TY TRÊN GPKD').toUpperCase()
                              : upgradeForm.entityType === 'HOUSEHOLD'
                              ? (upgradeForm.organizationName || upgradeForm.representativeName || 'TÊN HỘ KINH DOANH').toUpperCase()
                              : (upgradeForm.representativeName || 'HỌ TÊN CÁ NHÂN CHÍNH CHỦ').toUpperCase()
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 cursor-not-allowed"
                        />
                      </div>
                    </div>

                    {/* Legal Bank Account Callout */}
                    {upgradeForm.entityType === 'BUSINESS' ? (
                      <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5 leading-relaxed">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-amber-950 font-bold">Ràng buộc pháp lý Tài khoản Doanh nghiệp:</strong>
                          Theo Luật Quản lý Thuế & quy định TMĐT tại Việt Nam, tiền bán vé sự kiện và doanh thu dịch vụ của Doanh nghiệp bắt buộc phải chuyển vào <strong>Tài khoản thanh toán đứng tên Doanh nghiệp</strong> đã đăng ký thuế (không chấp nhận tài khoản cá nhân của Giám đốc hay nhân viên) để xuất hóa đơn VAT hợp lệ cho người tham gia.
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-emerald-950 font-bold">Giải ngân an toàn qua Tài khoản Cá nhân:</strong>
                          Dòng tiền bán vé sẽ được giải ngân trực tiếp về tài khoản ngân hàng chính chủ của bạn (tên chủ tài khoản trùng khớp với họ tên cá nhân đăng ký).
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Step 5: Domain Specific Qualifications */}
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      5. Năng lực chuyên môn & Kinh nghiệm thực tế
                    </label>

                    {selectedUpgradeRole === 'ORGANIZER' ? (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Quy mô sự kiện dự kiến tổ chức
                          </label>
                          <select
                            value={upgradeForm.eventScale}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, eventScale: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none bg-white"
                          >
                            <option value="Dưới 100 khách">Sự kiện nhỏ (Dưới 100 người tham dự)</option>
                            <option value="100 - 500 khách">Sự kiện vừa (100 - 500 người tham dự)</option>
                            <option value="500 - 2.000 khách">Sự kiện lớn (500 - 2.000 người tham dự)</option>
                            <option value="Trên 2.000 khách / Sân vận động">Đại nhạc hội / Sân vận động (Trên 2.000 người)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Giới thiệu năng lực, các sự kiện từng tổ chức & kế hoạch sắp tới *
                          </label>
                          <textarea
                            rows={4}
                            placeholder="Mô tả kinh nghiệm tổ chức, các dự án tiêu biểu đã thực hiện, đối tác bảo trợ hoặc kế hoạch tổ chức sự kiện trên nền tảng..."
                            value={upgradeForm.experienceDescription}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, experienceDescription: e.target.value })}
                            required
                            className="w-full rounded-none border border-slate-200 p-3 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Danh mục dịch vụ cung cấp chính *
                            </label>
                            <select
                              value={upgradeForm.vendorCategory}
                              onChange={(e) => setUpgradeForm({ ...upgradeForm, vendorCategory: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none bg-white"
                            >
                              <option value="Âm thanh - Ánh sáng & Sân khấu">Âm thanh - Ánh sáng & Sân khấu</option>
                              <option value="Màn hình LED & Thiết bị trình chiếu">Màn hình LED & Trình chiếu</option>
                              <option value="MC, Ca sĩ & Vũ đoàn biểu diễn">MC, Ca sĩ & Nghệ sĩ biểu diễn</option>
                              <option value="Quay phim, Chụp ảnh & Livestream">Quay phim, Chụp ảnh & Livestream</option>
                              <option value="Catering ẩm thực & Tiệc teabreak">Catering ẩm thực & Tiệc teabreak</option>
                              <option value="Thiết kế, Trang trí & Thi công photobooth">Trang trí & Thi công photobooth</option>
                              <option value="Địa điểm & Trung tâm hội nghị">Địa điểm & Trung tâm hội nghị</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Khu vực hoạt động & Cung cấp dịch vụ
                            </label>
                            <input
                              type="text"
                              placeholder="VD: TP. Hồ Chí Minh & các tỉnh lân cận"
                              value={upgradeForm.serviceArea}
                              onChange={(e) => setUpgradeForm({ ...upgradeForm, serviceArea: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mô tả trang thiết bị, gói dịch vụ & năng lực cung ứng *
                          </label>
                          <textarea
                            rows={4}
                            placeholder="Mô tả chi tiết trang thiết bị sở hữu (nhãn hiệu loa, đèn, kích thước sân khấu...), đội ngũ nhân sự kỹ thuật và các gói dịch vụ sẵn sàng cung cấp..."
                            value={upgradeForm.experienceDescription}
                            onChange={(e) => setUpgradeForm({ ...upgradeForm, experienceDescription: e.target.value })}
                            required
                            className="w-full rounded-none border border-slate-200 p-3 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Step 6: KYC & Document Attachment Simulation */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                        6. Đính kèm Hồ sơ pháp lý / Hồ sơ năng lực (KYC)
                      </label>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {upgradeForm.entityType === 'BUSINESS'
                          ? 'Giấy phép ĐKKD / Quyết định thành lập'
                          : upgradeForm.entityType === 'HOUSEHOLD'
                          ? 'Giấy chứng nhận Đăng ký Hộ kinh doanh'
                          : 'Hồ sơ năng lực / Portfolio (Tùy chọn)'}
                      </span>
                    </div>
                    <div className="p-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition text-center flex flex-col items-center justify-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-700">
                          {upgradeForm.documentFileName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Đã đính kèm tệp PDF xác thực (Tối đa 25MB)
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer">
                        Thay đổi tệp đính kèm
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 italic">
                      * Hồ sơ cung cấp được bảo mật tuyệt đối và chỉ dùng để Ban Quản Trị đối soát quyền hạn pháp lý trước khi cấp quyền tổ chức/bán dịch vụ.
                    </p>
                  </div>

                  {/* Form Submission Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                    {isEditingUpgrade ? (
                      <button
                        type="button"
                        onClick={() => setIsEditingUpgrade(false)}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                      >
                        Hủy chỉnh sửa
                      </button>
                    ) : <div />}

                    <button
                      type="submit"
                      disabled={isSubmittingUpgrade}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingUpgrade ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang gửi hồ sơ...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Gửi hồ sơ yêu cầu nâng cấp</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: Payment & Tickets */}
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
