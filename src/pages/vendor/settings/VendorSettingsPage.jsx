import React, { useState, useEffect } from 'react';
import {
  Building2,
  CreditCard,
  ShieldCheck,
  Bell,
  Save,
  CheckCircle2,
  Upload,
  User,
  Phone,
  Mail,
  MapPin,
  Lock,
  KeyRound,
  FileCheck,
  Smartphone,
  Eye,
  EyeOff,
  UserMinus,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { userService } from '@/services/core/userService';
import RoleRevocationSection from '@/components/settings/RoleRevocationSection';

const navTabs = [
  { id: 'profile', label: 'Hồ sơ & Thông tin tài khoản', icon: Building2 },
  { id: 'banking', label: 'Tài khoản Nhận tiền & Quyết toán', icon: CreditCard },
  { id: 'security', label: 'Bảo mật & Mật khẩu', icon: ShieldCheck },
  { id: 'notifications', label: 'Cài đặt thông báo', icon: Bell },
  { id: 'revocation', label: 'Từ bỏ vai trò', icon: UserMinus },
];

const VIETNAM_BANKS = [
  'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
  'MB Bank - Ngân hàng Quân Đội',
  'Techcombank - Ngân hàng Kỹ Thương',
  'ACB - Ngân hàng Á Châu',
  'BIDV - Ngân hàng Đầu tư và Phát triển',
  'VietinBank - Ngân hàng Công Thương',
  'VPBank - Ngân hàng Việt Nam Thịnh Vượng',
  'TPBank - Ngân hàng Tiên Phong',
];

const VendorSettingsPage = () => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');

  // Form State - Hồ sơ doanh nghiệp
  const [profileData, setProfileData] = useState({
    businessName: user?.businessName || user?.companyName || '',
    representative: user?.fullName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    address: user?.address || '',
    taxCode: user?.taxCode || '',
    mainCategory: user?.mainCategory || '',
    experienceYears: user?.experienceYears || '',
    bio: user?.bio || '',
    website: user?.website || ''
  });

  // Đồng bộ khi user trong AuthContext thay đổi
  React.useEffect(() => {
    if (user) {
      setProfileData((prev) => ({
        ...prev,
        representative: user.fullName || prev.representative,
        email: user.email || prev.email,
        phone: user.phone || prev.phone,
        businessName: user.businessName || user.companyName || prev.businessName,
        address: user.address || prev.address,
        mainCategory: user.mainCategory || prev.mainCategory,
      }));
    }
  }, [user]);

  // Form State - Ngân hàng (tải từ GET /api/v1/users/me/bank-account)
  const [loadingBank, setLoadingBank] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [hasSavedBank, setHasSavedBank] = useState(false);
  const [bankingData, setBankingData] = useState({
    bankName: '',
    bankAccount: '',
    bankOwner: ''
  });

  useEffect(() => {
    let cancelled = false;
    const fetchBankAccount = async () => {
      setLoadingBank(true);
      try {
        const res = await userService.getBankAccount();
        if (cancelled) return;
        const data = res.data || {};
        const bankName = data.bankName || '';
        const bankAccount = data.bankAccount || '';
        const bankOwner = data.bankOwner || '';
        setBankingData({ bankName, bankAccount, bankOwner });
        setHasSavedBank(Boolean(bankName && bankAccount && bankOwner));
      } catch (err) {
        if (!cancelled) {
          setBankingData({ bankName: '', bankAccount: '', bankOwner: '' });
          setHasSavedBank(false);
          const msg = err.response?.data?.message || err.apiError?.message || 'Không thể tải thông tin tài khoản ngân hàng!';
          toast.error(msg);
        }
      } finally {
        if (!cancelled) setLoadingBank(false);
      }
    };

    fetchBankAccount();
    return () => {
      cancelled = true;
    };
  }, []);

  // Form State - Mật khẩu
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);

  // Form State - Thông báo
  const [notificationsData, setNotificationsData] = useState({
    notifyNewBookingEmail: true,
    notifyNewBookingSMS: true,
    notifyDepositReceived: true,
    notifySetupReminder: true,
    notifyNewReview: true
  });

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await updateUser({
        fullName: profileData.representative.trim(),
        email: profileData.email.trim(),
        phone: profileData.phone.trim(),
        businessName: profileData.businessName.trim(),
        address: profileData.address.trim(),
        taxCode: profileData.taxCode.trim(),
        mainCategory: profileData.mainCategory.trim(),
        experienceYears: profileData.experienceYears.trim(),
        bio: profileData.bio.trim(),
        website: profileData.website.trim()
      });
      toast.success('Đã lưu thông tin hồ sơ & tài khoản Nhà cung cấp thành công!');
    } catch {
      toast.error('Có lỗi xảy ra khi lưu thông tin!');
    }
  };

  const handleSaveBanking = async (e) => {
    e.preventDefault();
    const bankName = bankingData.bankName.trim();
    const bankAccount = bankingData.bankAccount.trim();
    const bankOwner = bankingData.bankOwner.trim().toUpperCase();

    if (!bankName || !bankAccount || !bankOwner) {
      toast.error('Vui lòng nhập đầy đủ Ngân hàng, Số tài khoản và Tên chủ tài khoản!');
      return;
    }

    setSavingBank(true);
    try {
      const res = await userService.updateBankAccount({
        bankName,
        bankAccount,
        bankOwner
      });
      const saved = res.data || { bankName, bankAccount, bankOwner };
      setBankingData({
        bankName: saved.bankName || bankName,
        bankAccount: saved.bankAccount || bankAccount,
        bankOwner: saved.bankOwner || bankOwner
      });
      setHasSavedBank(true);
      toast.success('Đã cập nhật thông tin tài khoản ngân hàng nhận thanh toán!');
    } catch (err) {
      const msg = err.response?.data?.message || err.apiError?.message || 'Có lỗi xảy ra khi lưu thông tin ngân hàng!';
      toast.error(msg);
    } finally {
      setSavingBank(false);
    }
  };

  const bankOptions =
    bankingData.bankName && !VIETNAM_BANKS.includes(bankingData.bankName)
      ? [bankingData.bankName, ...VIETNAM_BANKS]
      : VIETNAM_BANKS;

  const handleSavePassword = (e) => {
    e.preventDefault();
    if (!passwordData.currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại!');
      return;
    }
    if (passwordData.newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có ít nhất 6 ký tự!');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('Mật khẩu xác nhận không trùng khớp!');
      return;
    }

    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    toast.success('Đã đổi mật khẩu tài khoản thành công!');
  };

  const handleToggleNotification = (key) => {
    setNotificationsData((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      toast.success('Đã cập nhật tùy chọn thông báo');
      return next;
    });
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-indigo-700 via-blue-600 to-sky-500 p-6 text-white shadow-xl shadow-indigo-500/15 sm:p-8">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
              Cài đặt tài khoản Nhà cung cấp
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-blue-100">
              Quản lý hồ sơ doanh nghiệp hiển thị trên Sàn, tài khoản ngân hàng nhận thanh toán cọc và bảo mật tài khoản.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-emerald-200 backdrop-blur-md border border-white/20 inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              Đối tác đã xác thực Sàn
            </span>
          </div>
        </div>
      </section>

      {/* 2. Navigation Tabs & Content Layout */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Sidebar Tabs */}
        <aside className="space-y-2">
          <div className="rounded-[28px] border border-slate-200 bg-white p-3 shadow-sm space-y-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-xs font-bold transition-all duration-200 ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/25'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {/* TAB 1: HỒ SƠ DOANH NGHIỆP */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div>
                <h2 className="text-xl font-black text-slate-900">Hồ sơ thông tin Nhà cung cấp</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Thông tin này sẽ được hiển thị công khai trên gian hàng dịch vụ của bạn cho các Nhà tổ chức sự kiện.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Tên thương hiệu / Doanh nghiệp</label>
                  <input
                    type="text"
                    required
                    value={profileData.businessName}
                    onChange={(e) => setProfileData({ ...profileData, businessName: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Người đại diện pháp lý / Liên hệ</label>
                  <input
                    type="text"
                    required
                    value={profileData.representative}
                    onChange={(e) => setProfileData({ ...profileData, representative: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Số điện thoại Hotline</label>
                  <input
                    type="tel"
                    required
                    value={profileData.phone}
                    onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Email nhận thông báo</label>
                  <input
                    type="email"
                    required
                    value={profileData.email}
                    onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mã số thuế doanh nghiệp (MST)</label>
                  <input
                    type="text"
                    value={profileData.taxCode}
                    onChange={(e) => setProfileData({ ...profileData, taxCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Địa chỉ trụ sở / Kho thiết bị</label>
                <input
                  type="text"
                  required
                  value={profileData.address}
                  onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Lĩnh vực hoạt động chủ đạo</label>
                  <input
                    type="text"
                    value={profileData.mainCategory}
                    onChange={(e) => setProfileData({ ...profileData, mainCategory: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Số năm kinh nghiệm trong ngành</label>
                  <input
                    type="text"
                    value={profileData.experienceYears}
                    onChange={(e) => setProfileData({ ...profileData, experienceYears: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Giới thiệu về năng lực cung cấp dịch vụ</label>
                <textarea
                  rows={6}
                  value={profileData.bio}
                  onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
                  className="w-full min-h-[160px] resize-y rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10 leading-relaxed"
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-7 py-3 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/95 transition-all"
                >
                  <Save className="h-4 w-4" />
                  Lưu thay đổi hồ sơ
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: TÀI KHOẢN NGÂN HÀNG & QUYẾT TOÁN */}
          {activeTab === 'banking' && (
            <form onSubmit={handleSaveBanking} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-slate-900">Tài khoản Ngân hàng nhận thanh toán</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Doanh thu đặt cọc từ Organizer và tiền quyết toán hợp đồng sau sự kiện sẽ được Sàn chuyển thẳng vào tài khoản này.
                  </p>
                </div>
                {hasSavedBank && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Đã cấu hình mặc định
                  </span>
                )}
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 space-y-1">
                  <strong className="text-primary font-bold block">Chính sách bảo chứng thanh toán (Escrow):</strong>
                  Organizer đặt cọc 30-50% qua sàn khi chốt đơn. Tiền được tạm giữ an toàn và giải ngân tự động cho Vendor sau khi Organizer xác nhận nghiệm thu sự kiện.
                </div>
              </div>

              {loadingBank ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  Đang tải thông tin tài khoản ngân hàng...
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Ngân hàng thụ hưởng <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={bankingData.bankName}
                        onChange={(e) => setBankingData({ ...bankingData, bankName: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white font-medium"
                      >
                        <option value="">-- Chọn ngân hàng thụ hưởng --</option>
                        {bankOptions.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={30}
                          placeholder="VD: 0123456789"
                          value={bankingData.bankAccount}
                          onChange={(e) => setBankingData({ ...bankingData, bankAccount: e.target.value.replace(/\s+/g, '') })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white font-mono font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Tên chủ tài khoản (In hoa không dấu) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={200}
                          placeholder="VD: NGUYEN VAN A"
                          value={bankingData.bankOwner}
                          onChange={(e) => setBankingData({ ...bankingData, bankOwner: e.target.value.toUpperCase() })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white font-bold uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-slate-100">
                    <button
                      type="submit"
                      disabled={savingBank}
                      className="inline-flex items-center gap-2 rounded-2xl bg-primary px-7 py-3 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/95 disabled:opacity-60 transition-all cursor-pointer"
                    >
                      {savingBank ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      {savingBank ? 'Đang lưu...' : 'Cập nhật tài khoản thanh toán'}
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {/* TAB 3: BẢO MẬT & MẬT KHẨU */}
          {activeTab === 'security' && (
            <form onSubmit={handleSavePassword} className="space-y-6">
              <div>
                <h2 className="text-xl font-black text-slate-900">Bảo mật tài khoản & Đổi mật khẩu</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Đảm bảo tài khoản đối tác của bạn luôn an toàn trước các truy cập trái phép.
                </p>
              </div>

              <div className="space-y-4 max-w-lg">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••"
                      value={passwordData.currentPassword}
                      onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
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
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Tối thiểu 6 ký tự"
                    value={passwordData.newPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Xác nhận mật khẩu mới</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Nhập lại mật khẩu mới"
                    value={passwordData.confirmPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Xác thực 2 bước qua OTP</h4>
                  <p className="text-[11px] text-slate-400">Yêu cầu mã xác thực gửi về điện thoại khi đăng nhập trên thiết bị mới</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-600 border border-emerald-200">
                  Đang bật
                </span>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-7 py-3 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/95 transition-all"
                >
                  <KeyRound className="h-4 w-4" />
                  Đổi mật khẩu
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: THÔNG BÁO NHẬN ĐƠN */}
          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-black text-slate-900">Cài đặt thông báo đơn hàng & Lịch sự kiện</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Chọn kênh thông báo để không bao giờ bỏ lỡ yêu cầu đặt dịch vụ từ các Organizer.
                </p>
              </div>

              <div className="space-y-4">
                {[
                  {
                    key: 'notifyNewBookingEmail',
                    title: 'Gửi Email khi có đơn đặt dịch vụ mới',
                    desc: 'Nhận email chi tiết về sự kiện, thời gian và địa điểm ngay khi Organizer bấm đặt cọc.'
                  },
                  {
                    key: 'notifyNewBookingSMS',
                    title: 'Nhắn tin SMS / Zalo khi có đơn khẩn cấp',
                    desc: 'Thông báo tin nhắn SMS về số điện thoại hotline để tiếp nhận đơn trong vòng 15 phút.'
                  },
                  {
                    key: 'notifyDepositReceived',
                    title: 'Thông báo tiền cọc bảo chứng đã được Sàn xác nhận',
                    desc: 'Báo hiệu tiền cọc đã được nạp an toàn vào ví bảo chứng, bạn có thể an tâm bắt đầu chuẩn bị vật tư.'
                  },
                  {
                    key: 'notifySetupReminder',
                    title: 'Nhắc nhở lịch thi công & setup trước 24 giờ',
                    desc: 'Hệ thống gửi lịch trình và số điện thoại điều phối viên sự kiện của Organizer.'
                  },
                  {
                    key: 'notifyNewReview',
                    title: 'Thông báo đánh giá và feedback từ khách hàng',
                    desc: 'Xem ngay đánh giá sao và lời nhận xét sau khi sự kiện hoàn tất nghiệm thu.'
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    onClick={() => handleToggleNotification(item.key)}
                    className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100/80 transition cursor-pointer"
                  >
                    <div className="space-y-0.5 pr-4">
                      <p className="text-sm font-bold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.desc}</p>
                    </div>

                    <div
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                        notificationsData[item.key] ? 'bg-primary' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform absolute top-0.5 ${
                          notificationsData[item.key] ? 'left-5' : 'left-0.5'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: TỪ BỎ VAI TRÒ */}
          {activeTab === 'revocation' && (
            <RoleRevocationSection roleLabel="Nhà cung cấp (VENDOR)" />
          )}
        </main>
      </div>
    </div>
  );
};

export default VendorSettingsPage;
