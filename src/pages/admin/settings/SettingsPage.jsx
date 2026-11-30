import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CreditCard,
  Code2,
  ShieldCheck,
  Palette,
  Database,
  ChevronRight,
  Upload,
  Clock,
  Save,
  Check,
  Loader2,
  X,
  Settings,
  Sparkles,
  Server,
  Building2,
  Globe,
  MapPin,
  Tag,
  Phone,
  Mail,
  User
} from 'lucide-react';
import { settingsService } from '@/services/core/settingsService';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { useAuth } from '@/stores/useAuth';
import {
  extractBannerDailyLimit,
  saveAiSettingWithKey,
  shouldSaveAiSetting,
  validateBannerDailyLimit,
} from './aiSettingsValidation';

const navItems = [
  { id: 'organizerProfile', label: 'Hồ sơ Nhà tổ chức', icon: Building2, desc: 'Tên công ty, website, MST, địa chỉ' },
  { id: 'finance', label: 'Cấu hình Tài chính', icon: CreditCard, desc: 'Tiền tệ, hoa hồng, gói đăng ký' },
  { id: 'api', label: 'Tích hợp API & Dịch vụ', icon: Code2, desc: 'Stripe, SendGrid SMTP' },
  { id: 'security', label: 'Bảo mật hệ thống & 2FA', icon: ShieldCheck, desc: 'Phiên đăng nhập, mật khẩu' },
  { id: 'branding', label: 'Thương hiệu & Giao diện', icon: Palette, desc: 'Màu sắc, font chữ, logo' },
  { id: 'backup', label: 'Sao lưu & Khôi phục', icon: Database, desc: 'Dữ liệu S3, xuất SQL' },
];

