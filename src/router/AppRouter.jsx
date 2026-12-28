import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from '@/components/layouts/admin/AdminLayout';
import AttendeeLayout from '@/components/layouts/attendee/AttendeeLayout';
import LoginPage from '@/pages/public/auth/LoginPage';
import LandingPage from '@/pages/public/landing/LandingPage';

import OrganizerLayout from '@/components/layouts/organizer/OrganizerLayout';
import VendorLayout from '@/components/layouts/vendor/VendorLayout';
import { useAuth } from '@/stores/useAuth';
import { AiChatLauncher } from '@/components/ai/AiChatLauncher.jsx';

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

const SignUpPage = lazyPage(() => import('@/pages/public/auth/SignUpPage'));
const EventsPage = lazyPage(() => import('@/pages/public/events/EventsPage'));
const EventDetailPage = lazyPage(() => import('@/pages/public/events/EventDetailPage'));
const VirtualWaitingRoomPage = lazyPage(() => import('@/pages/public/events/VirtualWaitingRoomPage'));
const InvitationAcceptPage = lazyPage(() => import('@/pages/public/invitations/InvitationAcceptPage'));
// const PaymentResultPage = lazyPage(() => import('@/pages/public/payment/PaymentResultPage'));
// const CheckoutPage = lazyPage(() => import('@/pages/public/payment/CheckoutPage'));
const PaymentMaintenancePage = lazyPage(() => import('@/pages/public/payment/PaymentMaintenancePage'));
const OrderSummaryPage = lazyPage(() => import('@/pages/public/order/OrderSummaryPage'));
const GuestTicketViewPage = lazyPage(() => import('@/pages/public/tickets/GuestTicketViewPage'));
const AboutPage = lazyPage(() => import('@/pages/public/info/AboutPage'));
const PrivacyPolicyPage = lazyPage(() => import('@/pages/public/info/PrivacyPolicyPage'));
const TermsOfServicePage = lazyPage(() => import('@/pages/public/info/TermsOfServicePage'));
const FaqPage = lazyPage(() => import('@/pages/public/info/FaqPage'));

const DashboardPage = lazyPage(() => import('@/pages/admin/dashboard/DashboardPage'));
const GlobalEventsPage = lazyPage(() => import('@/pages/admin/events/GlobalEventsPage'));
const BroadcastPage = lazyPage(() => import('@/pages/admin/broadcast/BroadcastPage'));
const FeedbackPage = lazyPage(() => import('@/pages/admin/feedback/FeedbackPage'));
const SettingsPage = lazyPage(() => import('@/pages/admin/settings/SettingsPage'));
const UserManagementPage = lazyPage(() => import('@/pages/admin/users/UserManagementPage'));
const GuestsPage = UserManagementPage;
const AdminReportsPage = lazyPage(() => import('@/pages/admin/reports/AdminReportsPage'));
const AdminFinancePage = lazyPage(() => import('@/pages/admin/finance/AdminFinancePage'));
const AdminServicesPage = lazyPage(() => import('@/pages/admin/services/AdminServicesPage'));
const AdminChatModerationPage = lazyPage(() => import('@/pages/admin/moderation/AdminChatModerationPage'));
const AdminKnowledgePage = lazyPage(() => import('@/pages/admin/knowledge/AdminKnowledgePage'));

const AttendeeDashboardPage = lazyPage(() => import('@/pages/attendee/dashboard/AttendeeDashboardPage'));
const AttendeeTicketsPage = lazyPage(() => import('@/pages/attendee/tickets/AttendeeTicketsPage'));
const AttendeeOrderDetailPage = lazyPage(() => import('@/pages/attendee/orders/AttendeeOrderDetailPage'));
const AttendeeEventsPage = lazyPage(() => import('@/pages/attendee/events/AttendeeEventsPage'));
const AttendeeExplorePage = lazyPage(() => import('@/pages/attendee/events/AttendeeExplorePage'));
const AttendeeQRPage = lazyPage(() => import('@/pages/attendee/tickets/AttendeeQRPage'));
const AttendeeReviewPage = lazyPage(() => import('@/pages/attendee/reviews/AttendeeReviewPage'));
const AttendeeFavoritesPage = lazyPage(() => import('@/pages/attendee/events/AttendeeFavoritesPage'));
const AttendeeSettingsPage = lazyPage(() => import('@/pages/attendee/settings/AttendeeSettingsPage'));

