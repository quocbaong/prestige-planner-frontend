import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Phone,
  Building2,
  ShieldCheck,
  Check,
  X,
  Lock,
  Globe,
  Tag,
  MapPin,
  Calendar,
  Heart,
  Briefcase,
  Eye,
  EyeOff,
  Save,
  Loader2,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { authService } from '@/services/core/authService';
import { upgradeRequestService } from '@/services/core/upgradeRequestService';

const UPGRADE_BANNER_BY_STATUS = {
  PENDING: {
    title: 'Hồ sơ nâng cấp đang chờ duyệt',
    buttonLabel: 'Xem hồ sơ',
  },
  APPROVING: {
    title: 'Hồ sơ đang được xử lý',
    buttonLabel: 'Xem hồ sơ',
  },
  REJECTED: {
    title: 'Hồ sơ nâng cấp bị từ chối',
    buttonLabel: 'Nộp lại hồ sơ',
  },
};

const DEFAULT_UPGRADE_BANNER = {
  title: 'Nâng cấp lên Nhà tổ chức / Đối tác Vendor',
  buttonLabel: 'Nâng cấp ngay',
};

const UserProfileModal = ({ isOpen, onClose, role }) => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const currentRole = role || user?.role || 'ORGANIZER';

  const [modalTab, setModalTab] = useState('profile'); // 'profile' | 'security'
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [latestUpgradeRequest, setLatestUpgradeRequest] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    address: '',
    // Organizer & Vendor specific
    companyName: '',
    businessName: '',
    taxCode: '',
    category: '',
    website: '',
    // Admin specific
    department: '',
    permissions: '',
    // Attendee specific
    dob: '',
    gender: '',
    interests: '',
    // Security
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  // Sync state on open
  useEffect(() => {
    if (user && isOpen) {
      // For an organizer the account's fullName IS the company name; the person's name is stored
      // separately as representative, which is what this form's name box edits for that role.
      const isOrganizer = currentRole === 'ORGANIZER';
      const orgCompany = user.companyName || user.businessName || (isOrganizer ? user.fullName : '') || '';
      setFormData({
        fullName: (isOrganizer ? user.representative : user.fullName) || '',
        email: user.email || '',
        phone: user.phone || '',
        address: user.address || '',
        companyName: orgCompany,
        businessName: orgCompany,
        taxCode: user.taxCode || '',
        category: user.category || '',
        website: user.website || '',
        department: user.department || '',
        permissions: 'Toàn quyền Quản trị Tối cao (Super Admin)',
        dob: user.dob || '',
        gender: user.gender || '',
        interests: user.interests || '',
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      setModalTab('profile');
    }
  }, [user, isOpen, currentRole]);

  useEffect(() => {
    if (!isOpen || currentRole !== 'ATTENDEE') {
      setLatestUpgradeRequest(null);
      return;
    }

    let isMounted = true;
    const loadLatestUpgradeRequest = async () => {
      try {
        const latest = await upgradeRequestService.getMyLatestUpgradeRequest();
        if (isMounted) {
          setLatestUpgradeRequest(latest);
        }
      } catch {
        if (isMounted) {
          setLatestUpgradeRequest(null);
        }
      }
    };

    loadLatestUpgradeRequest();
    return () => {
      isMounted = false;
    };
  }, [isOpen, currentRole]);

  if (!isOpen) return null;

  const getInitials = (name) => {
    if (!name) return 'PP';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  };

  const roleConfig = {
    ORGANIZER: {
      badge: 'Hồ sơ Nhà tổ chức sự kiện - ORGANIZER',
      title: 'Hồ sơ Doanh nghiệp & Đơn vị Tổ chức',
      subtitle: 'Quản lý thông tin thương hiệu, pháp nhân, MST, website và liên hệ của đơn vị tổ chức.',
      roleLabel: 'Nhà tổ chức Prestige',
      gradient: 'from-indigo-600 to-purple-600',
      badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      tabLabel: 'Thông tin Doanh nghiệp & Tổ chức'
    },
    ADMIN: {
      badge: 'Tài khoản Quản trị viên - ADMIN',
      title: 'Thông tin tài khoản Quản trị',
      subtitle: 'Quản lý tài khoản quản trị hệ thống, chức vụ và thông tin bảo mật.',
      roleLabel: 'Quản trị viên Hệ thống',
      gradient: 'from-blue-600 to-indigo-600',
      badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
      tabLabel: 'Hồ sơ Quản trị & Chức vụ'
    },
    ATTENDEE: {
      badge: 'Hồ sơ Khách tham dự - ATTENDEE',
      title: 'Thông tin tài khoản Khách tham dự',
      subtitle: 'Cập nhật thông tin cá nhân, liên hệ nhận vé và bảo mật tài khoản.',
      roleLabel: 'Thành viên tham dự',
      gradient: 'from-indigo-500 to-sky-500',
      badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
      tabLabel: 'Thông tin cá nhân & Sở thích'
    },
    VENDOR: {
      badge: 'Hồ sơ Nhà cung cấp - VENDOR',
      title: 'Thông tin tài khoản Nhà cung cấp',
      subtitle: 'Chỉnh sửa thông tin đơn vị cung cấp dịch vụ, gian hàng và bảo mật.',
      roleLabel: 'Nhà cung cấp dịch vụ',
      gradient: 'from-blue-600 to-cyan-600',
      badgeBg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      tabLabel: 'Thông tin cá nhân & Gian hàng'
    }
  }[currentRole] || {
    badge: 'Thông tin tài khoản',
    title: 'Thông tin tài khoản',
    subtitle: 'Xem và chỉnh sửa thông tin tài khoản.',
    roleLabel: 'Thành viên',
    gradient: 'from-primary to-indigo-600',
    badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    tabLabel: 'Thông tin tài khoản'
  };

  const handleSave = async (e) => {
    e.preventDefault();

    // The security tab only changes the password, through Auth; the profile tab only saves the profile.
    if (modalTab === 'security') {
      if (!formData.currentPassword || !formData.newPassword) {
        toast.error('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới!');
        return;
      }
      if (formData.newPassword.length < 6) {
        toast.error('Mật khẩu mới phải có ít nhất 6 ký tự!');
        return;
      }
      if (formData.newPassword !== formData.confirmPassword) {
        toast.error('Mật khẩu xác nhận không khớp!');
        return;
      }
      try {
        setIsSaving(true);
        await authService.changePassword(formData.currentPassword, formData.newPassword);
        toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
        setFormData((prev) => ({ ...prev, currentPassword: '', newPassword: '', confirmPassword: '' }));
      } catch (error) {
        toast.error(error.apiError?.message || 'Đổi mật khẩu thất bại, vui lòng thử lại.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    try {
      setIsSaving(true);
      const isOrganizer = currentRole === 'ORGANIZER';
      const companyVal = formData.companyName || formData.businessName;

      // Only what the profile API stores. Each role's update writes its own columns, so fields of
      // another role's form are ignored server-side rather than saved somewhere unexpected.
      await updateUser({
        fullName: isOrganizer ? companyVal : formData.fullName,
        representative: isOrganizer ? formData.fullName : undefined,
        taxCode: formData.taxCode,
        phone: formData.phone,
        address: formData.address,
        website: formData.website,
        category: formData.category,
        department: formData.department,
        // An empty date input is "", which is not a date; null leaves the stored value alone.
        dob: formData.dob || null,
        gender: formData.gender,
        interests: formData.interests,
      });

      toast.success('Đã cập nhật thông tin tài khoản thành công!');
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Có lỗi xảy ra khi cập nhật thông tin: ' + (error.apiError?.message || error.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative flex w-full max-w-2xl max-h-[92vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden text-slate-800">
        {/* Header Cố định */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 shrink-0">
          <div className="space-y-1">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold border ${roleConfig.badgeBg}`}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {roleConfig.badge}
            </span>
            <h2 className="text-xl font-black text-slate-900">
              {roleConfig.title}
            </h2>
            <p className="text-xs text-slate-500">
              {roleConfig.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex border-b border-slate-100 px-6 bg-slate-50/50 shrink-0">
          <button
            type="button"
            onClick={() => setModalTab('profile')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition cursor-pointer ${
              modalTab === 'profile'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <User className="h-4 w-4" />
            <span>{roleConfig.tabLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTab('security')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition cursor-pointer ${
              modalTab === 'security'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Đổi mật khẩu & Bảo mật</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {modalTab === 'profile' && (
              <>
                {/* User Card Preview */}
                <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-slate-50 to-indigo-50/40 p-4 border border-indigo-100/60">
                  <div className="flex items-center gap-4">
                    <div className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${roleConfig.gradient} text-xl font-black text-white shadow-md shrink-0`}>
                      {getInitials(currentRole === 'ORGANIZER' ? (formData.companyName || formData.fullName) : formData.fullName)}
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        {currentRole === 'ORGANIZER' ? (formData.companyName || formData.fullName || 'Đơn vị tổ chức') : (formData.fullName || 'Người dùng')}
                      </h4>
                      <p className="text-xs text-slate-500">{formData.email}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          <Check className="h-3 w-3" /> Đã xác thực
                        </span>
                        <span className="text-[10px] font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                          {roleConfig.roleLabel}
                        </span>
                        {currentRole === 'ORGANIZER' && formData.taxCode && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                            MST: {formData.taxCode}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                                {/* ORGANIZER PROFILE FORM */}
                {currentRole === 'ORGANIZER' ? (
                  <div className="space-y-4">
                    <div className="border-b border-slate-100 pb-1">
                      <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600">
                        Thông tin Pháp nhân & Thương hiệu
                      </h4>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Tên công ty / Đơn vị tổ chức <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            placeholder="VD: Công ty Cổ phần Tổ chức Sự kiện Prestige"
                            value={formData.companyName}
                            onChange={(e) => setFormData({ ...formData, companyName: e.target.value, businessName: e.target.value })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Mã số thuế (MST) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            placeholder="VD: 0316998877"
                            value={formData.taxCode}
                            onChange={(e) => setFormData({ ...formData, taxCode: e.target.value })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Website chính thức</label>
                        <div className="relative">
                          <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="url"
                            placeholder="https://"
                            value={formData.website}
                            onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Lĩnh vực sự kiện chính</label>
                        <div className="relative">
                          <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="VD: Hội nghị doanh nghiệp, Gala Dinner..."
                            value={formData.category}
                            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Địa chỉ doanh nghiệp / Trụ sở <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          placeholder="VD: Quận 7, TP. Hồ Chí Minh"
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="border-b border-slate-100 pb-1 pt-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600">
                        Người đại diện & Thông tin liên hệ
                      </h4>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Người đại diện pháp luật <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            placeholder="VD: Nguyễn Quốc Bảo"
                            value={formData.fullName}
                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Số điện thoại Hotline <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="tel"
                            required
                            placeholder="VD: 0908 123 456"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Email liên hệ sự kiện <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Common Fields */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Họ và tên <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={formData.fullName}
                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          Email đăng nhập <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="email"
                            required
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Số điện thoại liên hệ</label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="tel"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Địa chỉ</label>
                        <div className="relative">
                          <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            value={formData.address}
                            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {currentRole === 'ADMIN' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Phòng ban / Đơn vị trực thuộc</label>
                      <div className="relative">
                        <Briefcase className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={formData.department}
                          onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Cấp bậc quyền hạn</label>
                      <div className="relative">
                        <ShieldCheck className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          readOnly
                          value={formData.permissions}
                          className="w-full rounded-lg border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-4 text-sm text-slate-600 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {currentRole === 'ATTENDEE' && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Ngày sinh</label>
                        <div className="relative">
                          <Calendar className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="date"
                            value={formData.dob}
                            onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">Giới tính</label>
                        <select
                          value={formData.gender}
                          onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        >
                          <option value="">Chưa chọn</option>
                          <option value="Nam">Nam</option>
                          <option value="Nữ">Nữ</option>
                          <option value="Khác">Khác</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Chủ đề sự kiện yêu thích</label>
                      <div className="relative">
                        <Heart className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="VD: Âm nhạc, Công nghệ, Khởi nghiệp..."
                          value={formData.interests}
                          onChange={(e) => setFormData({ ...formData, interests: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Attendee Upgrade to Organizer/Vendor Banner */}
                    {(() => {
                      const upgradeBanner =
                        UPGRADE_BANNER_BY_STATUS[latestUpgradeRequest?.status] || DEFAULT_UPGRADE_BANNER;
                      const upgradeSubtitle =
                        latestUpgradeRequest?.status === 'REJECTED' && latestUpgradeRequest?.adminNote?.trim()
                          ? `Lý do: ${latestUpgradeRequest.adminNote.trim()}`
                          : 'Tạo sự kiện, phát hành vé hoặc mở bán dịch vụ trên Marketplace';

                      return (
                        <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-purple-50 to-blue-50 border border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-indigo-600" />
                              {upgradeBanner.title}
                            </div>
                            <p className="text-[11px] text-indigo-700">
                              {upgradeSubtitle}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate('/attendee/settings?tab=upgrade');
                            }}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition shadow-sm whitespace-nowrap cursor-pointer flex items-center gap-1 self-start sm:self-auto"
                          >
                            <span>{upgradeBanner.buttonLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })()}
                  </>
                )}
              </>
            )}

            {modalTab === 'security' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900 leading-relaxed">
                  <strong>Lưu ý bảo mật:</strong> Đổi mật khẩu sẽ đăng xuất tài khoản trên các thiết bị khác. Nếu bạn đăng nhập bằng Google và chưa từng đặt mật khẩu, hãy dùng "Quên mật khẩu" ở trang đăng nhập để tạo mật khẩu.
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={formData.currentPassword}
                      onChange={(e) => setFormData({ ...formData, currentPassword: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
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
                      value={formData.newPassword}
                      onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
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
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-4 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700 transition disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Lưu thay đổi
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserProfileModal;
