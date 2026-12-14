import React, { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, Check, Loader2 } from 'lucide-react';
import { useGoogleLogin } from '@react-oauth/google';
import toast from 'react-hot-toast';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/stores/useAuth';
import logo from '@/assets/logo.png';
import OTPVerificationModal from '@/components/auth/OTPVerificationModal';

const SignUpPage = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const isGoogleConfigured = Boolean(
    googleClientId &&
    !googleClientId.includes('your-google-client-id') &&
    googleClientId.trim() !== ''
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!agreed) {
      setError('Bạn phải đồng ý với Điều khoản & Điều kiện và Chính sách Bảo mật.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      await register({
        fullName,
        email,
        password,
        role: 'ATTENDEE'
      });
      setRegisteredEmail(email);
      setShowOtpModal(true);
    } catch (err) {
      const msg = err && typeof err === 'object' ? (err.error || err.message) : err;
      setError(msg || 'Đăng ký thất bại. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerified = () => {
    setShowOtpModal(false);
    navigate('/login');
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
        await loginWithGoogle(token, 'ATTENDEE');
        toast.success('Đăng ký bằng tài khoản Google thành công!');
        navigate('/attendee/dashboard');
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Đăng ký qua Google thất bại. Vui lòng thử lại.');
      } finally {
        setIsSubmitting(false);
      }
    },
    onError: () => {
      setError('Đăng ký Google không thành công hoặc cửa sổ đã bị đóng.');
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
          toast.loading('Đang đăng ký bằng Google (Mock Dev Mode)...', { id: 'google-signup' });
          await loginWithGoogle(
            'mock-google:user.signup@prestigeplanner.com:Nguyễn Đăng Ký Google',
            'ATTENDEE'
          );
          toast.success('Đăng ký Google (Dev) thành công!', { id: 'google-signup' });
          navigate('/attendee/dashboard');
        } catch (err) {
          toast.dismiss('google-signup');
          setError(
            typeof err === 'string'
              ? err
              : 'Đăng ký Google thất bại. Vui lòng thử lại.'
          );
        } finally {
          setIsSubmitting(false);
        }
        return;
      }
      toast.error('Vui lòng cấu hình VITE_GOOGLE_CLIENT_ID trong file .env.local để kích hoạt đăng ký Google.');
      return;
    }
  };

  return (
    <div className="flex h-screen w-full bg-white overflow-hidden font-sans">
      {/* Left Panel - Dynamic Gradient & Branding */}
      <div className="hidden lg:flex lg:flex-[1.1] xl:flex-[1.2] relative overflow-hidden bg-[#5F56FF] p-8 xl:p-14 flex-col justify-between text-white font-sans">
        {/* Animated Gradient Overlay */}
        <div className="absolute inset-0 z-0 bg-gradient-to-tr from-[#4F46E5] via-[#5F56FF] to-[#9333EA] opacity-90"></div>

        {/* Decorative Blobs */}
        <div className="absolute top-[-10%] right-[-10%] w-[450px] h-[450px] bg-white/10 rounded-full blur-[100px] animate-pulse"></div>
        <div className="absolute bottom-[-5%] left-[-5%] w-[350px] h-[350px] bg-purple-400/20 rounded-full blur-[80px]"></div>

        <div className="relative z-10">
          <div className="flex items-center mb-6 cursor-pointer" onClick={() => navigate('/')}>
            <img src={logo} alt="Prestige Planner" className="h-24 w-auto -ml-[62px] brightness-0 invert" />
          </div>

          <div className="max-w-xl">
            <h1 className="text-4xl xl:text-6xl font-bold leading-[1.1] mb-6 tracking-tight">
              Làm chủ <br />
              nghệ thuật <span className="text-white/90">trải nghiệm</span>.
            </h1>

            <p className="text-indigo-100/80 text-base xl:text-lg leading-relaxed max-w-md">
              Tham gia hệ sinh thái nơi thiết kế nội dung gặp gỡ quy trình điều phối sự kiện chuyên nghiệp với độ chính xác tuyệt đối.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-6">
          <div className="flex items-center gap-4 p-4 xl:p-5 bg-white/10 backdrop-blur-xl rounded-2xl border border-white/15 max-w-lg">
            <div className="flex -space-x-3 shrink-0">
              {[1, 2, 3].map((i) => (
                <div key={i} className="w-11 h-11 rounded-full border-2 border-white/60 overflow-hidden ring-2 ring-white/10 transition-transform hover:scale-110 hover:z-20 cursor-pointer">
                  <img src={`https://i.pravatar.cc/150?u=user${i + 20}`} alt="User" className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
            <div>
              <p className="text-sm xl:text-base font-semibold text-white">
                Cộng đồng tổ chức sự kiện
              </p>
              <p className="text-xs text-indigo-200/90">
                Kết nối Nhà tổ chức, Đối tác &amp; Khách tham gia
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Sign Up Form */}
      <div className="flex-1 flex flex-col justify-start sm:justify-center items-center px-6 py-6 sm:px-10 lg:px-12 xl:px-16 overflow-y-auto h-full min-h-0 bg-white font-sans">
        <div className="w-full max-w-[450px] my-auto py-4 animate-in fade-in duration-500">
          {/* Mobile Logo Header */}
          <div className="lg:hidden flex items-center gap-2 mb-5 cursor-pointer" onClick={() => navigate('/')}>
            <img src={logo} alt="Prestige Planner" className="h-10 w-auto" />
            <span className="font-bold text-xl text-slate-900 tracking-tight">Prestige Planner</span>
          </div>

          <div className="mb-5">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1 tracking-tight">Tạo tài khoản của bạn</h2>
            <p className="text-sm text-gray-500 font-medium">Nhập thông tin chi tiết để bắt đầu hành trình.</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs sm:text-sm font-medium animate-in fade-in slide-in-from-top-1">
              {error}
            </div>
          )}

          {/* Social Sign Up */}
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
              Đăng ký bằng Google
            </button>
          </div>

          <div className="relative mb-4 text-center">
            <div className="absolute inset-x-0 top-1/2 h-px bg-gray-100"></div>
            <span className="relative bg-white px-3 text-[10px] font-bold text-gray-400 uppercase tracking-widest">hoặc với email</span>
          </div>

          <form className="space-y-3.5" onSubmit={handleSubmit}>
            <div className="group">
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1.5 ml-0.5" htmlFor="name">
                Họ và tên
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <User className="h-4.5 w-4.5 text-gray-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  type="text"
                  id="name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="block w-full pl-10 pr-4 py-2.5 sm:py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/10 transition-all outline-none text-gray-900 text-sm font-medium placeholder-gray-400"
                  placeholder="Nguyễn Văn A"
                  required
                />
              </div>
            </div>

            <div className="group">
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1.5 ml-0.5" htmlFor="email">
                Địa chỉ Email
              </label>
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
                  placeholder="name@example.com"
                  required
                />
              </div>
            </div>

            <div className="group">
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1.5 ml-0.5" htmlFor="password">
                Mật khẩu
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Lock className="h-4.5 w-4.5 text-gray-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  autoComplete="new-password"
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

            <div className="flex items-center group cursor-pointer select-none" onClick={() => setAgreed(!agreed)}>
              <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${agreed ? 'bg-indigo-600 border-indigo-600 shadow-sm shadow-indigo-200' : 'bg-gray-50 border-gray-300'}`}>
                {agreed && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.5} />}
              </div>
              <span className="ml-2.5 text-xs sm:text-[13px] font-medium text-gray-600 leading-normal select-none sm:whitespace-nowrap">
                Tôi đồng ý với{' '}
                <a
                  href="#"
                  onClick={(e) => e.stopPropagation()}
                  className="font-bold text-indigo-600 hover:text-indigo-700 underline underline-offset-2 whitespace-nowrap"
                >
                  Điều khoản & Điều kiện
                </a>{' '}
                và{' '}
                <a
                  href="#"
                  onClick={(e) => e.stopPropagation()}
                  className="font-bold text-indigo-600 hover:text-indigo-700 underline underline-offset-2 whitespace-nowrap"
                >
                  Chính sách Bảo mật
                </a>.
              </span>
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
                'Tạo tài khoản của tôi'
              )}
            </button>
          </form>

          <p className="mt-4 text-center text-xs sm:text-sm text-gray-500 font-medium">
            Bạn đã có tài khoản?{' '}
            <Link
              to="/login"
              className="font-bold text-indigo-600 hover:text-indigo-800 underline underline-offset-4 decoration-1 decoration-indigo-200 hover:decoration-indigo-600 transition-all cursor-pointer"
            >
              Đăng nhập
            </Link>
          </p>
        </div>
      </div>

      <OTPVerificationModal
        isOpen={showOtpModal}
        email={registeredEmail}
        onClose={() => setShowOtpModal(false)}
        onVerified={handleVerified}
      />
    </div>
  );
};

export default SignUpPage;
