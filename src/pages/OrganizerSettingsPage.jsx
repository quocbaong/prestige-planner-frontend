import React, { useState } from 'react';
import {
  Building2,
  CreditCard,
  Ticket,
  ShieldCheck,
  Bell,
  Save,
  CheckCircle2,
  User,
  Phone,
  Mail,
  MapPin,
  Globe,
  Lock,
  Eye,
  EyeOff,
  Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../stores/useAuth';

const navTabs = [
  { id: 'profile', label: 'Hồ sơ đơn vị tổ chức', icon: Building2 },
  { id: 'banking', label: 'Tài khoản Nhận tiền & Quyết toán', icon: CreditCard },
  { id: 'ticketing', label: 'Chính sách Vé & Bán vé', icon: Ticket },
  { id: 'security', label: 'Bảo mật & Mật khẩu', icon: ShieldCheck },
  { id: 'notifications', label: 'Cài đặt thông báo', icon: Bell },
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

const OrganizerSettingsPage = () => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');

  // Form State - Hồ sơ đơn vị
  const [profileData, setProfileData] = useState({
    companyName: user?.companyName || user?.businessName || 'Công ty Cổ phần Tổ chức Sự kiện Prestige',
    businessName: user?.companyName || user?.businessName || 'Công ty Cổ phần Tổ chức Sự kiện Prestige',
    representative: user?.fullName || 'Nguyễn Quốc Bảo',
    phone: user?.phone || '0908 123 456',
    email: user?.email || 'organizer@prestigeplanner.com',
    address: user?.address || 'Quận 7, TP. Hồ Chí Minh',
    taxCode: user?.taxCode || '0316998877',
    category: user?.category || 'Hội nghị doanh nghiệp, Gala Dinner & Lễ hội âm nhạc',
    website: user?.website || 'https://prestigeplanner.com',
    bio: 'Đơn vị chuyên tổ chức sự kiện chuyên nghiệp với quy mô từ 500 - 10.000 khách tham dự.'
  });

  React.useEffect(() => {
    if (user) {
      const comp = user.companyName || user.businessName || 'Công ty Cổ phần Tổ chức Sự kiện Prestige';
      setProfileData((prev) => ({
        ...prev,
        companyName: comp,
        businessName: comp,
        representative: user.fullName || prev.representative,
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
        address: user.address || prev.address,
        taxCode: user.taxCode || prev.taxCode,
        category: user.category || prev.category,
        website: user.website || prev.website
      }));
    }
  }, [user]);

  // Form State - Ngân hàng
  const [bankingData, setBankingData] = useState({
    bankName: 'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
    accountNumber: '0071008899889',
    accountHolder: (user?.fullName || 'PRESTIGE EVENTS JSC').toUpperCase(),
    branch: 'Chi nhánh Nam Sài Gòn',
    autoPayout: true
  });

  // Form State - Chính sách Vé
  const [ticketPolicy, setTicketPolicy] = useState({
    refundPolicy: 'flexible', // flexible | strict | non-refundable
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
    try {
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
      toast.success('Đã lưu cấu hình hệ thống thành công!');
    } catch {
      toast.error('Có lỗi xảy ra khi lưu cấu hình!');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              Cấu hình Nhà tổ chức
            </div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight font-headline">
              Cài đặt hệ thống Nhà tổ chức
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Quản lý hồ sơ thương hiệu, tài khoản nhận tiền vé, chính sách phát hành vé và bảo mật.
            </p>
          </div>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Lưu thay đổi
          </button>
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
                          value={profileData.companyName || profileData.businessName}
                          onChange={(e) => setProfileData({ ...profileData, companyName: e.target.value, businessName: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Người đại diện</label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={profileData.representative}
                          onChange={(e) => setProfileData({ ...profileData, representative: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
                          value={profileData.phone}
                          onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Email liên hệ sự kiện</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="email"
                          value={profileData.email}
                          onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Mã số thuế</label>
                      <input
                        type="text"
                        value={profileData.taxCode}
                        onChange={(e) => setProfileData({ ...profileData, taxCode: e.target.value })}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Website chính thức</label>
                      <div className="relative">
                        <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="url"
                          value={profileData.website}
                          onChange={(e) => setProfileData({ ...profileData, website: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
                        value={profileData.address}
                        onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BANKING */}
              {activeTab === 'banking' && (
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Tài khoản Ngân hàng Quyết toán tiền vé
                  </h3>

                  <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 text-xs text-blue-900 leading-relaxed">
                    <strong>Cơ chế thanh toán:</strong> Doanh thu bán vé sẽ được hệ thống tổng hợp và tự động chuyển về tài khoản thụ hưởng này theo lịch quyết toán định kỳ hoặc sau khi sự kiện kết thúc.
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Ngân hàng thụ hưởng</label>
                    <select
                      value={bankingData.bankName}
                      onChange={(e) => setBankingData({ ...bankingData, bankName: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                    >
                      {VIETNAM_BANKS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Số tài khoản ngân hàng</label>
                      <input
                        type="text"
                        value={bankingData.accountNumber}
                        onChange={(e) => setBankingData({ ...bankingData, accountNumber: e.target.value })}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-mono font-bold outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Tên chủ tài khoản (In hoa không dấu)</label>
                      <input
                        type="text"
                        value={bankingData.accountHolder}
                        onChange={(e) => setBankingData({ ...bankingData, accountHolder: e.target.value.toUpperCase() })}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-bold outline-none focus:border-indigo-600 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Tự động quyết toán sau sự kiện</h4>
                      <p className="text-xs text-slate-500">Tự động chuyển số dư khả dụng về tài khoản sau khi sự kiện hoàn thành 24h.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={bankingData.autoPayout}
                      onChange={(e) => setBankingData({ ...bankingData, autoPayout: e.target.checked })}
                      className="h-5 w-5 text-indigo-600 rounded cursor-pointer"
                    />
                  </div>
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
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Xác nhận mật khẩu mới</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Nhập lại mật khẩu mới"
                          value={passwordData.confirmPassword}
                          onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrganizerSettingsPage;
