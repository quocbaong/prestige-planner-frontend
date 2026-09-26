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

const SidebarItem = ({ icon: Icon, label, active = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-left transition-all duration-200 cursor-pointer ${
      active
        ? 'bg-primary/10 text-primary border border-primary/10 shadow-sm font-bold'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
    }`}
  >
    <Icon className={`w-5 h-5 shrink-0 transition-colors ${active ? 'text-primary' : 'text-slate-500'}`} />
    <span className="text-sm">{label}</span>
  </button>
);

const Sidebar = () => {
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
    <aside className="w-64 h-screen bg-white border-r border-slate-200 flex flex-col px-4 py-5 shadow-sm shrink-0">
      {/* Logo */}
      <div className="mb-6 px-2">
        <div
          onClick={() => navigate('/admin/dashboard')}
          className="flex cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-slate-50"
        >
          <img src={logo} alt="Prestige Planner" className="h-12 w-auto object-contain" />
        </div>
      </div>

      {/* Main Menu */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path || (item.path !== '/admin' && location.pathname.startsWith(`${item.path}/`));
          return (
            <SidebarItem
              key={item.label}
              icon={item.icon}
              label={item.label}
              active={isActive}
              onClick={() => navigate(item.path)}
            />
          );
        })}
      </nav>

      {/* AI Card & Bottom Section */}
      <div className="pt-3 space-y-3 shrink-0">
        <div className="rounded-2xl border border-primary/10 bg-primary/5 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-primary">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-wider">AI Quản Trị</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Tự động giám sát luồng sự kiện, phát hiện gian lận và tối ưu doanh thu.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-1">
          <SidebarItem
            icon={HelpCircle}
            label="Hỗ trợ"
            active={location.pathname === '/admin/help'}
            onClick={() => navigate('/admin/help')}
          />
          <SidebarItem icon={LogOut} label="Đăng xuất" onClick={handleLogout} />
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
