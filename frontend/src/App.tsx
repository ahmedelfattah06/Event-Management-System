import { Route, Routes } from 'react-router-dom';
import { PublicLayout, AppLayout } from './components/layout/Layouts';
import { SidebarLayout } from './components/layout/SidebarLayout';
import { ScrollToTop } from './components/layout/ScrollToTop';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { EventsPage } from './pages/EventsPage';
import { EventDetailsPage } from './pages/EventDetailsPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { BookingDetailPage } from './pages/BookingDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { BookingConfirmedPage } from './pages/BookingConfirmedPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OrganizerOverviewPage } from './pages/organizer/OrganizerOverviewPage';
import { OrganizerEventsPage } from './pages/organizer/OrganizerEventsPage';
import { EventWizardPage } from './pages/organizer/EventWizardPage';
import { EventDashboardPage } from './pages/organizer/EventDashboardPage';
import { AttendeesPage } from './pages/organizer/AttendeesPage';
import { ScannerPage } from './pages/ScannerPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminApprovalsPage } from './pages/admin/AdminApprovalsPage';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ForbiddenPage } from './pages/ForbiddenPage';

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="events/:id" element={<EventDetailsPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="forbidden" element={<ForbiddenPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="tickets" element={<MyTicketsPage />} />
          <Route path="tickets/:id" element={<TicketDetailPage />} />
          <Route path="bookings/:id" element={<BookingDetailPage />} />
          <Route path="bookings/:id/confirmed" element={<BookingConfirmedPage />} />
          <Route path="checkout/:id" element={<CheckoutPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute roles={['ORGANIZER', 'ADMIN']}>
              <SidebarLayout role="ORGANIZER" />
            </ProtectedRoute>
          }
        >
          <Route path="organizer" element={<OrganizerOverviewPage />} />
          <Route path="organizer/events" element={<OrganizerEventsPage />} />
          <Route path="organizer/events/new" element={<EventWizardPage />} />
          <Route path="organizer/events/:id" element={<EventWizardPage />} />
          <Route path="organizer/events/:id/dashboard" element={<EventDashboardPage />} />
          <Route path="organizer/events/:id/attendees" element={<AttendeesPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <SidebarLayout role="ADMIN" />
            </ProtectedRoute>
          }
        >
          <Route path="admin" element={<AdminOverviewPage />} />
          <Route path="admin/users" element={<AdminUsersPage />} />
          <Route path="admin/approvals" element={<AdminApprovalsPage />} />
          <Route path="admin/events" element={<AdminEventsPage />} />
        </Route>

        <Route
          path="scanner"
          element={
            <ProtectedRoute roles={['STAFF', 'ORGANIZER', 'ADMIN']}>
              <ScannerPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
