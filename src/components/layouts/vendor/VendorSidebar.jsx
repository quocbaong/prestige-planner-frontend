import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BriefcaseBusiness,
  ShoppingBag,
  MessageSquare,
  BarChart3,
  Wallet,
  HelpCircle,
} from 'lucide-react';
import logo from '@/assets/logo.png';
import logoIcon from '@/assets/logo-icon.png';
import { useAuth } from '@/stores/useAuth';
import { chatService } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';

const SidebarItem = ({ icon, label, active = false, isCollapsed = false, badge = 0, onClick }) => (
  <div className="relative group/vendoritem">
    <button
      type="button"
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`relative w-full flex items-center transition-all duration-200 cursor-pointer rounded-xl font-bold ${
        isCollapsed
          ? 'justify-center p-3 h-12 w-12 mx-auto'
          : 'gap-3 px-4 py-3 hover:translate-x-1'
      } ${
        active
          ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 shadow-sm'
          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200'
      }`}
    >
      <div className="relative">
        {React.createElement(icon, {
          className: `w-[22px] h-[22px] shrink-0 transition-colors ${
            active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
          }`,
        })}
        {isCollapsed && badge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 bg-indigo-600 text-white text-[9px] font-black rounded-full flex items-center justify-center border border-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </div>

      {!isCollapsed && (
        <span className="font-headline text-sm truncate flex-1 text-left">{label}</span>
      )}

      {!isCollapsed && badge > 0 && (
        <span className="min-w-[20px] h-5 bg-indigo-600 text-white text-[10px] font-black rounded-full flex items-center justify-center px-1">
          {badge > 99 ? '99+' : badge}
        </span>
      )}

      {isCollapsed && active && (
        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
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

const VendorSidebar = ({ isCollapsed = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  useEffect(() => {
    const fetchChatUnreadCount = async () => {
      try {
        const count = await chatService.getUnreadCount();
        setChatUnreadCount(count);
      } catch {
        // Ignore if chat service is unreachable
      }
    };
    const initialLoad = setTimeout(fetchChatUnreadCount, 0);
    const interval = setInterval(fetchChatUnreadCount, 30000);
    window.addEventListener('chat:unread-updated', fetchChatUnreadCount);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
      window.removeEventListener('chat:unread-updated', fetchChatUnreadCount);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    return chatSocket.acquire(user.id);
  }, [user?.id]);

  const menuItems = [
    { icon: LayoutDashboard, label: 'Tổng quan', path: '/vendor/dashboard' },
    { icon: BriefcaseBusiness, label: 'Dịch vụ', path: '/vendor/services' },
    { icon: ShoppingBag, label: 'Đơn hàng', path: '/vendor/orders' },
    { icon: MessageSquare, label: 'Tin nhắn', path: '/vendor/chat', badge: chatUnreadCount },
    { icon: BarChart3, label: 'Báo cáo', path: '/vendor/reports' },
    { icon: Wallet, label: 'Tài chính', path: '/vendor/finance' },
    { icon: HelpCircle, label: 'Hỗ trợ', path: '/vendor/help' },
  ];

  return (
    <aside
      className={`fixed left-0 top-0 z-40 h-screen bg-slate-50 dark:bg-slate-950 flex flex-col border-r border-slate-200/50 dark:border-slate-800/50 transition-all duration-300 select-none ${
        isCollapsed ? 'w-20 p-2.5' : 'w-64 p-4'
      }`}
    >
      {/* Logo Section */}
      <div className={`flex justify-center transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1' : 'mb-8 px-2'}`}>
        <div
          onClick={() => navigate('/vendor/dashboard')}
          title="Prestige Planner - Tổng quan"
          className="cursor-pointer group flex flex-col items-center text-center"
        >
          {isCollapsed ? (
            <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-200/80 dark:border-slate-800 shadow-sm transition-transform group-hover:scale-105 overflow-hidden p-2">
              <img
                src={logoIcon}
                alt="Logo"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <>
              <img
                src={logo}
                alt="Prestige Planner"
                className="h-12 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <div className="w-44 h-1 bg-indigo-100 dark:bg-indigo-900/50 my-2 rounded-full"></div>
            </>
          )}
        </div>
      </div>

      {/* Main Menu */}
      <nav className={`flex-grow space-y-1.5 ${isCollapsed ? 'overflow-visible' : 'overflow-y-auto overflow-x-hidden'}`}>
        {menuItems.map((item) => {
          const isActive =
            location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
          return (
            <SidebarItem
              key={item.label}
              icon={item.icon}
              label={item.label}
              active={isActive}
              isCollapsed={isCollapsed}
              badge={item.badge || 0}
              onClick={() => navigate(item.path)}
            />
          );
        })}
      </nav>
    </aside>
  );
};

export default VendorSidebar;
