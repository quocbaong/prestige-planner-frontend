import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import logo from '../../../assets/logo.png';
import { useAuth } from '../../../stores/useAuth';
const OrganizerSidebar = ({ isCollapsed = false, onToggle }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const menuItems = [
    { icon: "dashboard", label: "Tổng quan", path: "/organizer/dashboard" },
    { icon: "calendar_month", label: "Sự kiện", path: "/organizer/events" },
    { icon: "group", label: "Khách mời", path: "/organizer/attendees" },
    { icon: "event_note", label: "Lịch trình", path: "/organizer/schedule" },
    { icon: "timeline", label: "Dòng thời gian", path: "/organizer/timeline" },
    { icon: "analytics", label: "Báo cáo", path: "/organizer/reports" },
    { icon: "payments", label: "Tài chính", path: "/organizer/finance" },
  ];

  const bottomItems = [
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
            <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-200/80 dark:border-slate-800 shadow-sm transition-transform group-hover:scale-105 overflow-hidden">
              <img
                src={logo}
                alt="Logo"
                className="h-9 w-auto max-w-none object-cover object-left pl-1"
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
            : item.label === "Khách mời"
            ? location.pathname.startsWith('/organizer/attendees')
            : item.label === "Lịch trình"
            ? location.pathname.startsWith('/organizer/schedule')
            : item.label === "Dòng thời gian"
            ? location.pathname.startsWith('/organizer/timeline')
            : item.label === "Báo cáo"
            ? location.pathname.startsWith('/organizer/reports')
            : item.label === "Tài chính"
            ? location.pathname.startsWith('/organizer/finance')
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
                <span
                  className={`material-symbols-outlined shrink-0 ${isCollapsed ? 'text-[24px]' : 'text-[22px]'}`}
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                >
                  {item.icon}
                </span>

                {!isCollapsed && (
                  <span className="font-headline text-sm truncate">{item.label}</span>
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

      {/* Bottom Section */}
      <div className={`mt-auto pt-3 border-t border-slate-200/50 dark:border-slate-800/50 space-y-1 ${isCollapsed ? 'overflow-visible' : ''}`}>
        {bottomItems.map((item) => {
          const isActive = location.pathname.startsWith(item.path);
          return (
            <div key={item.label} className="relative group/bottomitem">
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
                <span
                  className={`material-symbols-outlined shrink-0 ${isCollapsed ? 'text-[24px]' : 'text-[22px]'}`}
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                >
                  {item.icon}
                </span>
                {!isCollapsed && (
                  <span className="font-headline text-sm truncate">{item.label}</span>
                )}
                {isCollapsed && isActive && (
                  <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
                )}
              </button>

              {isCollapsed && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/bottomitem:opacity-100 group-hover/bottomitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/bottomitem:translate-x-0">
                  {item.label}
                  <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
                </div>
              )}
            </div>
          );
        })}

        {/* Logout Button */}
        <div className="relative group/logoutitem">
          <button
            onClick={handleLogout}
            title={isCollapsed ? "Đăng xuất" : undefined}
            className={`relative w-full flex items-center transition-all duration-200 rounded-xl font-bold ${
              isCollapsed
                ? 'justify-center p-3 h-12 w-12 mx-auto text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                : 'gap-3 px-4 py-3 hover:translate-x-1 text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50/50'
            }`}
          >
            <span className={`material-symbols-outlined shrink-0 ${isCollapsed ? 'text-[24px]' : 'text-[22px]'}`}>
              logout
            </span>
            {!isCollapsed && (
              <span className="font-headline text-sm truncate">Đăng xuất</span>
            )}
          </button>

          {isCollapsed && (
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-rose-900 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/logoutitem:opacity-100 group-hover/logoutitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/logoutitem:translate-x-0">
              Đăng xuất
              <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-rose-900" />
            </div>
          )}
        </div>

        {/* Optional Collapse/Expand toggle at bottom */}
        {onToggle && (
          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/40">
            <button
              onClick={onToggle}
              title={isCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
              className={`w-full flex items-center transition-all duration-200 rounded-xl text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 ${
                isCollapsed ? 'justify-center p-2.5 h-10 w-10 mx-auto' : 'gap-3 px-4 py-2'
              }`}
            >
              <span className="material-symbols-outlined text-[20px] shrink-0 transition-transform duration-300">
                {isCollapsed ? 'chevron_right' : 'chevron_left'}
              </span>
              {!isCollapsed && (
                <span className="font-headline text-xs font-semibold">Thu gọn</span>
              )}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default OrganizerSidebar;
