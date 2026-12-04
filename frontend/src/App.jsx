import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Seo from './components/Seo';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import { RequireAuth, useAuth } from './context/AuthContext';
import { HOME_BY_ROLE, STAFF_ROLES } from './auth/rbac';

// Module 1 – Customer Website
import Home from './pages/public/Home';
import { About, Facilities, Services, Gallery, Contact, Policy } from './pages/public/InfoPages';
import { Rooms, RoomDetail } from './pages/public/Rooms';
// Module 4 – Authentication & RBAC
import { Login, Register, VerifyOtp, ForgotPassword, StaffLogin, Unauthorized, NotFound } from './pages/auth/AuthPages';

// Booking, account and every dashboard screen are downloaded only when first opened, so the website starts fast.
const lazyNamed = (load, name = 'default') => lazy(() => load().then((m) => ({ default: m[name] })));
const Booking = lazy(() => import('./pages/public/Booking'));
const BookingSuccess = lazyNamed(() => import('./pages/public/Booking'), 'BookingSuccess');
const Account = lazy(() => import('./pages/public/Account'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const RoomsAdmin = lazy(() => import('./pages/admin/RoomsAdmin'));
const Reports = lazy(() => import('./pages/admin/Reports'));
const SettingsAdmin = lazy(() => import('./pages/admin/SettingsAdmin'));
const RoomCalendar = lazy(() => import('./pages/staff/RoomCalendar'));
const ServicesAdmin = lazyNamed(() => import('./pages/admin/ManagePages'), 'ServicesAdmin');
const UsersAdmin = lazyNamed(() => import('./pages/admin/ManagePages'), 'UsersAdmin');
const NotificationsAdmin = lazyNamed(() => import('./pages/admin/ManagePages'), 'NotificationsAdmin');
const AuditLog = lazyNamed(() => import('./pages/admin/ManagePages'), 'AuditLog');
const Reception = lazyNamed(() => import('./pages/staff/FrontOffice'), 'Reception');
const Bookings = lazyNamed(() => import('./pages/staff/FrontOffice'), 'Bookings');
const WalkIn = lazyNamed(() => import('./pages/staff/FrontOffice'), 'WalkIn');
const CheckIn = lazyNamed(() => import('./pages/staff/FrontOffice'), 'CheckIn');
const CheckOut = lazyNamed(() => import('./pages/staff/FrontOffice'), 'CheckOut');
const Housekeeping = lazyNamed(() => import('./pages/staff/Operations'), 'Housekeeping');
const ServiceTasks = lazyNamed(() => import('./pages/staff/Operations'), 'ServiceTasks');
const Payments = lazyNamed(() => import('./pages/staff/Operations'), 'Payments');

function StaffHome() {
  const { user } = useAuth();
  return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
}

const PageLoading = () => <div className="page-loading" role="status">Loading…</div>;

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Seo />
    <Routes>
      {/* Customer website */}
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="rooms" element={<Rooms />} />
        <Route path="rooms/:id" element={<RoomDetail />} />
        <Route path="facilities" element={<Facilities />} />
        <Route path="services" element={<Services />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="contact" element={<Contact />} />
        <Route path="policies/:type" element={<Policy />} />
        <Route path="book" element={<RequireAuth roles={['customer']}><Booking /></RequireAuth>} />
        <Route path="booking/success/:id" element={<RequireAuth><BookingSuccess /></RequireAuth>} />
        <Route path="account" element={<RequireAuth roles={['customer']}><Account /></RequireAuth>} />
      </Route>

      {/* Authentication */}
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route path="verify" element={<VerifyOtp />} />
      <Route path="forgot-password" element={<ForgotPassword />} />
      <Route path="admin" element={<StaffLogin />} />
      <Route path="staff/login" element={<Navigate to="/admin" replace />} />
      <Route path="unauthorized" element={<Unauthorized />} />

      {/* Staff & admin dashboards (RBAC-guarded) */}
      <Route path="app" element={<RequireAuth staff roles={STAFF_ROLES}><DashboardLayout /></RequireAuth>}>
        <Route index element={<StaffHome />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="reception" element={<Reception />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="calendar" element={<RoomCalendar />} />
        <Route path="walk-in" element={<WalkIn />} />
        <Route path="check-in" element={<CheckIn />} />
        <Route path="check-out" element={<CheckOut />} />
        <Route path="housekeeping" element={<Housekeeping />} />
        <Route path="service-tasks" element={<ServiceTasks />} />
        <Route path="payments" element={<Payments />} />
        <Route path="rooms" element={<RoomsAdmin />} />
        <Route path="services" element={<ServicesAdmin />} />
        <Route path="reports" element={<Reports />} />
        <Route path="notifications" element={<NotificationsAdmin />} />
        <Route path="users" element={<UsersAdmin />} />
        <Route path="settings" element={<SettingsAdmin />} />
        <Route path="audit" element={<AuditLog />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
