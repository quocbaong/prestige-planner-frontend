import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import VendorSidebar from './parts/VendorSidebar';
import VendorHeader from './parts/VendorHeader';

const VendorLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <VendorSidebar
        isCollapsed={!isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />

      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
          isSidebarOpen ? 'ml-64' : 'ml-20'
        }`}
      >
        <VendorHeader
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          isSidebarOpen={isSidebarOpen}
        />
        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 relative z-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default VendorLayout;
