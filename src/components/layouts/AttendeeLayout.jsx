import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import AttendeeSidebar from './parts/AttendeeSidebar';
import AttendeeHeader from './parts/AttendeeHeader';

const AttendeeLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-[#f0f4ff] overflow-hidden">
      <AttendeeSidebar
        isCollapsed={!isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <AttendeeHeader
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          isSidebarOpen={isSidebarOpen}
        />
        <main className="flex-1 overflow-y-auto w-full relative z-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AttendeeLayout;
