import React, { useState, useEffect } from 'react';
import {
  Building2,
  CreditCard,
  Ticket,
  ShieldCheck,
  Bell,
  Save,
  User,
  Phone,
  Mail,
  MapPin,
  Globe,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  UserMinus
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { userService } from '@/services/core/userService';
import { authService } from '@/services/core/authService';
import RoleRevocationSection from '@/components/settings/RoleRevocationSection';

const navTabs = [
  { id: 'profile', label: 'Hồ sơ đơn vị tổ chức', icon: Building2 },
  { id: 'banking', label: 'Tài khoản Nhận tiền & Quyết toán', icon: CreditCard },
  { id: 'ticketing', label: 'Chính sách Vé & Bán vé', icon: Ticket },
  { id: 'security', label: 'Bảo mật & Mật khẩu', icon: ShieldCheck },
  { id: 'notifications', label: 'Cài đặt thông báo', icon: Bell },
  { id: 'revocation', label: 'Từ bỏ vai trò', icon: UserMinus },
];

export const VIETNAM_BANKS = [
  'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
  'MB Bank - Ngân hàng Quân Đội',
  'Techcombank - Ngân hàng Kỹ Thương',
  'ACB - Ngân hàng Á Châu',
  'BIDV - Ngân hàng Đầu tư và Phát triển',
  'VietinBank - Ngân hàng Công Thương',
  'VPBank - Ngân hàng Việt Nam Thịnh Vượng',
  'TPBank - Ngân hàng Tiên Phong',
  'Agribank - Ngân hàng Nông nghiệp & PTNT',
];

const OrganizerSettingsPage = () => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);
  const [loadingBank, setLoadingBank] = useState(false);
  const [hasSavedBank, setHasSavedBank] = useState(false);

  // Form State - Hồ sơ đơn vị (từ dữ liệu thật của user)
  const [profileData, setProfileData] = useState({
    companyName: user?.companyName || user?.businessName || user?.fullName || '',
    businessName: user?.companyName || user?.businessName || user?.fullName || '',
    // An organizer's fullName is the company; the person is stored separately as representative.
    representative: user?.representative || '',
    phone: user?.phone || '',
    email: user?.email || '',
    address: user?.address || '',
    taxCode: user?.taxCode || '',
    category: user?.category || '',
    website: user?.website || '',
    bio: user?.bio || ''
  });

  useEffect(() => {
    if (user) {
      const comp = user.companyName || user.businessName || user.fullName || '';
      setProfileData((prev) => ({
        ...prev,
        companyName: comp,
        businessName: comp,
        representative: user.representative || prev.representative,
        phone: user.phone ?? prev.phone,
        email: user.email ?? prev.email,
        address: user.address ?? prev.address,
        taxCode: user.taxCode ?? prev.taxCode,
        category: user.category ?? prev.category,
        website: user.website ?? prev.website
      }));
    }
  }, [user]);

  // Form State - Ngân hàng (tải từ GET /api/v1/users/me/bank-account)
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
      } catch {
        // 404 hoặc chưa có thông tin ngân hàng -> giữ các ô trống để người dùng nhập mới
        if (!cancelled) {
          setBankingData({ bankName: '', bankAccount: '', bankOwner: '' });
          setHasSavedBank(false);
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

  // Form State - Chính sách Vé
  const [ticketPolicy, setTicketPolicy] = useState({
    refundPolicy: 'flexible',
    maxTicketsPerOrder: 10,
    allowVatInvoice: true,
    requireAttendeeId: true
  });

  // Form State - Mật khẩu
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);

  // Form State - Thông báo
  const [notificationsData, setNotificationsData] = useState({
    notifyNewTicketEmail: true,
    notifyNewTicketSMS: false,
    notifyDailyReport: true,
    notifyCheckinAlert: true
  });

  const handleSave = async (e) => {
    e.preventDefault();
    // The password tab changes only the password, through Auth; it used to fall through to the
    // profile save below and report success while the password stayed the same.
    if (activeTab === 'security') {
      const { currentPassword, newPassword, confirmPassword } = passwordData;
      if (!currentPassword || !newPassword) {
        toast.error('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới!');
        return;
      }
      if (newPassword.length < 6) {
        toast.error('Mật khẩu mới phải có ít nhất 6 ký tự!');
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error('Mật khẩu xác nhận không khớp!');
        return;
      }
      setSaving(true);
      try {
        await authService.changePassword(currentPassword, newPassword);
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
      } catch (err) {
        toast.error(err.apiError?.message || 'Đổi mật khẩu thất bại, vui lòng thử lại.');
      } finally {
        setSaving(false);
      }
      return;
    }
    setSaving(true);
    try {
      if (activeTab === 'banking') {
        const bankName = bankingData.bankName.trim();
        const bankAccount = bankingData.bankAccount.trim();
        const bankOwner = bankingData.bankOwner.trim().toUpperCase();

        if (!bankName || !bankAccount || !bankOwner) {
          toast.error('Vui lòng nhập đầy đủ Ngân hàng, Số tài khoản và Tên chủ tài khoản!');
          return;
        }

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
        toast.success('Đã lưu tài khoản ngân hàng mặc định!');
        return;
      }

      const comp = profileData.companyName || profileData.businessName;
      await updateUser({
        fullName: comp || profileData.representative,
        representative: profileData.representative,
        companyName: comp,
        businessName: comp,
        phone: profileData.phone,
        address: profileData.address,
        website: profileData.website,
        taxCode: profileData.taxCode
      });

      // Nếu người dùng cũng đã điền đầy đủ thông tin ngân hàng thì lưu đồng thời
      if (
        bankingData.bankName.trim() &&
        bankingData.bankAccount.trim() &&
        bankingData.bankOwner.trim()
      ) {
        const res = await userService.updateBankAccount({
          bankName: bankingData.bankName.trim(),
          bankAccount: bankingData.bankAccount.trim(),
          bankOwner: bankingData.bankOwner.trim().toUpperCase()
        });
        const saved = res.data || {};
        setBankingData({
          bankName: saved.bankName || bankingData.bankName.trim(),
          bankAccount: saved.bankAccount || bankingData.bankAccount.trim(),
          bankOwner: saved.bankOwner || bankingData.bankOwner.trim().toUpperCase()
        });
        setHasSavedBank(true);
      }

      toast.success('Đã lưu cấu hình hệ thống thành công!');
    } catch (err) {
      const msg = err.response?.data?.message || err.apiError?.message || 'Có lỗi xảy ra khi lưu cấu hình!';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const bankOptions =
    bankingData.bankName && !VIETNAM_BANKS.includes(bankingData.bankName)
      ? [bankingData.bankName, ...VIETNAM_BANKS]
      : VIETNAM_BANKS;

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
          <div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight font-headline">
              Cài đặt hệ thống Nhà tổ chức
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Quản lý hồ sơ thương hiệu, tài khoản nhận tiền vé, chính sách phát hành vé và bảo mật.
            </p>
          </div>
          {activeTab !== 'revocation' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          )}
        </div>

        {/* Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Navigation Tabs */}
          <div className="lg:col-span-1 space-y-1.5">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left text-sm font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/60'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Form Content */}
          <div className="lg:col-span-3 bg-white rounded-[28px] border border-slate-200/80 p-6 sm:p-8 shadow-sm">
            {activeTab === 'revocation' ? (
              <RoleRevocationSection roleLabel="Nhà tổ chức (ORGANIZER)" />
            ) : (
            <form onSubmit={handleSave} className="space-y-6">
              {/* TAB 1: PROFILE */}
              {activeTab === 'profile' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Hồ sơ thương hiệu & Pháp nhân
                  </h3>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Tên đơn vị / Thương hiệu</label>
                      <div className="relative">
                        <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Nhập tên đơn vị tổ chức"
                          value={profileData.companyName || profileData.businessName}
                          onChange={(e) => setProfileData({ ...profileData, companyName: e.target.value, businessName: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Người đại diện</label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Nhập họ tên người đại diện"
                          value={profileData.representative}
                          onChange={(e) => setProfileData({ ...profileData, representative: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Số điện thoại Hotline</label>
                      <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="tel"
                          placeholder="VD: 0908123456"
                          value={profileData.phone}
                          onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Email liên hệ sự kiện</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="email"
                          disabled
                          value={profileData.email}
                          onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-4 text-sm text-slate-500 outline-none cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Mã số thuế</label>
                      <input
                        type="text"
                        placeholder="Nhập mã số thuế doanh nghiệp (nếu có)"
                        value={profileData.taxCode}
                        onChange={(e) => setProfileData({ ...profileData, taxCode: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Website chính thức</label>
                      <div className="relative">
                        <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="url"
                          placeholder="https://example.com"
                          value={profileData.website}
                          onChange={(e) => setProfileData({ ...profileData, website: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Địa chỉ trụ sở</label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Nhập địa chỉ trụ sở"
                        value={profileData.address}
                        onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BANKING */}
              {activeTab === 'banking' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="text-lg font-bold text-slate-900">
                      Tài khoản Ngân hàng Quyết toán tiền vé
                    </h3>
                    {hasSavedBank && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã cấu hình mặc định
                      </span>
                    )}
                  </div>

                  <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 text-xs text-blue-900 leading-relaxed">
                    <strong>Cơ chế thanh toán:</strong> Tài khoản ngân hàng lưu tại đây sẽ được tự động điền sẵn (pre-fill) mỗi khi bạn tạo lệnh rút doanh thu khả dụng trong mục Tài chính.
                  </div>

                  {loadingBank ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                      <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                      Đang tải thông tin tài khoản ngân hàng...
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Ngân hàng thụ hưởng <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={bankingData.bankName}
                          onChange={(e) => setBankingData({ ...bankingData, bankName: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        >
                          <option value="">-- Chọn ngân hàng thụ hưởng --</option>
                          {bankOptions.map((b) => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            maxLength={30}
                            placeholder="VD: 0123456789"
                            value={bankingData.bankAccount}
                            onChange={(e) => setBankingData({ ...bankingData, bankAccount: e.target.value.replace(/\s+/g, '') })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-mono font-bold outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Tên chủ tài khoản (In hoa không dấu) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            maxLength={200}
                            placeholder="VD: NGUYEN VAN A"
                            value={bankingData.bankOwner}
                            onChange={(e) => setBankingData({ ...bankingData, bankOwner: e.target.value.toUpperCase() })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-bold uppercase outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: TICKETING POLICY */}
              {activeTab === 'ticketing' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Chính sách Vé & Bán vé mặc định
                  </h3>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Chính sách hoàn vé mặc định</label>
                    <select
                      value={ticketPolicy.refundPolicy}
                      onChange={(e) => setTicketPolicy({ ...ticketPolicy, refundPolicy: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                    >
                      <option value="flexible">Linh hoạt: Cho phép hoàn vé trước khi sự kiện diễn ra 48 giờ</option>
                      <option value="strict">Chặt chẽ: Chỉ hoàn vé khi sự kiện bị hủy từ phía ban tổ chức</option>
                      <option value="non-refundable">Không hoàn tiền: Tất cả vé đã bán không được hoàn trả</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Số lượng vé tối đa cho một đơn hàng</label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={ticketPolicy.maxTicketsPerOrder}
                      onChange={(e) => setTicketPolicy({ ...ticketPolicy, maxTicketsPerOrder: Number(e.target.value) })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                    />
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Hỗ trợ xuất hóa đơn VAT</h4>
                      <p className="text-xs text-slate-500">Cho phép khách hàng điền thông tin xuất hóa đơn đỏ công ty khi thanh toán.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={ticketPolicy.allowVatInvoice}
                      onChange={(e) => setTicketPolicy({ ...ticketPolicy, allowVatInvoice: e.target.checked })}
                      className="h-5 w-5 text-indigo-600 rounded cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* TAB 4: SECURITY */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Bảo mật tài khoản & Đổi mật khẩu
                  </h3>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={passwordData.currentPassword}
                          onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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

                    <div className="grid gap-5 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Mật khẩu mới</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Tối thiểu 6 ký tự"
                          value={passwordData.newPassword}
                          onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Xác nhận mật khẩu mới</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Nhập lại mật khẩu mới"
                          value={passwordData.confirmPassword}
                          onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Cấu hình Thông báo
                  </h3>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50">
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">Email thông báo vé bán mới</h4>
                        <p className="text-xs text-slate-500">Nhận email ngay khi có khách đặt mua vé thành công.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationsData.notifyNewTicketEmail}
                        onChange={(e) => setNotificationsData({ ...notificationsData, notifyNewTicketEmail: e.target.checked })}
                        className="h-5 w-5 text-indigo-600 rounded cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50">
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">Báo cáo doanh thu hằng ngày</h4>
                        <p className="text-xs text-slate-500">Tổng kết số lượng vé và số tiền thu được vào lúc 23:00 mỗi ngày.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationsData.notifyDailyReport}
                        onChange={(e) => setNotificationsData({ ...notificationsData, notifyDailyReport: e.target.checked })}
                        className="h-5 w-5 text-indigo-600 rounded cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50">
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">Cảnh báo tiến độ Check-in</h4>
                        <p className="text-xs text-slate-500">Nhận cảnh báo khi tỷ lệ check-in đạt 50%, 80%, 100% sức chứa.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationsData.notifyCheckinAlert}
                        onChange={(e) => setNotificationsData({ ...notificationsData, notifyCheckinAlert: e.target.checked })}
                        className="h-5 w-5 text-indigo-600 rounded cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrganizerSettingsPage;
