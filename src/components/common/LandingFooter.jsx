import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import logo from '@/assets/logo.png';

const languages = [
  { code: 'vi', label: 'Tiếng Việt', flag: 'https://flagcdn.com/w40/vn.png' },
  { code: 'en', label: 'English', flag: 'https://flagcdn.com/w40/us.png' },
  { code: 'fr', label: 'Français', flag: 'https://flagcdn.com/w40/fr.png' },
  { code: 'jp', label: '日本語', flag: 'https://flagcdn.com/w40/jp.png' }
];

const LandingFooter = () => {
  const navigate = useNavigate();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState(languages[0]);

  const footerLinks = {
    product: [
      { name: 'Tính năng', href: '#features' },
      { name: 'Giải pháp', href: '#solutions' },
      { name: 'Bảng giá', href: '#pricing' },
      { name: 'Yêu cầu Demo', href: '#' },
    ],
    company: [
      { name: 'Về chúng tôi', href: '#' },
      { name: 'Tuyển dụng', href: '#' },
      { name: 'Blog', href: '#' },
      { name: 'Liên hệ', href: '#' },
    ],
    resources: [
      { name: 'Trung tâm trợ giúp', href: '#' },
      { name: 'Cộng đồng', href: '#' },
      { name: 'Tài liệu API', href: '#' },
      { name: 'Tình trạng hệ thống', href: '#' },
    ]
  };

  const socials = [
    {
      platform: 'facebook',
      label: 'Facebook',
      hoverClass: 'hover:border-[#0866FF]/40 hover:bg-[#0866FF]/5',
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <path
            fill="#0866FF"
            d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"
          />
        </svg>
      ),
    },
    {
      platform: 'threads',
      label: 'Threads',
      hoverClass: 'hover:border-slate-400 hover:bg-slate-100/80',
      icon: (
        <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" aria-hidden="true">
          <path
            fill="#000000"
            d="M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z"
          />
        </svg>
      ),
    },
    {
      platform: 'linkedin',
      label: 'LinkedIn',
      hoverClass: 'hover:border-[#0A66C2]/40 hover:bg-[#0A66C2]/5',
      icon: (
        <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" aria-hidden="true">
          <path
            fill="#0A66C2"
            d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
          />
        </svg>
      ),
    },
    {
      platform: 'instagram',
      label: 'Instagram',
      hoverClass: 'hover:border-[#FF0069]/40 hover:bg-[#FF0069]/5',
      icon: (
        <svg viewBox="0 0 24 24" className="w-[19px] h-[19px]" aria-hidden="true">
          <defs>
            <linearGradient id="footer-ig-gradient-2022" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ffd600" />
              <stop offset="25%" stopColor="#ff7a00" />
              <stop offset="50%" stopColor="#ff0069" />
              <stop offset="75%" stopColor="#d300c5" />
              <stop offset="100%" stopColor="#7638fa" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#footer-ig-gradient-2022)" />
          <path
            fill="#ffffff"
            transform="translate(3.6, 3.6) scale(0.7)"
            d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"
          />
        </svg>
      ),
    },
  ];

  return (
    <footer className="bg-white border-t border-slate-100 pt-20 pb-10 px-6 md:px-10 overflow-hidden relative" id="footer">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8 mb-20">

          {/* Column 1: Brand */}
          <div className="lg:col-span-4 space-y-6">
            <div className="cursor-pointer" onClick={() => navigate('/')}>
              <img src={logo} alt="Prestige Planner" className="h-14 w-auto object-contain" />
            </div>
            <p className="text-slate-500 text-[14px] leading-relaxed max-w-xs font-body">
              Nền tảng quản trị sự kiện thông minh hàng đầu, giúp bạn kiến tạo những trải nghiệm đẳng cấp và tự động hóa quy trình chuyên nghiệp.
            </p>
            <div className="flex items-center gap-4">
              {socials.map((social) => (
                <a
                  key={social.platform}
                  href="#"
                  aria-label={social.label}
                  className={`w-10 h-10 rounded-full border border-slate-200/80 bg-white flex items-center justify-center transition-all duration-300 shadow-sm hover:-translate-y-0.5 hover:shadow-md ${social.hoverClass}`}
                >
                  {social.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Product */}
          <div className="lg:col-span-2 space-y-6">
            <h4 className="text-slate-900 font-headline font-bold text-[13px] uppercase tracking-widest">Sản phẩm</h4>
            <ul className="space-y-4">
              {footerLinks.product.map(link => (
                <li key={link.name}>
                  <a href={link.href} className="text-slate-500 hover:text-[#e4322a] transition-colors text-[14px] font-medium">{link.name}</a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Company */}
          <div className="lg:col-span-2 space-y-6">
            <h4 className="text-slate-900 font-headline font-bold text-[13px] uppercase tracking-widest">Công ty</h4>
            <ul className="space-y-4">
              {footerLinks.company.map(link => (
                <li key={link.name}>
                  <a href={link.href} className="text-slate-500 hover:text-[#e4322a] transition-colors text-[14px] font-medium">{link.name}</a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Newsletter */}
          <div className="lg:col-span-4 space-y-6">
            <h4 className="text-slate-900 font-headline font-bold text-[13px] uppercase tracking-widest">Đăng ký nhận tin</h4>
            <p className="text-slate-500 text-[14px] leading-relaxed font-body">
              Đăng ký để nhận tin tức mới nhất về các xu hướng tổ chức sự kiện và bản cập nhật sản phẩm.
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                placeholder="Email của bạn"
                className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-[14px] outline-none focus:border-[#e4322a] focus:bg-white transition-all"
              />
              <button className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg text-[13px] font-bold transition-all shadow-md active:scale-95">
                Đăng ký
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-10 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-wrap justify-center md:justify-start gap-x-6 gap-y-2">
            <span className="text-slate-400 text-[12px]">© 2026 Prestige Planner.</span>
            {['Chính sách bảo mật', 'Điều khoản sử dụng', 'Cookie'].map(legal => (
              <a key={legal} href="#" className="text-slate-500 hover:text-[#e4322a] text-[12px] font-medium transition-colors">{legal}</a>
            ))}
          </div>

          <div className="flex items-center gap-6 relative">
            <div className="flex items-center gap-3">
              <span className="text-slate-900 text-[12px] font-headline font-black uppercase tracking-[0.1em]">Ngôn ngữ:</span>
              <div
                className="flex items-center gap-3 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-[13px] font-bold text-slate-700 cursor-pointer hover:border-[#e4322a] hover:text-[#e4322a] transition-all duration-300 shadow-sm group min-w-[160px] justify-between"
                onClick={() => setIsLangOpen(!isLangOpen)}
              >
                <div className="flex items-center gap-3">
                  <img
                    src={selectedLang.flag}
                    alt={selectedLang.label}
                    className="w-5 h-auto rounded-sm object-contain shadow-sm"
                  />
                  <span className="font-headline">{selectedLang.label}</span>
                </div>
                <Motion.span
                  animate={{ rotate: isLangOpen ? 180 : 0 }}
                  className="material-symbols-outlined text-[18px] text-slate-400 group-hover:text-[#e4322a]"
                >
                  expand_more
                </Motion.span>
              </div>
            </div>

            {/* Dropdown Menu */}
            <AnimatePresence>
              {isLangOpen && (
                <Motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute bottom-full right-0 mb-4 w-52 bg-white border border-slate-100 rounded-2xl shadow-2xl p-2 z-50"
                >
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        setSelectedLang(lang);
                        setIsLangOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                        selectedLang.code === lang.code
                          ? 'bg-red-50 text-[#e4322a]'
                          : 'hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <img src={lang.flag} alt={lang.label} className="w-5 h-auto rounded-sm" />
                      <span className="text-sm font-bold font-headline">{lang.label}</span>
                      {selectedLang.code === lang.code && (
                        <span className="material-symbols-outlined ml-auto text-[18px]">check</span>
                      )}
                    </button>
                  ))}
                </Motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Decorative accent */}
      <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-slate-200 to-transparent"></div>
    </footer>
  );
};

export default LandingFooter;