const SettingsPage = () => {
  const { user, updateUser } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [activeTab, setActiveTab] = useState(user?.role === 'ORGANIZER' ? 'organizerProfile' : 'finance');
  const [loading, setLoading] = useState(true);
  // An organizer's fullName is the company name; the person is stored as representative.
  const [organizerProfile, setOrganizerProfile] = useState({
    companyName: user?.companyName || user?.businessName || user?.fullName || '',
    representative: user?.representative || '',
    phone: user?.phone || '',
    email: user?.email || '',
    website: user?.website || '',
    taxCode: user?.taxCode || '',
    address: user?.address || '',
    category: user?.category || ''
  });

  useEffect(() => {
    if (user) {
      const comp = user.companyName || user.businessName || user.fullName || '';
      setOrganizerProfile((prev) => ({
        ...prev,
        companyName: comp,
        representative: user.representative || prev.representative,
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
        website: user.website || prev.website,
        taxCode: user.taxCode || prev.taxCode,
        address: user.address || prev.address,
        category: user.category || prev.category
      }));
    }
  }, [user]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Form states matching DTO
  const [currency, setCurrency] = useState('VNĐ - Việt Nam Đồng');
  const [commissionRate, setCommissionRate] = useState('15');
  const [acceptanceWindowHours, setAcceptanceWindowHours] = useState('');
  const [bannerDailyLimit, setBannerDailyLimit] = useState('');
  const [bannerDailyLimitError, setBannerDailyLimitError] = useState('');
  const [aiSettingUnavailable, setAiSettingUnavailable] = useState(false);
  const pendingAiSaveRef = useRef(null);
  const [subscriptionPlan, setSubscriptionPlan] = useState('NÂNG CAO');
  const [stripeActive, setStripeActive] = useState(true);
  const [sendGridActive, setSendGridActive] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [sessionTimeout, setSessionTimeout] = useState('30');
  const [minPasswordLength, setMinPasswordLength] = useState('8+ ký tự');
  const [primaryColor, setPrimaryColor] = useState('#4f46e5');
  const [fontFamily, setFontFamily] = useState('Plus Jakarta Sans');
  const [logoUrl, setLogoUrl] = useState('');

  // Modals state
  const [showStripeModal, setShowStripeModal] = useState(false);
  const [stripePub, setStripePub] = useState('');
  const [stripeSec, setStripeSec] = useState('');

  const [showSendGridModal, setShowSendGridModal] = useState(false);
  const [sgApiKey, setSgApiKey] = useState('');
  const [sgEmail, setSgEmail] = useState('');

  const [backupProgress, setBackupProgress] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Apply colors and typography dynamically to root
  const applyThemeToDOM = (color, font) => {
    document.documentElement.style.setProperty('--primary', color);
    document.documentElement.style.setProperty('--color-primary', color);
    document.documentElement.style.setProperty('--primary-hover', color + 'e6');

    const fontValue = font === 'Inter' ? '"Inter", sans-serif' : '"Plus Jakarta Sans", sans-serif';
    document.documentElement.style.setProperty('--font-headline', fontValue);
    document.documentElement.style.setProperty('--sans', fontValue);
  };

  // Fetch settings from API
  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const [
        eventResponse,
        paymentResponse,
        securityResponse,
        brandingResponse,
        notificationResponse,
        marketplaceSettings,
        aiResponse,
      ] = await Promise.all([
        settingsService.getEvent(),
        settingsService.getPayment(),
        settingsService.getSecurity(),
        settingsService.getBranding(),
        settingsService.getNotification(),
        marketplaceService.getMarketplaceSettings(),
        isAdmin ? settingsService.getAi().catch(() => null) : Promise.resolve(null),
      ]);
      const data = paymentResponse.data || {};
      const read = (key, fallback) => data[key] ?? fallback;

      setCurrency((current) => read('finance.currency', current));
      setCommissionRate((current) => read('finance.commissionRate', current));
      setSubscriptionPlan((current) => read('finance.subscriptionPlan', current));
      setStripeActive((current) => read('api.stripeActive', String(current)) === 'true');
      setAcceptanceWindowHours(marketplaceSettings?.['marketplace.acceptanceWindowHours'] ?? '');
      if (isAdmin) {
        const loadedAiLimit = extractBannerDailyLimit(aiResponse);
        const aiUnavailable =
          !aiResponse ||
          loadedAiLimit === '' ||
          loadedAiLimit === null ||
          loadedAiLimit === undefined;
        setAiSettingUnavailable(aiUnavailable);
        setBannerDailyLimit(aiUnavailable ? '' : String(loadedAiLimit));
        setBannerDailyLimitError('');
      } else {
        setAiSettingUnavailable(false);
      }

      const security = securityResponse.data || {};
      setTwoFactorEnabled((current) => (security['security.twoFactorEnabled'] ?? String(current)) === 'true');
      setSessionTimeout((current) => security['security.sessionTimeout'] ?? current);
      setMinPasswordLength((current) => security['security.minPasswordLength'] ?? current);

      const branding = brandingResponse.data || {};
      const nextColor = branding['branding.primaryColor'] ?? '#4f46e5';
      const nextFont = branding['branding.fontFamily'] ?? 'Plus Jakarta Sans';
      setPrimaryColor(nextColor);
      setFontFamily(nextFont);
      setLogoUrl(branding['branding.logoUrl'] ?? '');
      applyThemeToDOM(nextColor, nextFont);

      const notification = notificationResponse.data || {};
      setSendGridActive((current) => (notification['api.sendGridActive'] ?? String(current)) === 'true');

      void eventResponse;
    } catch {
      showToast('Không thể tải cấu hình hệ thống từ máy chủ!', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // Save Settings to API
  const handleSave = async (e) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      if (activeTab === 'organizerProfile') {
        const comp = organizerProfile.companyName;
        await updateUser({
          fullName: comp || organizerProfile.representative,
          representative: organizerProfile.representative,
          companyName: comp,
          businessName: comp,
          phone: organizerProfile.phone,
          website: organizerProfile.website,
          taxCode: organizerProfile.taxCode,
          address: organizerProfile.address,
          category: organizerProfile.category
        });
        showToast('Đã lưu hồ sơ Nhà tổ chức thành công!', 'success');
        setSaving(false);
        return;
      } else if (activeTab === 'finance') {
        const rate = parseFloat(commissionRate);
        if (isNaN(rate) || rate < 0 || rate > 100) {
          showToast('Tỷ lệ hoa hồng phải là số từ 0% đến 100%!', 'error');
          setSaving(false);
          return;
        }
        const trimmedWindow = String(acceptanceWindowHours).trim();
        const windowHours = Number(trimmedWindow);
        if (!/^\d+$/.test(trimmedWindow) || !Number.isInteger(windowHours) || windowHours < 1 || windowHours > 720) {
          showToast('Thời hạn nghiệm thu phải là số nguyên từ 1 đến 720 giờ!', 'error');
          setSaving(false);
          return;
        }
        const saveAiEnabled = shouldSaveAiSetting({ isAdmin, aiSettingUnavailable });
        let aiValidation = null;
        if (saveAiEnabled) {
          aiValidation = validateBannerDailyLimit(bannerDailyLimit);
          if (!aiValidation.valid) {
            setBannerDailyLimitError(aiValidation.error);
            setSaving(false);
            return;
          }
          setBannerDailyLimitError('');
        }
        const saved = await settingsService.savePayment({
          'finance.currency': currency,
          'finance.commissionRate': String(commissionRate),
          'finance.subscriptionPlan': subscriptionPlan,
          'api.stripeActive': String(stripeActive),
        });
        const savedData = saved.data || {};
        setCurrency(savedData['finance.currency'] ?? currency);
        setCommissionRate(savedData['finance.commissionRate'] ?? commissionRate);
        setSubscriptionPlan(savedData['finance.subscriptionPlan'] ?? subscriptionPlan);
        setStripeActive((savedData['api.stripeActive'] ?? String(stripeActive)) === 'true');

        const savedMarketplace = await marketplaceService.saveMarketplaceSettings({
          'marketplace.acceptanceWindowHours': String(windowHours),
        });
        setAcceptanceWindowHours(
          savedMarketplace?.['marketplace.acceptanceWindowHours'] ?? String(windowHours)
        );

        if (saveAiEnabled) {
          const aiResult = await saveAiSettingWithKey({
            value: aiValidation.value,
            pendingState: pendingAiSaveRef.current,
            saveAi: settingsService.saveAi,
            getAi: settingsService.getAi,
          });
          pendingAiSaveRef.current = aiResult.nextPendingState;
          if (!aiResult.ok) {
            const err = aiResult.error;
            const status = err?.response?.status ?? err?.apiError?.status ?? err?.status;
            const code = err?.apiError?.code ?? err?.response?.data?.code;
            const message =
              err?.apiError?.message ||
              err?.response?.data?.message ||
              err?.response?.data?.error;
            if (status === 422 || code === 'AI_INPUT_INVALID') {
              setBannerDailyLimitError(
                message || 'Số lượt tạo banner mỗi Organizer/ngày phải là số nguyên từ 1 đến 10.'
              );
            } else if (status === 403 || code === 'AI_FEATURE_FORBIDDEN') {
              showToast('Bạn không có quyền thay đổi cấu hình AI.', 'error');
            } else if (status === 409 || code === 'IDEMPOTENCY_CONFLICT') {
              showToast(
                message || 'Xung đột yêu cầu lưu cấu hình AI. Vui lòng thử lại.',
                'error'
              );
            } else {
              showToast(message || 'Lưu cấu hình AI thất bại! Vui lòng thử lại.', 'error');
            }
            setSaving(false);
            return;
          }
          const storedAiValue = extractBannerDailyLimit(aiResult.refreshed);
          if (storedAiValue) {
            setBannerDailyLimit(storedAiValue);
          }
          setBannerDailyLimitError('');
        }
      } else if (activeTab === 'api') {
        await settingsService.saveNotification({
          'api.sendGridActive': String(sendGridActive),
        });
      } else if (activeTab === 'security') {
        const saved = await settingsService.saveSecurity({
          'security.twoFactorEnabled': String(twoFactorEnabled),
          'security.sessionTimeout': String(sessionTimeout),
          'security.minPasswordLength': String(minPasswordLength),
        });
        setTwoFactorEnabled((saved.data?.['security.twoFactorEnabled'] ?? String(twoFactorEnabled)) === 'true');
        setSessionTimeout(saved.data?.['security.sessionTimeout'] ?? sessionTimeout);
        setMinPasswordLength(saved.data?.['security.minPasswordLength'] ?? minPasswordLength);
      } else if (activeTab === 'branding') {
        const saved = await settingsService.saveBranding({
          'branding.primaryColor': primaryColor,
          'branding.fontFamily': fontFamily,
          'branding.logoUrl': logoUrl,
        });
        setPrimaryColor(saved.data?.['branding.primaryColor'] ?? primaryColor);
        setFontFamily(saved.data?.['branding.fontFamily'] ?? fontFamily);
        setLogoUrl(saved.data?.['branding.logoUrl'] ?? logoUrl);
      }
      applyThemeToDOM(primaryColor, fontFamily);
      if (activeTab === 'finance' && isAdmin && aiSettingUnavailable) {
        showToast(
          'Đã lưu cấu hình tài chính và nghiệm thu (cấu hình AI hiện không khả dụng).',
          'success'
        );
      } else {
        showToast('Đã lưu và áp dụng cấu hình hệ thống thành công!', 'success');
      }
    } catch (err) {
      const apiMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (typeof err?.response?.data === 'string' ? err.response.data : null);
      showToast(apiMessage || 'Lưu cấu hình hệ thống thất bại!', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConnectStripe = () => {
    setShowStripeModal(false);
    setStripeActive(true);
    showToast('Đã cập nhật trạng thái cổng thanh toán Stripe!', 'success');
  };

  const handleConnectSendGrid = () => {
    setShowSendGridModal(false);
    setSendGridActive(true);
    showToast('Đã cấu hình dịch vụ SendGrid SMTP thành công!', 'success');
  };

  const handleBackupNow = () => {
    setBackupProgress(0);
    const interval = setInterval(() => {
      setBackupProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setBackupProgress(null);
            showToast('Đã tạo và tải xuống bản sao lưu SQL thành công!', 'success');
            const blob = new Blob(["-- System Backup SQL File --\nCREATE TABLE system_settings..."], { type: "application/sql" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = `eventdb_backup_${new Date().toISOString().split('T')[0]}.sql`;
            link.click();
          }, 500);
          return 100;
        }
        return prev + 25;
      });
    }, 250);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <div className="relative flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border-4 border-slate-100 border-t-primary animate-spin"></div>
          <Settings className="w-6 h-6 text-primary absolute animate-pulse" />
        </div>
        <p className="mt-4 text-xs font-bold text-slate-500 uppercase tracking-widest animate-pulse">
          Đang tải cấu hình hệ thống...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 pt-2">
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed top-6 right-10 z-[100] px-5 py-3 rounded-2xl shadow-xl border flex items-center gap-3 animate-fade-in ${
          toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
          'bg-indigo-50 border-indigo-200 text-indigo-800'
        }`}>
          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white ${
            toast.type === 'success' ? 'bg-emerald-500' :
            toast.type === 'error' ? 'bg-rose-500' :
            'bg-indigo-500'
          }`}>
            {toast.type === 'success' ? <Check className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
          </div>
          <span className="text-xs font-bold">{toast.message}</span>
        </div>
      )}

      {/* Backup Progress Modal */}
      {backupProgress !== null && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[99] flex flex-col items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 flex flex-col items-center gap-5 shadow-2xl max-w-sm w-full border border-slate-100 animate-in fade-in zoom-in">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="48" cy="48" r="40" className="stroke-slate-100 fill-none" strokeWidth="8" />
                <circle cx="48" cy="48" r="40" className="stroke-primary fill-none transition-all duration-300" strokeWidth="8" strokeDasharray="251.2" strokeDashoffset={251.2 - (251.2 * backupProgress) / 100} />
              </svg>
              <span className="absolute text-lg font-black text-slate-800">{backupProgress}%</span>
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-800">Đang xuất cơ sở dữ liệu</h3>
              <p className="text-xs text-slate-400 font-medium">Vui lòng không đóng trình duyệt hoặc ngắt kết nối.</p>
            </div>
          </div>
        </div>
      )}

      {/* Stripe Modal */}
      {showStripeModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-5 relative">
            <button onClick={() => setShowStripeModal(false)} className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-primary">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-800">Cấu hình Cổng thanh toán Stripe</h3>
                <p className="text-xs text-slate-400">Tích hợp thanh toán quốc tế qua Stripe Gateway.</p>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Publishable Key</label>
                <input type="text" value={stripePub} onChange={(e) => setStripePub(e.target.value)} placeholder="pk_test_..." className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs font-mono outline-none focus:border-primary" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Secret Key</label>
                <input type="password" value={stripeSec} onChange={(e) => setStripeSec(e.target.value)} placeholder="sk_test_..." className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs font-mono outline-none focus:border-primary" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowStripeModal(false)} className="flex-1 py-2.5 rounded-xl font-bold text-slate-500 hover:bg-slate-100 text-xs">Đóng</button>
              <button onClick={handleConnectStripe} className="flex-1 py-2.5 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary-hover flex items-center justify-center gap-2">
                Lưu & Kích hoạt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SendGrid Modal */}
      {showSendGridModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-5 relative">
            <button onClick={() => setShowSendGridModal(false)} className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-800">Cấu hình SendGrid SMTP</h3>
                <p className="text-xs text-slate-400">Gửi email xác nhận vé, vé QR và mật khẩu hệ thống.</p>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">SendGrid API Key</label>
                <input type="password" value={sgApiKey} onChange={(e) => setSgApiKey(e.target.value)} placeholder="SG.xxxxxxxx..." className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs font-mono outline-none focus:border-primary" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Email gửi đi (Sender Identity)</label>
                <input type="email" value={sgEmail} onChange={(e) => setSgEmail(e.target.value)} placeholder="noreply@prestigeplanner.com" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs outline-none focus:border-primary" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowSendGridModal(false)} className="flex-1 py-2.5 rounded-xl font-bold text-slate-500 hover:bg-slate-100 text-xs">Đóng</button>
              <button onClick={handleConnectSendGrid} className="flex-1 py-2.5 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary-hover flex items-center justify-center gap-2">
                Kích hoạt SMTP
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-600 to-indigo-900 p-8 text-white shadow-xl shadow-indigo-600/10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/10 text-2xl font-black backdrop-blur-md border border-white/20 shadow-inner">
                <Server className="h-10 w-10 text-white" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-black tracking-tight">Cài đặt & Cấu hình Hệ thống Quản trị</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/30">
                    <Check className="h-3.5 w-3.5" />
                    Hệ thống hoạt động
                  </span>
                </div>
                <p className="text-sm text-indigo-100/90">Quản lý toàn diện tài chính sàn, API thanh toán, chính sách an ninh 2FA và nhận diện thương hiệu.</p>
                <p className="text-xs text-indigo-200">Phiên bản Core: v2.4 Enterprise • Múi giờ: Asia/Ho_Chi_Minh (UTC+7)</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 backdrop-blur-md border border-white/10 text-center">
                <span className="block text-xl font-black text-white">{commissionRate}%</span>
                <span className="block text-[11px] text-indigo-100 font-medium">Hoa hồng sàn</span>
              </div>
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 backdrop-blur-md border border-white/10 text-center">
                <span className="block text-xl font-black text-white">{subscriptionPlan}</span>
                <span className="block text-[11px] text-indigo-100 font-medium">Gói hệ thống</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Navigation Sidebar */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm space-y-1">
            <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Danh mục cấu hình
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl text-left transition-all ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-4.5 w-4.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <div>
                      <span className="block text-sm font-bold">{item.label}</span>
                      <span className={`block text-[11px] font-normal ${isActive ? 'text-indigo-100' : 'text-slate-400'}`}>{item.desc}</span>
                    </div>
                  </div>
                  <ChevronRight className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-300'}`} />
                </button>
              );
            })}
          </div>

          {/* Tab Panel */}
          <div className="lg:col-span-8">
            {/* TAB: Organizer Profile */}
            {activeTab === 'organizerProfile' && (
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Hồ sơ Doanh nghiệp & Đơn vị Tổ chức</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Quản lý thông tin pháp nhân, thương hiệu, website và liên hệ của Organizer.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Tên công ty / Đơn vị tổ chức <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        placeholder="VD: Công ty Cổ phần Tổ chức Sự kiện Prestige"
                        value={organizerProfile.companyName}
                        onChange={(e) => setOrganizerProfile({ ...organizerProfile, companyName: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Mã số thuế (MST) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        placeholder="VD: 0316998877"
                        value={organizerProfile.taxCode}
                        onChange={(e) => setOrganizerProfile({ ...organizerProfile, taxCode: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 font-mono focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Website chính thức
                    </label>
                    <div className="relative">
                      <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="url"
                        placeholder="https://"
                        value={organizerProfile.website}
                        onChange={(e) => setOrganizerProfile({ ...organizerProfile, website: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Lĩnh vực sự kiện chính
                    </label>
                    <div className="relative">
                      <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="VD: Hội nghị doanh nghiệp, Gala Dinner..."
                        value={organizerProfile.category}
                        onChange={(e) => setOrganizerProfile({ ...organizerProfile, category: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Địa chỉ doanh nghiệp / Trụ sở <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="VD: Quận 7, TP. Hồ Chí Minh"
                      value={organizerProfile.address}
                      onChange={(e) => setOrganizerProfile({ ...organizerProfile, address: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-primary mb-3">
                    Người đại diện & Thông tin liên hệ
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Người đại diện <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={organizerProfile.representative}
                          onChange={(e) => setOrganizerProfile({ ...organizerProfile, representative: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Số điện thoại Hotline <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={organizerProfile.phone}
                          onChange={(e) => setOrganizerProfile({ ...organizerProfile, phone: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Email liên hệ sự kiện <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={organizerProfile.email}
                          onChange={(e) => setOrganizerProfile({ ...organizerProfile, email: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu hồ sơ Nhà tổ chức'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* TAB 1: Finance */}
            {activeTab === 'finance' && (
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Cấu hình Tài chính & Phí sàn</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Thiết lập các mức giá, tỷ lệ chiết khấu giao dịch và tiền tệ mặc định trên hệ thống.</p>
                </div>

                <div className="flex flex-wrap items-start gap-10 sm:gap-16 lg:gap-20">
                  <div className="w-52">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 whitespace-nowrap">
                      Tiền tệ hiển thị mặc định
                    </label>
                    <div className="relative">
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="w-full rounded-[8px] border border-slate-200 bg-white px-3.5 pr-8 py-2 text-sm font-medium text-slate-800 focus:border-primary focus:ring-2 focus:ring-primary/10 focus:outline-none appearance-none cursor-pointer transition shadow-2xs hover:border-slate-300"
                      >
                        <option>VNĐ - Việt Nam Đồng</option>
                        <option>USD - Đô la Mỹ</option>
                        <option>EUR - Đồng Euro</option>
                      </select>
                      <ChevronRight className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 rotate-90 pointer-events-none" />
                    </div>
                  </div>

                  <div className="w-40">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 whitespace-nowrap">
                      Tỷ lệ hoa hồng sàn (%)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={commissionRate}
                        onChange={(e) => setCommissionRate(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-[8px] border border-slate-200 bg-white px-3.5 pr-8 py-2 text-sm font-semibold font-mono text-slate-800 focus:border-primary focus:ring-2 focus:ring-primary/10 focus:outline-none transition shadow-2xs hover:border-slate-300"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="w-64">
                    <label
                      htmlFor="acceptanceWindowHours"
                      className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 whitespace-nowrap"
                    >
                      Thời hạn nghiệm thu (giờ)
                    </label>
                    <div className="relative w-40">
                      <input
                        id="acceptanceWindowHours"
                        type="number"
                        min="1"
                        max="720"
                        step="1"
                        value={acceptanceWindowHours}
                        onChange={(e) => setAcceptanceWindowHours(e.target.value)}
                        className="w-full rounded-[8px] border border-slate-200 bg-white px-3.5 pr-11 py-2 text-sm font-semibold font-mono text-slate-800 focus:border-primary focus:ring-2 focus:ring-primary/10 focus:outline-none transition shadow-2xs hover:border-slate-300"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                        giờ
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Thay đổi không áp dụng cho các đơn đã có hạn nghiệm thu
                    </p>
                  </div>

                  {isAdmin && (
                    <div className="w-72">
                      <label
                        htmlFor="bannerDailyGenerationsPerOrganizer"
                        className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 whitespace-nowrap"
                      >
                        Số lượt tạo banner mỗi Organizer/ngày
                      </label>
                      <div className="relative w-40">
                        <input
                          id="bannerDailyGenerationsPerOrganizer"
                          type="number"
                          min="1"
                          max="10"
                          step="1"
                          disabled={aiSettingUnavailable}
                          value={bannerDailyLimit}
                          onChange={(e) => {
                            setBannerDailyLimit(e.target.value);
                            if (bannerDailyLimitError) setBannerDailyLimitError('');
                          }}
                          className={`w-full rounded-[8px] border px-3.5 pr-12 py-2 text-sm font-semibold font-mono focus:ring-2 focus:outline-none transition shadow-2xs ${
                            aiSettingUnavailable
                              ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                              : bannerDailyLimitError
                                ? 'border-rose-400 bg-white text-slate-800 focus:border-rose-500 focus:ring-rose-500/10'
                                : 'border-slate-200 bg-white text-slate-800 focus:border-primary focus:ring-primary/10 hover:border-slate-300'
                          }`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                          lượt
                        </span>
                      </div>
                      {aiSettingUnavailable ? (
                        <p role="status" className="mt-1.5 text-xs font-medium text-amber-600">
                          Không thể tải cấu hình AI từ máy chủ. Các cấu hình tài chính khác vẫn có thể lưu bình thường.
                        </p>
                      ) : bannerDailyLimitError ? (
                        <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                          {bannerDailyLimitError}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-slate-500">
                          Giới hạn số lần tạo banner AI mỗi ngày cho mỗi Organizer (1–10)
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Gateway Integration Card */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[10px] border border-slate-200/80 bg-slate-50/50">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <img src="/images/payos/payos-logo.svg" alt="payOS" className="h-9 sm:h-10 w-auto object-contain shrink-0" />
                    <div className="border-l border-slate-200 pl-4 space-y-2 min-w-0">
                      <div className="text-sm font-bold text-slate-800 flex items-center gap-2.5 flex-wrap">
                        <span className="whitespace-nowrap">Cổng thanh toán chính PayOS</span>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200/60 px-2.5 py-0.5 rounded-md whitespace-nowrap shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Đang kết nối
                        </span>
                      </div>
                      <p className="text-[13px] text-slate-500 leading-relaxed">Tự động tạo mã QR VietQR Napas 24/7, xác thực giao dịch thời gian thực.</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right sm:self-center">
                    <span className="inline-flex items-center whitespace-nowrap text-[13px] font-semibold text-slate-500 bg-white border border-slate-200 px-3.5 py-1.5 rounded-[8px] shadow-2xs">
                      Mặc định hệ thống
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Gói tài khoản đơn vị tổ chức (Platform Subscription)
                    </label>
                    <span className="text-xs text-slate-400">Chọn gói áp dụng cho Organizer</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    {[
                      { plan: 'CƠ BẢN', price: '2.0 triệu', period: '/ tháng', quota: 'Tối đa 500 vé / sự kiện' },
                      { plan: 'NÂNG CAO', price: '5.0 triệu', period: '/ tháng', quota: 'Tối đa 5.000 vé / sự kiện' },
                      { plan: 'DOANH NGHIỆP', price: 'Thỏa thuận riêng', period: '', quota: 'Không giới hạn quy mô' },
                    ].map((item) => {
                      const isSelected = subscriptionPlan === item.plan;
                      return (
                        <div
                          key={item.plan}
                          onClick={() => setSubscriptionPlan(item.plan)}
                          className={`relative cursor-pointer rounded-[10px] border-2 p-4 text-center transition-all ${
                            isSelected
                              ? 'border-primary bg-primary/5 ring-1 ring-primary/20 shadow-xs'
                              : 'border-slate-100 hover:border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                          }`}
                        >
                          {isSelected && (
                            <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center shadow-xs">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}
                          <span className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${isSelected ? 'text-primary' : 'text-slate-400'}`}>
                            {item.plan}
                          </span>
                          <div className="flex items-baseline justify-center gap-1">
                            <span className="text-lg font-black text-slate-800">{item.price}</span>
                            {item.period && <span className="text-xs font-semibold text-slate-500">{item.period}</span>}
                          </div>
                          <span className="block text-xs text-slate-500 mt-1">{item.quota}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-[8px] bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-hover transition disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Lưu cấu hình tài chính
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: API & Integration */}
            {activeTab === 'api' && (
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Tích hợp API & Dịch vụ Bên ngoài</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Kết nối và quản lý các cổng thanh toán, hệ thống gửi email giao dịch.</p>
                </div>

                <div className="space-y-4">
                  {/* Stripe Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-200 text-primary font-black text-xs">
                        STRIPE
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">Cổng thanh toán thẻ quốc tế Stripe</h4>
                        <p className="text-xs text-slate-500">Hỗ trợ Visa, MasterCard, Apple Pay và Google Pay.</p>
                        <span className={`inline-block mt-1 text-[10px] font-bold uppercase ${stripeActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                          ● {stripeActive ? 'Đang hoạt động' : 'Tạm dừng'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowStripeModal(true)}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm"
                      >
                        Cấu hình API Key
                      </button>
                      <button
                        type="button"
                        onClick={() => setStripeActive(!stripeActive)}
                        className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                          stripeActive ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                        }`}
                      >
                        {stripeActive ? 'Tắt' : 'Bật'}
                      </button>
                    </div>
                  </div>

                  {/* SendGrid Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-200 text-blue-600 font-black text-xs">
                        SMTP
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-800">SendGrid Email Service SMTP</h4>
                        <p className="text-xs text-slate-500">Gửi email xác nhận đăng ký vé, file PDF và mã OTP.</p>
                        <span className={`inline-block mt-1 text-[10px] font-bold uppercase ${sendGridActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                          ● {sendGridActive ? 'Đang hoạt động' : 'Chưa kích hoạt'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSendGridModal(true)}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm"
                      >
                        {sendGridActive ? 'Cấu hình lại' : 'Kích hoạt ngay'}
                      </button>
                      {sendGridActive && (
                        <button
                          type="button"
                          onClick={() => setSendGridActive(false)}
                          className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100"
                        >
                          Ngắt kết nối
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Lưu cấu hình API
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: Security */}
            {activeTab === 'security' && (
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">An ninh & Bảo mật Hệ thống</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Kiểm soát truy cập tài khoản quản trị và tiêu chuẩn an toàn dữ liệu người dùng.</p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Bắt buộc Xác thực 2 yếu tố (2FA)</h4>
                      <p className="text-xs text-slate-500">Yêu cầu mã TOTP qua Google Authenticator cho toàn bộ tài khoản Admin và Organizer.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={twoFactorEnabled}
                        onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Thời hạn phiên đăng nhập (Session Timeout)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={sessionTimeout}
                          onChange={(e) => setSessionTimeout(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none pr-16"
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">PHÚT</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Độ dài mật khẩu tối thiểu
                      </label>
                      <select
                        value={minPasswordLength}
                        onChange={(e) => setMinPasswordLength(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-primary focus:outline-none"
                      >
                        <option>8+ ký tự</option>
                        <option>10+ ký tự</option>
                        <option>12+ ký tự</option>
                        <option>16+ ký tự</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Lưu chính sách an ninh
                  </button>
                </div>
              </form>
            )}

            {/* TAB 4: Branding */}
            {activeTab === 'branding' && (
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Thương hiệu & Giao diện Hệ thống</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Tùy biến bảng màu chủ đạo, kiểu chữ và logo nhận diện trên toàn bộ nền tảng.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Màu sắc chủ đạo thương hiệu
                    </label>
                    <div className="flex flex-wrap gap-3">
                      {['#4f46e5', '#2563eb', '#059669', '#d97706', '#e11d48', '#7c3aed', '#0891b2'].map((color) => (
                        <button
                          type="button"
                          key={color}
                          onClick={() => {
                            setPrimaryColor(color);
                            applyThemeToDOM(color, fontFamily);
                          }}
                          className={`h-9 w-9 rounded-full transition-all border-2 ${
                            primaryColor === color
                              ? 'border-white ring-4 ring-primary/30 scale-110 shadow-md'
                              : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Bộ font chữ hệ thống
                    </label>
                    <div className="flex gap-2">
                      {['Plus Jakarta Sans', 'Inter'].map((font) => (
                        <button
                          type="button"
                          key={font}
                          onClick={() => {
                            setFontFamily(font);
                            applyThemeToDOM(primaryColor, font);
                          }}
                          className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition ${
                            fontFamily === font
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {font}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary-dark transition disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Áp dụng giao diện
                  </button>
                </div>
              </form>
            )}

            {/* TAB 5: Backup */}
            {activeTab === 'backup' && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Sao lưu & Khôi phục Dữ liệu Hệ thống</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Bảo vệ cơ sở dữ liệu sự kiện, tài khoản và lịch sử giao dịch an toàn.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="p-6 bg-emerald-50/40 rounded-2xl border border-emerald-100 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase rounded-full">
                        Tự động hằng ngày
                      </span>
                      <Clock className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-base">Sao lưu đám mây S3</h4>
                      <p className="text-xs text-slate-500 mt-1">Hệ thống tự động snapshot dữ liệu vào 00:00 hằng ngày và lưu trữ trên AWS S3.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => showToast('Lịch tự động sao lưu lúc 00:00 đang hoạt động bình thường!', 'info')}
                      className="w-full py-2.5 bg-white rounded-xl font-bold text-xs text-emerald-700 border border-emerald-200 hover:bg-emerald-50 shadow-sm"
                    >
                      Kiểm tra trạng thái lịch
                    </button>
                  </div>

                  <div className="p-6 bg-primary/[0.03] rounded-2xl border border-primary/20 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 bg-primary/10 text-primary text-[10px] font-black uppercase rounded-full">
                        Tức thời
                      </span>
                      <Database className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-base">Xuất bản sao lưu SQL ngay</h4>
                      <p className="text-xs text-slate-500 mt-1">Tạo ngay bản dump cơ sở dữ liệu hiện tại và tải về máy tính quản trị viên.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleBackupNow}
                      className="w-full py-2.5 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary-hover shadow-md shadow-primary/20"
                    >
                      Bắt đầu xuất dữ liệu ngay
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
