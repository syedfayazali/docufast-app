import { useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { autoEnablePush } from '@/lib/push';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import HostGate from '@/components/HostGate';
import ProtectedRoute from '@/components/ProtectedRoute';
import { FullPageLoader, OfflineBanner } from '@/components/loaders';
import { lazy, Suspense } from 'react';
import AdminRoute from '@/components/AdminRoute';

// Auth pages
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';

// Public pages
import Home from '@/pages/Home';
import RoleRedirect from '@/components/RoleRedirect';
import Services from '@/pages/Services';
import PrintNearby from '@/pages/PrintNearby';
import PrintShop from '@/pages/PrintShop';
import PrintFrame from '@/pages/PrintFrame';
import PrintShare from '@/pages/PrintShare';
import ServiceDetail from '@/pages/ServiceDetail';
import About from '@/pages/About';
import Help from '@/pages/Help';
import Terms from '@/pages/legal/Terms';
import Privacy from '@/pages/legal/Privacy';
import Refund from '@/pages/legal/Refund';
import Contact from '@/pages/legal/Contact';
import DeleteAccount from '@/pages/legal/DeleteAccount';

// Customer pages
import Dashboard from '@/pages/Dashboard';
import Orders from '@/pages/Orders';
import ApplicationDetail from '@/pages/ApplicationDetail';
import Apply from '@/pages/Apply';
import ApplySuccess from '@/pages/ApplySuccess';
import Payments from '@/pages/Payments';
import Notifications from '@/pages/Notifications';
import Profile from '@/pages/Profile';
import Pay from '@/pages/Pay';
import Receipt from '@/pages/Receipt';
import BookAppointment from '@/pages/BookAppointment';
import MyAppointments from '@/pages/MyAppointments';
import AppointmentDetail from '@/pages/AppointmentDetail';
import SendParcel from '@/pages/SendParcel';
import ShipmentDetail from '@/pages/ShipmentDetail';

// Development-only gallery of the loading kit (left out of production builds)
const LoadingKit = import.meta.env.DEV ? lazy(() => import('@/pages/LoadingKit')) : null;

// Admin pages
import AdminDashboard from '@/pages/admin/AdminDashboard';
import ServiceEditor from '@/pages/admin/ServiceEditor';
import AdminUsers from '@/pages/admin/AdminUsers';
import AdminPayments from '@/pages/admin/AdminPayments';
import AdminAppointments from '@/pages/admin/AdminAppointments';
import AdminOrders from '@/pages/admin/AdminOrders';
import AdminOrderDetail from '@/pages/admin/AdminOrderDetail';
import AdminShipments from '@/pages/admin/AdminShipments';
import AdminShipmentDetail from '@/pages/admin/AdminShipmentDetail';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, user } = useAuth();
  // alerts switch on by themselves once someone is signed in (asks for permission once)
  useEffect(() => { if (user?.id) autoEnablePush(user.id); }, [user?.id]);

  if (isLoadingPublicSettings || isLoadingAuth) {
    return <FullPageLoader />;
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  return (
    <Routes>
      {/* Public */}
      <Route path="/home" element={<Home />} />
      <Route path="/services" element={<Services />} />
      <Route path="/print" element={<PrintNearby />} />
      <Route path="/print/share" element={<PrintShare />} />
      <Route path="/print/:slug" element={<PrintShop />} />
      <Route path="/print/:slug/order" element={<PrintFrame mode="order" />} />
      <Route path="/print/track/:code" element={<PrintFrame mode="track" />} />
      <Route path="/services/:category" element={<Services />} />
      <Route path="/service/:id" element={<ServiceDetail />} />
      <Route path="/about" element={<About />} />
      <Route path="/help" element={<Help />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/refund-policy" element={<Refund />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/delete-account" element={<DeleteAccount />} />

      {/* Auth */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Customer (protected) */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/applications" element={<Navigate to="/orders?type=application" replace />} />
        <Route path="/applications/:id" element={<ApplicationDetail />} />
        <Route path="/apply/:serviceId" element={<Apply />} />
        <Route path="/apply/:serviceId/success" element={<ApplySuccess />} />
        <Route path="/pay" element={<Pay />} />
        <Route path="/receipt/:id" element={<Receipt />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/book-appointment" element={<BookAppointment />} />
        <Route path="/my-appointments" element={<MyAppointments />} />
        <Route path="/appointment/:id" element={<AppointmentDetail />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/send" element={<SendParcel />} />
        <Route path="/shipments" element={<Navigate to="/orders?type=shipment" replace />} />
        <Route path="/prints" element={<Navigate to="/orders?type=print" replace />} />
        <Route path="/shipments/:id" element={<ShipmentDetail />} />
        <Route element={<AdminRoute />}>
          <Route path="/admin-dashboard" element={<AdminDashboard />} />
          <Route path="/admin-applications" element={<Navigate to="/admin-orders" replace />} />
          <Route path="/service-editor" element={<ServiceEditor />} />
          <Route path="/admin-users" element={<AdminUsers />} />
          <Route path="/admin-payments" element={<AdminPayments />} />
          <Route path="/admin-appointments" element={<AdminAppointments />} />
          <Route path="/admin-orders" element={<AdminOrders />} />
          <Route path="/admin-orders/:id" element={<AdminOrderDetail />} />
          <Route path="/admin-shipments" element={<AdminShipments />} />
          <Route path="/admin-shipments/:id" element={<AdminShipmentDetail />} />
        </Route>
      </Route>

      {LoadingKit && <Route path="/dev/loading-kit" element={<Suspense fallback={null}><LoadingKit /></Suspense>} />}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <HostGate>
            <AuthenticatedApp />
          </HostGate>
        </Router>
        <Toaster />
        <OfflineBanner />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App