const OrganizerDashboardPage = lazyPage(() => import('@/pages/organizer/dashboard/OrganizerDashboardPage'));
const OrganizerEventsPage = lazyPage(() => import('@/pages/organizer/events/OrganizerEventsPage'));
const OrganizerVenuesPage = lazyPage(() => import('@/pages/organizer/venues/OrganizerVenuesPage'));
const OrganizerEventDetailPage = lazyPage(() => import('@/pages/organizer/events/OrganizerEventDetailPage'));
const OrganizerCheckinPage = lazyPage(() => import('@/pages/organizer/checkin/OrganizerCheckinPage'));
const OrganizerAttendeesPage = lazyPage(() => import('@/pages/organizer/attendees/OrganizerAttendeesPage'));
const OrganizerEventAttendeesPage = lazyPage(() => import('@/pages/organizer/attendees/OrganizerEventAttendeesPage'));
const OrganizerTimelinePage = lazyPage(() => import('@/pages/organizer/schedule/OrganizerTimelinePage'));
const OrganizerReportPage = lazyPage(() => import('@/pages/organizer/reports/OrganizerReportPage'));
const OrganizerReportAnalyticsPage = lazyPage(() => import('@/pages/organizer/reports/OrganizerReportAnalyticsPage'));
const OrganizerReportTemplatesPage = lazyPage(() => import('@/pages/organizer/reports/OrganizerReportTemplatesPage'));
const OrganizerFinancePage = lazyPage(() => import('@/pages/organizer/finance/OrganizerFinancePage'));
const OrganizerEventFinancePage = lazyPage(() => import('@/pages/organizer/finance/OrganizerEventFinancePage'));
const OrganizerSettingsPage = lazyPage(() => import('@/pages/organizer/settings/OrganizerSettingsPage'));
const OrganizerKnowledgePage = lazyPage(() => import('@/pages/organizer/knowledge/OrganizerKnowledgePage'));
const CreateEventPage = lazyPage(() => import('@/pages/organizer/events/CreateEventPage'));
const AiCreateEventPage = lazyPage(() => import('@/pages/organizer/events/AiCreateEventPage'));
const OrganizerServicesPage = lazyPage(() => import('@/pages/organizer/services/OrganizerServicesPage'));
// const BookingCheckoutPage = lazyPage(() => import('@/pages/organizer/services/BookingCheckoutPage'));
// const BookingPaymentResultPage = lazyPage(() => import('@/pages/organizer/services/BookingPaymentResultPage'));

const VendorDashboardPage = lazyPage(() => import('@/pages/vendor/dashboard/VendorDashboardPage'));
const VendorServicesPage = lazyPage(() => import('@/pages/vendor/services/VendorServicesPage'));
const VendorOrdersPage = lazyPage(() => import('@/pages/vendor/orders/VendorOrdersPage'));
const VendorReportsPage = lazyPage(() => import('@/pages/vendor/reports/VendorReportsPage'));
const VendorFinancePage = lazyPage(() => import('@/pages/vendor/finance/VendorFinancePage'));
const VendorSettingsPage = lazyPage(() => import('@/pages/vendor/settings/VendorSettingsPage'));
const VendorChatPage = lazyPage(() => import('@/pages/vendor/chat/VendorChatPage'));
const OrganizerChatPage = lazyPage(() => import('@/pages/organizer/chat/OrganizerChatPage'));
const AttendeeChatPage = lazyPage(() => import('@/pages/attendee/chat/AttendeeChatPage'));

