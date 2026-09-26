import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BriefcaseBusiness,
  ShoppingBag,
  MessageSquareText,
  Bot,
  BarChart3,
  Settings,
  Sparkles,
} from 'lucide-react';
import logo from '../../../assets/logo.png';

const SidebarItem = ({ icon: Icon, label, active = false, isCollapsed = false, onClick }) => (
  <div className="relative group/vendoritem">
    <button
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`relative w-full flex items-center transition-all duration-200 rounded-2xl ${
        isCollapsed
          ? 'justify-center p-3 h-12 w-12 mx-auto'
          : 'gap-3 px-4 py-3 text-left'
      } ${
        active
          ? 'bg-primary/10 text-primary border border-primary/10 shadow-sm font-semibold'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {!isCollapsed && <span className="text-sm font-semibold truncate">{label}</span>}
      {isCollapsed && active && (
        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-primary rounded-r-full" />
      )}
    </button>

    {isCollapsed && (
      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/vendoritem:opacity-100 group-hover/vendoritem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/vendoritem:translate-x-0">
        {label}
        <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
      </div>
    )}
  </div>
);

const VendorSidebar = ({ isCollapsed = false, onToggle }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { icon: LayoutDashboard, label: 'Tổng quan', path: '/vendor/dashboard' },
    { icon: BriefcaseBusiness, label: 'Dịch vụ', path: '/vendor/services' },
    { icon: ShoppingBag, label: 'Đơn hàng', path: '/vendor/orders' },
    { icon: MessageSquareText, label: 'Chat', path: '/vendor/chat' },
    { icon: Bot, label: 'AI hỗ trợ', path: '/vendor/ai' },
    { icon: BarChart3, label: 'Báo cáo', path: '/vendor/reports' },
    { icon: Settings, label: 'Cài đặt', path: '/vendor/settings' },
  ];

  return (
    <aside
      className={`fixed left-0 top-0 z-40 h-screen border-r border-slate-200 bg-white transition-all duration-300 shadow-sm flex flex-col ${
        isCollapsed ? 'w-20 p-2.5' : 'w-64 px-4 py-5'
      }`}
    >
      <div className={`transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1 flex justify-center' : 'mb-8 px-2'}`}>
        <div
          onClick={() => navigate('/vendor/dashboard')}
          title="Prestige Planner - Tổng quan"
          className="flex cursor-pointer items-center justify-center rounded-2xl transition hover:opacity-90"
        >
          {isCollapsed ? (
            <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center border border-slate-200 shadow-sm hover:scale-105 transition-transform overflow-hidden">
              <img
                src={logo}
                alt="Logo"
                className="h-9 w-auto max-w-none object-cover object-left pl-1"
              />
            </div>
          ) : (
            <img src={logo} alt="Prestige Planner" className="h-12 w-auto object-contain" />
          )}
        </div>
      </div>

      <nav className={`flex-1 space-y-2 ${isCollapsed ? 'overflow-visible' : 'overflow-y-auto'}`}>
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
          return (
            <SidebarItem
              key={item.label}
              icon={item.icon}
              label={item.label}
              active={isActive}
              isCollapsed={isCollapsed}
              onClick={() => navigate(item.path)}
            />
          );
        })}
      </nav>

      {/* AI banner */}
      {!isCollapsed ? (
        <div className="mt-auto rounded-2xl border border-primary/10 bg-primary/5 p-4">
          <div className="mb-2 flex items-center gap-2 text-primary">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-[0.12em]">AI Vendor</span>
          </div>
          <p className="text-sm text-slate-600">Gợi ý tối ưu dịch vụ và tăng tỷ lệ booking hôm nay.</p>
        </div>
      ) : (
        <div className="mt-auto relative group/vendorai flex justify-center py-2">
          <button
            onClick={() => navigate('/vendor/ai')}
            title="AI Vendor"
            className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
          >
            <Sparkles className="h-5 w-5" />
          </button>
          <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl opacity-0 pointer-events-none group-hover/vendorai:opacity-100 group-hover/vendorai:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50">
            AI Vendor
            <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
          </div>
        </div>
      )}

      {/* Optional sidebar toggle at bottom */}
      {onToggle && (
        <div className="pt-3 mt-2 border-t border-slate-100 flex justify-center">
          <button
            onClick={onToggle}
            title={isCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
            className="text-slate-400 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isCollapsed ? 'chevron_right' : 'chevron_left'}
            </span>
          </button>
        </div>
      )}
    </aside>
  );
};

export default VendorSidebar;
