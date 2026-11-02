import React, { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, Check, Loader2, ShieldCheck, Calendar, Ticket, Store } from 'lucide-react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import toast from 'react-hot-toast';
import { bookingReturnPath } from '@/lib/booking';
import { useAuth } from '@/stores/useAuth';
import { DEMO_ACCOUNTS } from '@/constants/demoAccounts';
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal';
import logo from '@/assets/logo.png';

const roleIcons = {
  ADMIN: ShieldCheck,
  ORGANIZER: Calendar,
  ATTENDEE: Ticket,
  VENDOR: Store,
};

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const isGoogleConfigured = Boolean(
    googleClientId &&
    !googleClientId.includes('your-google-client-id') &&
    googleClientId.trim() !== ''
  );

  const selectedAccount = DEMO_ACCOUNTS.find(
    (acc) => acc.email.toLowerCase() === email.trim().toLowerCase()
  );

  const handleSelectDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError('');
  };

  const handlePostLoginRedirect = (loggedUser) => {
    const queryRedirect = new URLSearchParams(location.search).get('redirect');
    const rawTarget = location.state?.from || queryRedirect;
    const returnTo = bookingReturnPath(rawTarget);
    if (returnTo && (!returnTo.startsWith('/attendee/') || loggedUser.role === 'ATTENDEE')) {
      navigate(returnTo, { replace: true, state: { booking: location.state?.booking } });
    } else if (loggedUser.role === 'ADMIN') {
      navigate('/admin/dashboard');
    } else if (loggedUser.role === 'ORGANIZER') {
      navigate('/organizer/dashboard');
    } else if (loggedUser.role === 'VENDOR') {
      navigate('/vendor/dashboard');
    } else {
      navigate('/attendee/dashboard');
    }
  };

  const triggerGoogleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      const token = tokenResponse.access_token || tokenResponse.credential;
      if (!token) {
        setError('Không nhận được mã xác thực từ Google.');
        return;
      }
      setError('');
      setIsSubmitting(true);
      try {
        const loggedUser = await loginWithGoogle(token);
        toast.success('Đăng nhập bằng Google thành công!');
        handlePostLoginRedirect(loggedUser);
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Đăng nhập Google thất bại. Vui lòng thử lại.');
      } finally {
        setIsSubmitting(false);
      }
    },
    onError: () => {
      setError('Đăng nhập Google không thành công hoặc cửa sổ đã bị đóng.');
    },
  });

  const handleGoogleClick = () => {
    if (!isGoogleConfigured) {
      handleFallbackGoogleClick();
      return;
    }
    triggerGoogleLogin();
  };

  const handleFallbackGoogleClick = async () => {
    if (!isGoogleConfigured) {
      if (import.meta.env.DEV) {
        setIsSubmitting(true);
        try {
          toast.loading('Đang đăng nhập bằng Google (Mock Dev Mode)...', { id: 'google-login' });
          const loggedUser = await loginWithGoogle('mock-google:user.google@prestigeplanner.com:Nguyễn Văn Google');
          toast.success('Đăng nhập Google (Dev) thành công!', { id: 'google-login' });
          handlePostLoginRedirect(loggedUser);
        } catch (err) {
          toast.dismiss('google-login');
          setError(
            typeof err === 'string'
              ? err
              : 'Đăng nhập Google thất bại. Vui lòng thử lại.'
          );
        } finally {
          setIsSubmitting(false);
        }
        return;
      }
      toast.error('Vui lòng cấu hình VITE_GOOGLE_CLIENT_ID trong file .env.local để kích hoạt đăng nhập Google.');
      return;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const user = await login(email, password, rememberMe);
      handlePostLoginRedirect(user);
    } catch (err) {
      setError(err || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-white overflow-hidden">
      {/* Left Panel - Dynamic Gradient & Branding */}
      <div className="hidden lg:flex lg:flex-[1.1] xl:flex-[1.2] relative overflow-hidden bg-[#5F56FF] p-8 xl:p-14 flex-col justify-between text-white font-sans">
        {/* Animated Gradient Overlay */}
        <div className="absolute inset-0 z-0 bg-gradient-to-tr from-[#4F46E5] via-[#5F56FF] to-[#9333EA] opacity-90"></div>

        {/* Decorative Blobs */}
        <div className="absolute top-[-10%] right-[-10%] w-[450px] h-[450px] bg-white/10 rounded-full blur-[100px] animate-pulse"></div>
        <div className="absolute bottom-[-5%] left-[-5%] w-[350px] h-[350px] bg-purple-400/20 rounded-full blur-[80px]"></div>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-8 cursor-pointer" onClick={() => navigate('/')}>
            <img src={logo} alt="Prestige Planner" className="h-16 w-auto brightness-0 invert" />
          </div>

          <div className="max-w-xl">
            <h1 className="text-4xl xl:text-6xl font-bold leading-[1.1] mb-6 tracking-tight">
              Kiến tạo <br />
              những <span className="text-white/90">khoảnh khắc</span> <br />
              phi thường.
            </h1>

            <p className="text-indigo-100/80 text-base xl:text-lg leading-relaxed max-w-md">
              Không gian làm việc cao cấp cho các nhà tổ chức sự kiện và những người tầm nhìn. Quản lý, mở rộng và truyền cảm hứng với độ chính xác tuyệt đối.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-6">
          <div className="flex items-center gap-4 p-4 xl:p-5 bg-white/10 backdrop-blur-xl rounded-2xl border border-white/15 max-w-md">
            <div className="flex -space-x-3 shrink-0">
              {[1, 2, 3].map((i) => (
                <div key={i} className="w-11 h-11 rounded-full border-2 border-white/60 overflow-hidden ring-2 ring-white/10 transition-transform hover:scale-110 hover:z-20 cursor-pointer">
                  <img src={`https://i.pravatar.cc/150?u=user${i + 20}`} alt="User" className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
            <div>
              <p className="text-sm xl:text-base font-semibold text-white">
                +2,400 nhà tổ chức sự kiện
              </p>
              <p className="text-xs text-indigo-200/90">
                đã tham gia đồng hành cùng chúng tôi
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex flex-col justify-start sm:justify-center items-center px-6 py-6 sm:px-10 lg:px-12 xl:px-16 overflow-y-auto h-full min-h-0 bg-white font-sans">
        <div className="w-full max-w-[420px] my-auto py-4 animate-in fade-in duration-500">
          
          {/* Mobile Logo Header */}
          <div className="lg:hidden flex items-center gap-2 mb-5 cursor-pointer" onClick={() => navigate('/')}>
            <img src={logo} alt="Prestige Planner" className="h-10 w-auto" />
            <span className="font-bold text-xl text-slate-900 tracking-tight">Prestige Planner</span>
          </div>

          <div className="mb-5">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1 tracking-tight">Chào mừng trở lại</h2>
            <p className="text-sm text-gray-500 font-medium">Đăng nhập để quản lý tầm nhìn của bạn.</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs sm:text-sm font-medium animate-in fade-in slide-in-from-top-1">
              {error}
            </div>
          )}

          {/* Social Logins */}
          <div className="mb-4">
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 sm:py-3 px-4 bg-white border border-gray-200/90 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all font-semibold text-xs sm:text-sm text-gray-700 shadow-sm active:scale-[0.98] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Đăng nhập bằng Google
            </button>
          </div>

          <div className="relative mb-4 text-center">
            <div className="absolute inset-x-0 top-1/2 h-px bg-gray-100"></div>
            <span className="relative bg-white px-3 text-[10px] font-bold text-gray-400 uppercase tracking-widest">hoặc với email</span>
          </div>

          <form className="space-y-3.5" onSubmit={handleSubmit}>
            <div className="group">
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1.5 ml-0.5" htmlFor="email">Địa chỉ Email</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Mail className="h-4.5 w-4.5 text-gray-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  type="email"
                  id="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-4 py-2.5 sm:py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/10 transition-all outline-none text-gray-900 text-sm font-medium placeholder-gray-400"
                  placeholder="name@company.com"
                  required
                />
              </div>
            </div>

            <div className="group">
              <div className="flex justify-between items-center mb-1.5 px-0.5">
                <label className="text-xs sm:text-sm font-bold text-gray-700" htmlFor="password">Mật khẩu</label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs sm:text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors cursor-pointer"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Lock className="h-4.5 w-4.5 text-gray-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-11 py-2.5 sm:py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/10 transition-all outline-none text-gray-900 text-sm font-medium placeholder-gray-400"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-indigo-600 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center group cursor-pointer select-none" onClick={() => setRememberMe(!rememberMe)}>
              <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${rememberMe ? 'bg-indigo-600 border-indigo-600 shadow-sm shadow-indigo-200' : 'bg-gray-50 border-gray-300'}`}>
                {rememberMe && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.5} />}
              </div>
              <span className="ml-2.5 text-xs sm:text-sm font-medium text-gray-600">Ghi nhớ</span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-indigo-600 text-white py-3 px-5 rounded-xl font-bold text-sm sm:text-base hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-500/25 active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2.5 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                'Đăng nhập vào Prestige Planner'
              )}
            </button>
          </form>

          {/* Quick 4-role switcher card */}
          <div className="mt-4 p-3 bg-slate-50/90 border border-slate-200/80 rounded-2xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Chọn tài khoản đăng nhập (4 Roles)
              </span>
              <span className="text-[11px] text-slate-400 font-medium">Click để chọn</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => {
                const isSelected = email.toLowerCase() === acc.email.toLowerCase();
                const IconComponent = roleIcons[acc.role] || ShieldCheck;
                return (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => handleSelectDemo(acc)}
                    className={`px-2 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? acc.activeColor
                        : acc.badgeColor
                    }`}
                    title={`${acc.name} - ${acc.description}`}
                  >
                    <IconComponent className="w-3.5 h-3.5 shrink-0" />
                    <span>{acc.label}</span>
                  </button>
                );
              })}
            </div>
            {selectedAccount && (
              <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-medium text-slate-700 truncate max-w-[210px]">
                  {selectedAccount.name}
                </span>
                <span className="font-semibold text-indigo-600">
                  {selectedAccount.role}
                </span>
              </div>
            )}
          </div>

          <p className="mt-4 text-center text-xs sm:text-sm text-gray-500 font-medium">
            Chưa có tài khoản?{' '}
            <Link
              to="/signup"
              className="font-bold text-indigo-600 hover:text-indigo-800 underline underline-offset-4 decoration-1 decoration-indigo-200 hover:decoration-indigo-600 transition-all cursor-pointer"
            >
              Tạo tài khoản tổ chức sự kiện
            </Link>
          </p>
        </div>
      </div>

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
      />
    </div>
  );
};

export default LoginPage;
