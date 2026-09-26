import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Users,
  BarChart3,
  Wallet,
  Settings,
  HelpCircle,
  LogOut,
  Megaphone,
  MessageSquare,
  Sparkles,
} from 'lucide-react';

import logo from '../../../assets/logo.png';
import { useAuth } from '../../../stores/useAuth';

const SidebarItem = ({ icon: Icon, label, active = false, isCollapsed = false, onClick }) => (
  <div className="relative group/adminitem">
    <button
      type="button"
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`relative w-full flex items-center transition-all duration-200 cursor-pointer rounded-2xl ${
        isCollapsed
          ? 'justify-center p-3 h-12 w-12 mx-auto'
          : 'gap-3.5 px-4 py-3 text-left'
      } ${
        active
          ? 'bg-primary/10 text-primary border border-primary/10 shadow-sm font-bold'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
      }`}
    >
      <Icon className={`w-5 h-5 shrink-0 transition-colors ${active ? 'text-primary' : 'text-slate-500'}`} />
      {!isCollapsed && <span className="text-sm truncate">{label}</span>}
      {isCollapsed && active && (
        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-primary rounded-r-full" />
      )}
    </button>

    {isCollapsed && (
      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/adminitem:opacity-100 group-hover/adminitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/adminitem:translate-x-0">
        {label}
        <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
      </div>
    )}
  </div>
);

const Sidebar = ({ isCollapsed = false, onToggle }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const menuItems = [
    { icon: LayoutDashboard, label: 'Tổng quan', path: '/admin/dashboard' },
    { icon: Calendar, label: 'Sự kiện', path: '/admin/events' },
    { icon: Megaphone, label: 'Phát tin', path: '/admin/broadcast' },
    { icon: MessageSquare, label: 'Phản hồi', path: '/admin/feedback' },
    { icon: Users, label: 'Khách mời', path: '/admin/guests' },
    { icon: BarChart3, label: 'Báo cáo', path: '/admin/reports' },
    { icon: Wallet, label: 'Tài chính', path: '/admin/finance' },
    { icon: Settings, label: 'Cài đặt', path: '/admin/settings' },
  ];

  return (
    <aside
      className={`h-screen bg-white border-r border-slate-200 flex flex-col shadow-sm shrink-0 transition-all duration-300 ${
        isCollapsed ? 'w-20 p-2.5' : 'w-64 px-4 py-5'
      }`}
    >
      {/* Logo */}
      <div className={`transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1 flex justify-center' : 'mb-6 px-2'}`}>
        <div
          onClick={() => navigate('/admin/dashboard')}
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

      {/* Main Menu */}
      <nav className={`flex-1 space-y-1.5 pr-1 ${isCollapsed ? 'overflow-visible' : 'overflow-y-auto'}`}>
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path || (item.path !== '/admin' && location.pathname.startsWith(`${item.path}/`));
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

      {/* AI Card & Bottom Section */}
      <div className="pt-3 space-y-2 shrink-0">
        {!isCollapsed ? (
          <div className="rounded-2xl border border-primary/10 bg-primary/5 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-primary">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">AI Quản Trị</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tự động giám sát luồng sự kiện, phát hiện gian lận và tối ưu doanh thu.
            </p>
          </div>
        ) : (
          <div className="relative group/adminai flex justify-center py-1">
            <button
              onClick={() => navigate('/admin/dashboard')}
              title="AI Quản Trị"
              className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
            >
              <Sparkles className="h-5 w-5" />
            </button>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl opacity-0 pointer-events-none group-hover/adminai:opacity-100 group-hover/adminai:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50">
              AI Quản Trị
              <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
            </div>
          </div>
        )}

        <div className={`pt-2 border-t border-slate-100 space-y-1 ${isCollapsed ? 'overflow-visible' : ''}`}>
          <SidebarItem
            icon={HelpCircle}
            label="Hỗ trợ"
            active={location.pathname === '/admin/help'}
            isCollapsed={isCollapsed}
            onClick={() => navigate('/admin/help')}
          />
          <SidebarItem
            icon={LogOut}
            label="Đăng xuất"
            isCollapsed={isCollapsed}
            onClick={handleLogout}
          />
        </div>

        {/* Optional sidebar toggle at bottom */}
        {onToggle && (
          <div className="pt-2 border-t border-slate-100 flex justify-center">
            <button
              type="button"
              onClick={onToggle}
              title={isCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
              className={`w-full flex items-center transition-all duration-200 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 ${
                isCollapsed ? 'justify-center p-2.5 h-10 w-10 mx-auto' : 'gap-3 px-3 py-2'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {isCollapsed ? 'chevron_right' : 'chevron_left'}
              </span>
              {!isCollapsed && <span className="text-xs font-semibold">Thu gọn menu</span>}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
