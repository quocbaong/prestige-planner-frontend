import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../components/layouts/MainLayout';
import AttendeeLayout from '../components/layouts/AttendeeLayout';
import LoginPage from '../pages/LoginPage';
import LandingPage from '../pages/LandingPage';

import OrganizerLayout from '../components/layouts/OrganizerLayout';
import VendorLayout from '../components/layouts/VendorLayout';
import { useAuth } from '../stores/useAuth';

// Fallback hiển thị bên trong <Outlet/> của layout, nên không dùng h-screen
// (sẽ đẩy tràn vùng nội dung) — khác với spinner toàn trang của ProtectedRoute.
const PageFallback = () => (
  <div className="w-full min-h-[60vh] flex items-center justify-center">
    <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
  </div>
);

// Mỗi trang là một chunk riêng, chỉ tải khi route được mở.
// Bọc Suspense ở đây (chứ không phải quanh <Routes>) để layout không bị unmount.
const lazyPage = (loader) => {
  const Page = lazy(loader);
  return (props) => (
    <Suspense fallback={<PageFallback />}>
      <Page {...props} />
    </Suspense>
  );
};

const SignUpPage = lazyPage(() => import('../pages/SignUpPage'));
const EventsPage = lazyPage(() => import('../pages/EventsPage'));
const EventDetailPage = lazyPage(() => import('../pages/EventDetailPage'));
const InvitationAcceptPage = lazyPage(() => import('../pages/InvitationAcceptPage'));

const DashboardPage = lazyPage(() => import('../pages/DashboardPage'));
const GlobalEventsPage = lazyPage(() => import('../pages/GlobalEventsPage'));
const BroadcastPage = lazyPage(() => import('../pages/BroadcastPage'));
const FeedbackPage = lazyPage(() => import('../pages/FeedbackPage'));
const SettingsPage = lazyPage(() => import('../pages/SettingsPage'));
const UserManagementPage = lazyPage(() => import('../pages/UserManagementPage'));
const GuestsPage = UserManagementPage;
const AdminReportsPage = lazyPage(() => import('../pages/AdminReportsPage'));
const AdminFinancePage = lazyPage(() => import('../pages/AdminFinancePage'));
const AdminServicesPage = lazyPage(() => import('../pages/AdminServicesPage'));

const AttendeeDashboardPage = lazyPage(() => import('../pages/AttendeeDashboardPage'));
const AttendeeTicketsPage = lazyPage(() => import('../pages/AttendeeTicketsPage'));
const AttendeeEventsPage = lazyPage(() => import('../pages/AttendeeEventsPage'));
const AttendeeExplorePage = lazyPage(() => import('../pages/AttendeeExplorePage'));
const AttendeeQRPage = lazyPage(() => import('../pages/AttendeeQRPage'));
const AttendeeReviewPage = lazyPage(() => import('../pages/AttendeeReviewPage'));
const AttendeeFavoritesPage = lazyPage(() => import('../pages/AttendeeFavoritesPage'));
const AttendeeSettingsPage = lazyPage(() => import('../pages/AttendeeSettingsPage'));

const OrganizerDashboardPage = lazyPage(() => import('../pages/OrganizerDashboardPage'));
const OrganizerEventsPage = lazyPage(() => import('../pages/OrganizerEventsPage'));
const OrganizerAttendeesPage = lazyPage(() => import('../pages/OrganizerAttendeesPage'));
const OrganizerEventAttendeesPage = lazyPage(() => import('../pages/OrganizerEventAttendeesPage'));
const OrganizerSchedulePage = lazyPage(() => import('../pages/OrganizerSchedulePage'));
const OrganizerTimelinePage = lazyPage(() => import('../pages/OrganizerTimelinePage'));
const OrganizerReportPage = lazyPage(() => import('../pages/OrganizerReportPage'));
const OrganizerReportAnalyticsPage = lazyPage(() => import('../pages/OrganizerReportAnalyticsPage'));
const OrganizerReportTemplatesPage = lazyPage(() => import('../pages/OrganizerReportTemplatesPage'));
const OrganizerFinancePage = lazyPage(() => import('../pages/OrganizerFinancePage'));
const OrganizerEventFinancePage = lazyPage(() => import('../pages/OrganizerEventFinancePage'));
const OrganizerSettingsPage = lazyPage(() => import('../pages/OrganizerSettingsPage'));
const CreateEventPage = lazyPage(() => import('../pages/CreateEventPage'));
const OrganizerServicesPage = lazyPage(() => import('../pages/OrganizerServicesPage'));

