import React from 'react';
import logo from '../../../assets/logo.png';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  QrCode,
  Star,
  Heart,
  LogOut,
  HelpCircle
} from 'lucide-react';
import { useAuth } from '../../../stores/useAuth';

const SidebarItem = ({ icon: Icon, label, active = false, isCollapsed = false, onClick }) => (
  <div className="relative group/attendeeitem">
    <button
      type="button"
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`relative w-full flex items-center transition-all duration-200 cursor-pointer rounded-2xl ${
        isCollapsed
          ? 'justify-center p-3 h-12 w-12 mx-auto'
          : 'gap-4 px-5 py-3.5 text-left'
      } ${
        active
          ? 'bg-indigo-50 text-indigo-700 shadow-sm shadow-indigo-100/50 font-extrabold'
          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 font-semibold opacity-80 hover:opacity-100'
      }`}
    >
      <Icon
        className={`w-5 h-5 shrink-0 transition-colors ${
          active ? 'text-indigo-600' : 'text-slate-400 group-hover/attendeeitem:text-slate-600'
        }`}
      />
      {!isCollapsed && <span className="text-[15px] truncate">{label}</span>}
      {isCollapsed && active && (
        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-indigo-600 rounded-r-full" />
      )}
    </button>

    {isCollapsed && (
      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/attendeeitem:opacity-100 group-hover/attendeeitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/attendeeitem:translate-x-0">
        {label}
        <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
      </div>
    )}
  </div>
);

const AttendeeSidebar = ({ isCollapsed = false, onToggle }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <aside
      className={`h-screen bg-white border-r border-slate-100 flex flex-col pt-4 pb-6 transition-all duration-300 shrink-0 ${
        isCollapsed ? 'w-20 px-2.5' : 'w-64'
      }`}
    >
      {/* Brand Section */}
      <div className={`transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1 flex justify-center' : 'px-6 mb-8'}`}>
        <div
          onClick={() => navigate('/attendee/dashboard')}
          title="Prestige Planner - Tổng quan"
          className="cursor-pointer hover:opacity-85 transition-opacity flex justify-center items-center"
        >
          {isCollapsed ? (
            <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center border border-slate-200 shadow-sm hover:scale-105 transition-transform overflow-hidden">
              <img
                src={logo}
                alt="Prestige Planner"
                className="h-9 w-auto max-w-none object-cover object-left pl-1"
              />
            </div>
          ) : (
            <img src={logo} alt="Prestige Planner" className="h-14 w-auto object-contain" />
          )}
        </div>
      </div>

      {/* Main Menu */}
      <nav className={`flex-1 space-y-2 no-scrollbar ${isCollapsed ? 'overflow-visible px-1' : 'overflow-y-auto px-4'}`}>
        <SidebarItem
          icon={LayoutDashboard}
          label="Tổng quan"
          active={isActive('/attendee/dashboard')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/dashboard')}
        />
        <SidebarItem
          icon={Calendar}
          label="Sự kiện của tôi"
          active={isActive('/attendee/events')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/events')}
        />
        <SidebarItem
          icon={Ticket}
          label="Vé"
          active={isActive('/attendee/tickets')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/tickets')}
        />
        <SidebarItem
          icon={QrCode}
          label="Check-in QR"
          active={isActive('/attendee/qr')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/qr')}
        />
        <SidebarItem
          icon={Star}
          label="Đánh giá"
          active={isActive('/attendee/reviews')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/reviews')}
        />
        <SidebarItem
          icon={Heart}
          label="Sự kiện yêu thích"
          active={isActive('/attendee/favorites')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/favorites')}
        />
      </nav>

      {/* Bottom Section */}
      <div className={`pt-4 border-t border-slate-100 space-y-1 ${isCollapsed ? 'overflow-visible px-1' : 'px-4'}`}>
        <SidebarItem
          icon={HelpCircle}
          label="Hỗ trợ"
          active={isActive('/attendee/help')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/help')}
        />
        <SidebarItem
          icon={LogOut}
          label="Đăng xuất"
          isCollapsed={isCollapsed}
          onClick={handleLogout}
        />

        {/* Optional sidebar toggle at bottom */}
        {onToggle && (
          <div className="pt-2 border-t border-slate-100 flex justify-center">
            <button
              type="button"
              onClick={onToggle}
              title={isCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
              className={`w-full flex items-center transition-all duration-200 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-50 ${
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

export default AttendeeSidebar;