const NotificationPage = lazyPage(() => import('@/pages/shared/NotificationPage'));
const SupportPage = lazyPage(() => import('@/pages/shared/SupportPage'));

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading, sessionError, retrySession } = useAuth();

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" className="text-slate-700">{sessionError}</p>
        <button type="button" onClick={retrySession} className="rounded-xl bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-700">
          Thử lại
        </button>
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
        <Route path="/events/:id/room" element={<VirtualWaitingRoomPage />} />
        <Route path="/events/:id/:slug?" element={<EventDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/invitations/:token" element={<InvitationAcceptPage />} />
        {/* <Route path="/payment-result" element={<PaymentResultPage />} /> */}
        {/* <Route path="/checkout/:registrationId" element={<CheckoutPage />} /> */}
        <Route path="/payment-result" element={<PaymentMaintenancePage scope="ticket" />} />
        <Route path="/checkout/:registrationId" element={<PaymentMaintenancePage scope="ticket" />} />
        <Route path="/order/summary/:registrationId" element={<OrderSummaryPage />} />
        <Route path="/order-summary/:registrationId" element={<OrderSummaryPage />} />
        <Route path="/tickets/guest-view" element={<GuestTicketViewPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms-of-service" element={<TermsOfServicePage />} />
        <Route path="/faq" element={<FaqPage />} />

        {/* Organizer Protected Routes - With Sidebar/Header */}
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="events" element={<GlobalEventsPage />} />
          <Route path="services" element={<AdminServicesPage />} />
          <Route path="broadcast" element={<BroadcastPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="chat-moderation" element={<AdminChatModerationPage />} />
          <Route path="knowledge" element={<AdminKnowledgePage />} />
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
          <Route path="orders/:registrationId" element={<AttendeeOrderDetailPage />} />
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
          <Route path="venues" element={<OrganizerVenuesPage />} />
          <Route path="check-in" element={<OrganizerCheckinPage />} />
          <Route path="events/create" element={<CreateEventPage />} />
          <Route path="events/create/ai" element={<AiCreateEventPage />} />
          <Route path="events/:id/:slug?" element={<OrganizerEventDetailPage />} />
          <Route path="services" element={<OrganizerServicesPage />} />
          {/* <Route path="services/bookings/:bookingId/pay" element={<BookingCheckoutPage />} /> */}
          {/* <Route path="services/booking-payment-result" element={<BookingPaymentResultPage />} /> */}
          <Route path="services/bookings/:bookingId/pay" element={<PaymentMaintenancePage scope="booking" />} />
          <Route path="services/booking-payment-result" element={<PaymentMaintenancePage scope="booking" />} />
          <Route path="attendees" element={<OrganizerAttendeesPage />} />
          <Route path="events/:id/attendees" element={<OrganizerEventAttendeesPage />} />
          <Route path="schedule" element={<OrganizerTimelinePage />} />
          <Route path="timeline" element={<OrganizerTimelinePage />} />
          <Route path="reports" element={<OrganizerReportPage />} />
          <Route path="reports/analytics" element={<OrganizerReportAnalyticsPage />} />
          <Route path="reports/templates" element={<OrganizerReportTemplatesPage />} />
          <Route path="finance" element={<OrganizerFinancePage />} />
          <Route path="finance/:id" element={<OrganizerEventFinancePage />} />
          <Route path="knowledge" element={<OrganizerKnowledgePage />} />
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
          <Route path="reports" element={<VendorReportsPage />} />
          <Route path="finance" element={<VendorFinancePage />} />
          <Route path="settings" element={<VendorSettingsPage />} />
          <Route path="help" element={<SupportPage />} />
          <Route path="notifications" element={<NotificationPage />} />
        </Route>

        {/* Full Screen Standalone Chat Routes - Pure Chat View, no sidebars */}
        <Route
          path="/organizer/chat"
          element={
            <ProtectedRoute allowedRoles={['ORGANIZER']}>
              <OrganizerChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/chat"
          element={
            <ProtectedRoute allowedRoles={['VENDOR']}>
              <VendorChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendee/chat"
          element={
            <ProtectedRoute allowedRoles={['ATTENDEE']}>
              <AttendeeChatPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* Floating AI button: every route, signed-in ATTENDEE only; renders nothing otherwise. */}
      <AiChatLauncher />
    </Router>
  );
};

export default AppRouter;
