import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { MessageSquare, BookOpen } from 'lucide-react';
import logo from '@/assets/logo.png';
import logoIcon from '@/assets/logo-icon.png';
import { useAuth } from '@/stores/useAuth';
import { chatService } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';

const OrganizerSidebar = ({ isCollapsed = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const capabilities = useAiCapabilities();
  const knowledgeEnabled =
    isAiBuildEnabled(import.meta.env) && capabilities?.states?.knowledge?.enabled === true;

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
    { icon: "dashboard", label: "Tổng quan", path: "/organizer/dashboard" },
    { icon: "calendar_month", label: "Sự kiện", path: "/organizer/events" },
    { icon: "qr_code_scanner", label: "Soát vé", path: "/organizer/check-in" },
    { icon: "storefront", label: "Chợ dịch vụ", path: "/organizer/services" },
    { icon: MessageSquare, label: "Tin nhắn", path: "/organizer/chat", badge: chatUnreadCount },
    { icon: "group", label: "Khách mời", path: "/organizer/attendees" },
    { icon: "timeline", label: "Dòng thời gian", path: "/organizer/schedule" },
    { icon: "event_note", label: "Lịch trình", path: "/organizer/timeline" },
    { icon: "analytics", label: "Báo cáo", path: "/organizer/reports" },
    { icon: "payments", label: "Tài chính", path: "/organizer/finance" },
    ...(knowledgeEnabled
      ? [{ icon: BookOpen, label: "Nguồn tri thức AI", path: "/organizer/knowledge" }]
      : []),
    { icon: "help", label: "Hỗ trợ", path: "/organizer/help" },
  ];

  return (
    <aside
      className={`h-screen bg-slate-50 dark:bg-slate-950 flex flex-col border-r border-slate-200/50 dark:border-slate-800/50 transition-all duration-300 select-none ${
        isCollapsed ? 'w-20 p-2.5' : 'w-64 p-4'
      }`}
    >
      {/* Logo Section */}
      <div className={`flex justify-center transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1' : 'mb-8 px-2'}`}>
        <div
          className="cursor-pointer group flex flex-col items-center text-center"
          onClick={() => navigate('/organizer/dashboard')}
          title="Prestige Planner - Tổng quan"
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
                alt="Logo"
                className="h-12 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <div className="w-44 h-1 bg-indigo-100 dark:bg-indigo-900/50 my-2 rounded-full"></div>
            </>
          )}
        </div>
      </div>

      {/* Main Navigation Items */}
      <nav className={`flex-grow space-y-1.5 ${isCollapsed ? 'overflow-visible' : 'overflow-y-auto overflow-x-hidden'}`}>
        {menuItems.map((item) => {
          const isActive = item.label === "Sự kiện"
            ? location.pathname.startsWith('/organizer/events')
            : item.label === "Soát vé"
            ? location.pathname.startsWith('/organizer/check-in')
            : item.label === "Chợ dịch vụ"
            ? location.pathname.startsWith('/organizer/services')
            : item.label === "Tin nhắn"
            ? location.pathname.startsWith('/organizer/chat')
            : item.label === "Khách mời"
            ? location.pathname.startsWith('/organizer/attendees')
            : item.label === "Dòng thời gian"
            ? location.pathname.startsWith('/organizer/schedule')
            : item.label === "Lịch trình"
            ? location.pathname.startsWith('/organizer/timeline')
            : item.label === "Báo cáo"
            ? location.pathname.startsWith('/organizer/reports')
            : item.label === "Tài chính"
            ? location.pathname.startsWith('/organizer/finance')
            : item.label === "Nguồn tri thức AI"
            ? location.pathname.startsWith('/organizer/knowledge')
            : item.label === "Hỗ trợ"
            ? location.pathname.startsWith('/organizer/help')
            : location.pathname === item.path || (item.path === '/organizer/dashboard' && location.pathname === '/organizer');

          return (
            <div key={item.label} className="relative group/navitem">
              <button
                onClick={() => navigate(item.path)}
                title={isCollapsed ? item.label : undefined}
                className={`relative w-full flex items-center transition-all duration-200 rounded-xl font-bold ${
                  isCollapsed
                    ? 'justify-center p-3 h-12 w-12 mx-auto'
                    : 'gap-3 px-4 py-3 hover:translate-x-1'
                } ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {typeof item.icon === 'string' ? (
                  <span
                    className={`material-symbols-outlined shrink-0 ${isCollapsed ? 'text-[24px]' : 'text-[22px]'}`}
                    style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                  >
                    {item.icon}
                  </span>
                ) : (
                  <item.icon className={`shrink-0 ${isCollapsed ? 'w-6 h-6' : 'w-[22px] h-[22px]'}`} />
                )}

                {!isCollapsed && (
                  <span className="font-headline text-sm truncate flex-1 text-left">{item.label}</span>
                )}

                {item.badge > 0 && (
                  <span
                    className={`${
                      isCollapsed
                        ? 'absolute -top-1 -right-1 min-w-[16px] h-4 text-[9px] border border-white'
                        : 'min-w-[20px] h-5 text-[10px]'
                    } bg-indigo-600 text-white font-black rounded-full flex items-center justify-center px-1`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}

                {/* Collapsed active pill indicator */}
                {isCollapsed && isActive && (
                  <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
                )}
              </button>

              {/* Floating Tooltip in Collapsed Mode */}
              {isCollapsed && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/navitem:opacity-100 group-hover/navitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/navitem:translate-x-0">
                  {item.label}
                  <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default OrganizerSidebar;
