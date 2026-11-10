import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  BriefcaseBusiness,
  Users,
  BarChart3,
  Wallet,
  HelpCircle,
  Megaphone,
  MessageSquare,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useState, useEffect, createElement } from 'react';
import { marketplaceService } from '@/services/vendor/marketplaceService';

import logo from '@/assets/logo.png';
import logoIcon from '@/assets/logo-icon.png';

const SidebarItem = ({ icon, label, active = false, isCollapsed = false, badge, onClick }) => (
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
      <div className="relative">
        {createElement(icon, {
          className: `w-5 h-5 shrink-0 transition-colors ${active ? 'text-primary' : 'text-slate-500'}`,
        })}
        {isCollapsed && badge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-amber-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-xs">
            {badge}
          </span>
        )}
      </div>
      {!isCollapsed && <span className="text-sm truncate flex-1">{label}</span>}
      {!isCollapsed && badge > 0 && (
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-black">
          {badge}
        </span>
      )}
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

const Sidebar = ({ isCollapsed = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    marketplaceService
      .getAdminStats()
      .then((res) => {
        if (res && typeof res.pending === 'number') {
          setPendingCount(res.pending);
        }
      })
      .catch(() => {});

    const unsub = marketplaceService.subscribe(() => {
      marketplaceService
        .getAdminStats()
        .then((res) => {
          if (res && typeof res.pending === 'number') {
            setPendingCount(res.pending);
          }
        })
        .catch(() => {});
    });

    return () => unsub();
  }, []);

  const menuItems = [
    { icon: LayoutDashboard, label: 'Tổng quan', path: '/admin/dashboard' },
    { icon: Calendar, label: 'Sự kiện', path: '/admin/events' },
    { icon: BriefcaseBusiness, label: 'Duyệt dịch vụ', path: '/admin/services', badge: pendingCount },
    { icon: Megaphone, label: 'Phát tin', path: '/admin/broadcast' },
    { icon: ShieldAlert, label: 'Kiểm duyệt Chat', path: '/admin/chat-moderation' },
    { icon: MessageSquare, label: 'Phản hồi', path: '/admin/feedback' },
    { icon: Users, label: 'Quản lý người dùng', path: '/admin/users' },
    { icon: BarChart3, label: 'Báo cáo', path: '/admin/reports' },
    { icon: Wallet, label: 'Tài chính', path: '/admin/finance' },
    { icon: HelpCircle, label: 'Hỗ trợ', path: '/admin/help' },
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
            <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center border border-slate-200 shadow-sm hover:scale-105 transition-transform overflow-hidden p-2">
              <img
                src={logoIcon}
                alt="Logo"
                className="w-full h-full object-contain"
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

      {/* AI Card Section */}
      <div className="pt-3 shrink-0">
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
      </div>
    </aside>
  );
};

export default Sidebar;
