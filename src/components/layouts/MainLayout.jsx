import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './parts/Sidebar';
import Header from './parts/Header';

const MainLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <Sidebar
        isCollapsed={!isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <div className="sticky top-0 z-50 w-full">
          <Header
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            isSidebarOpen={isSidebarOpen}
          />
        </div>
        <main className="flex-1 overflow-y-auto w-full p-4 sm:p-6 lg:p-8 relative z-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