const VendorDashboardPage = lazyPage(() => import('../pages/VendorDashboardPage'));
const VendorServicesPage = lazyPage(() => import('../pages/VendorServicesPage'));
const VendorOrdersPage = lazyPage(() => import('../pages/VendorOrdersPage'));
const VendorReportsPage = lazyPage(() => import('../pages/VendorReportsPage'));
const VendorSettingsPage = lazyPage(() => import('../pages/VendorSettingsPage'));

const NotificationPage = lazyPage(() => import('../pages/NotificationPage'));
const SupportPage = lazyPage(() => import('../pages/SupportPage'));

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};



const AppRouter = () => {
  return (
    <Router>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id/:slug?" element={<EventDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/invitations/:token" element={<InvitationAcceptPage />} />

        {/* Organizer Protected Routes - With Sidebar/Header */}
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['ADMIN']}><MainLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="events" element={<GlobalEventsPage />} />
          <Route path="services" element={<AdminServicesPage />} />
          <Route path="broadcast" element={<BroadcastPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="users" element={<UserManagementPage />} />
          <Route path="guests" element={<Navigate to="/admin/users" replace />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="finance" element={<AdminFinancePage />} />
          <Route path="help" element={<SupportPage />} />
          <Route path="notifications" element={<NotificationPage />} />
        </Route>

        {/* Attendee Protected Routes - Separate Layout */}
        <Route path="/attendee" element={<ProtectedRoute allowedRoles={['ATTENDEE']}><AttendeeLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/attendee/dashboard" replace />} />
          <Route path="dashboard" element={<AttendeeDashboardPage />} />
          <Route path="tickets" element={<AttendeeTicketsPage />} />
          <Route path="events" element={<AttendeeEventsPage />} />
          <Route path="events/:id/:slug?" element={<EventDetailPage />} />
          <Route path="explore" element={<AttendeeExplorePage />} />
          <Route path="qr" element={<AttendeeQRPage />} />
          <Route path="reviews" element={<AttendeeReviewPage />} />
          <Route path="favorites" element={<AttendeeFavoritesPage />} />
          <Route path="settings" element={<AttendeeSettingsPage />} />
          <Route path="help" element={<SupportPage />} />
          <Route path="notifications" element={<NotificationPage />} />
        </Route>

        {/* Organizer Protected Routes - New Role Layout */}
        <Route path="/organizer" element={<ProtectedRoute allowedRoles={['ORGANIZER']}><OrganizerLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/organizer/dashboard" replace />} />
          <Route path="dashboard" element={<OrganizerDashboardPage />} />
          <Route path="events" element={<OrganizerEventsPage />} />
          <Route path="events/create" element={<CreateEventPage />} />
          <Route path="services" element={<OrganizerServicesPage />} />
          <Route path="attendees" element={<OrganizerAttendeesPage />} />
          <Route path="events/:id/attendees" element={<OrganizerEventAttendeesPage />} />
          <Route path="schedule" element={<OrganizerSchedulePage />} />
          <Route path="timeline" element={<OrganizerTimelinePage />} />
          <Route path="reports" element={<OrganizerReportPage />} />
          <Route path="reports/analytics" element={<OrganizerReportAnalyticsPage />} />
          <Route path="reports/templates" element={<OrganizerReportTemplatesPage />} />
          <Route path="finance" element={<OrganizerFinancePage />} />
          <Route path="finance/:id" element={<OrganizerEventFinancePage />} />
          <Route path="settings" element={<OrganizerSettingsPage />} />
          <Route path="help" element={<SupportPage />} />
          <Route path="notifications" element={<NotificationPage />} />
        </Route>

        {/* Vendor Protected Routes */}
        <Route path="/vendor" element={<ProtectedRoute allowedRoles={['VENDOR']}><VendorLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/vendor/dashboard" replace />} />
          <Route path="dashboard" element={<VendorDashboardPage />} />
          <Route path="services" element={<VendorServicesPage />} />
          <Route path="orders" element={<VendorOrdersPage />} />
          <Route path="chat" element={<VendorDashboardPage />} />
          <Route path="ai" element={<VendorDashboardPage />} />
          <Route path="reports" element={<VendorReportsPage />} />
          <Route path="settings" element={<VendorSettingsPage />} />
          <Route path="help" element={<SupportPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
};

export default AppRouter;
