import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import OrganizerSidebar from './parts/OrganizerSidebar';
import OrganizerHeader from './parts/OrganizerHeader';

const OrganizerLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-bg-default">
      <Motion.div
        animate={{
          width: isSidebarOpen ? 256 : 80,
        }}
        transition={{ type: 'spring', damping: 26, stiffness: 240 }}
        className="fixed left-0 top-0 h-screen z-50 overflow-visible"
      >
        <OrganizerSidebar
          isCollapsed={!isSidebarOpen}
          onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        />
      </Motion.div>

      <Motion.div
        animate={{
          marginLeft: isSidebarOpen ? '256px' : '80px',
          width: isSidebarOpen ? 'calc(100% - 256px)' : 'calc(100% - 80px)'
        }}
        transition={{ type: 'spring', damping: 26, stiffness: 240 }}
        className="flex-1 flex flex-col min-h-screen relative"
      >
        <div className="sticky top-0 z-50 w-full">
          <OrganizerHeader
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            isSidebarOpen={isSidebarOpen}
          />
        </div>
        <main className="flex-1 w-full relative z-0">
          <Outlet />
        </main>
      </Motion.div>

    </div>
  );
};

export default OrganizerLayout;
