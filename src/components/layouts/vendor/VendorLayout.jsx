import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import VendorSidebar from './VendorSidebar';
import VendorHeader from './VendorHeader';

const VendorLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const location = useLocation();
  const isChatRoute = location.pathname.endsWith('/chat');

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800 overflow-x-hidden">
      <VendorSidebar
        isCollapsed={!isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />

      <div
        style={{
          marginLeft: isSidebarOpen ? '16rem' : '5rem',
          width: isSidebarOpen ? 'calc(100% - 16rem)' : 'calc(100% - 5rem)',
        }}
        className="flex-1 flex flex-col min-h-screen transition-all duration-300 min-w-0 max-w-full"
      >
        <VendorHeader
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          isSidebarOpen={isSidebarOpen}
        />
        <main className={`flex-1 w-full relative min-w-0 ${isChatRoute ? 'p-0 overflow-hidden' : 'p-4 sm:p-6 lg:p-8'}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default VendorLayout;
