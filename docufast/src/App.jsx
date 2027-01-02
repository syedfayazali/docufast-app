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
import NativeBack from '@/components/NativeBack';
import HostGate from '@/components/HostGate';
import ProtectedRoute from '@/components/ProtectedRoute';
import { FullPageLoader, OfflineBanner, PageFallback } from '@/components/loaders';
import { hideSplash } from '@/lib/splash';
import { lazy, Suspense } from 'react';
import AdminRoute from '@/components/AdminRoute';
import AdminHomeGate from '@/components/AdminHomeGate';
import AdminViewBar from '@/components/AdminViewBar';

// Auth pages
import Login from '@/pages/Login';
import Register from '@/pages/Register';

// Public pages
import Home from '@/pages/Home';
import RoleRedirect from '@/components/RoleRedirect';

// Customer pages

// Development-only gallery of the loading kit (left out of production builds)
const LoadingKit = import.meta.env.DEV ? lazy(() => import('@/pages/LoadingKit')) : null;

// Admin pages

// Pages load in their own small files: the app opens with only the home and sign-in screens, then
// fetches the rest quietly in the background (see preloadPages), so moving around stays instant.
const pageLoaders = [];
const page = (load) => { pageLoaders.push(load); return lazy(load); };
const ForgotPassword = page(() => import('@/pages/ForgotPassword'));
const ResetPassword = page(() => import('@/pages/ResetPassword'));
const Services = page(() => import('@/pages/Services'));
const PrintNearby = page(() => import('@/pages/PrintNearby'));
const PrintShop = page(() => import('@/pages/PrintShop'));
const PrintFrame = page(() => import('@/pages/PrintFrame'));
const PrintShare = page(() => import('@/pages/PrintShare'));
const ServiceDetail = page(() => import('@/pages/ServiceDetail'));
const About = page(() => import('@/pages/About'));
const Help = page(() => import('@/pages/Help'));
const Feedback = page(() => import('@/pages/Feedback'));
const Terms = page(() => import('@/pages/legal/Terms'));
const Privacy = page(() => import('@/pages/legal/Privacy'));
const Refund = page(() => import('@/pages/legal/Refund'));
const Contact = page(() => import('@/pages/legal/Contact'));
const DeleteAccount = page(() => import('@/pages/legal/DeleteAccount'));
const Orders = page(() => import('@/pages/Orders'));
const MyDocuments = page(() => import('@/pages/MyDocuments'));
const Updates = page(() => import('@/pages/Updates'));
const UpdateDetail = page(() => import('@/pages/UpdateDetail'));
const UpdatesForYou = page(() => import('@/pages/UpdatesForYou'));
const AdminUpdates = page(() => import('@/pages/admin/AdminUpdates'));
const AdminPrintNetwork = page(() => import('@/pages/admin/AdminPrintNetwork'));
const AdminNotifications = page(() => import('@/pages/admin/AdminNotifications'));
const ApplicationDetail = page(() => import('@/pages/ApplicationDetail'));
const Apply = page(() => import('@/pages/Apply'));
const ApplySuccess = page(() => import('@/pages/ApplySuccess'));
const Payments = page(() => import('@/pages/Payments'));
const Notifications = page(() => import('@/pages/Notifications'));
const Profile = page(() => import('@/pages/Profile'));
const Pay = page(() => import('@/pages/Pay'));
const Receipt = page(() => import('@/pages/Receipt'));
const BookAppointment = page(() => import('@/pages/BookAppointment'));
const MyAppointments = page(() => import('@/pages/MyAppointments'));
const AppointmentDetail = page(() => import('@/pages/AppointmentDetail'));
const SendParcel = page(() => import('@/pages/SendParcel'));
const ShipmentDetail = page(() => import('@/pages/ShipmentDetail'));
const AdminDashboard = page(() => import('@/pages/admin/AdminDashboard'));
const ServiceEditor = page(() => import('@/pages/admin/ServiceEditor'));
const AdminUsers = page(() => import('@/pages/admin/AdminUsers'));
const AdminEnquiries = page(() => import('@/pages/admin/AdminEnquiries'));
const AdminPayments = page(() => import('@/pages/admin/AdminPayments'));
const AdminTeam = page(() => import('@/pages/admin/AdminTeam'));
const BizBills = page(() => import('@/pages/admin/BizBills'));
const BizBillView = page(() => import('@/pages/admin/BizBills').then((m) => ({ default: m.BizBillView })));
const BizBillNew = page(() => import('@/pages/admin/BizBills').then((m) => ({ default: m.BizBillNew })));
const BizDeliveryRegister = page(() => import('@/pages/admin/BizDeliveryRegister'));
const BizPrintTemplates = page(() => import('@/pages/admin/BizPrintTemplates'));
const BizDeliveryRegisterView = page(() => import('@/pages/admin/BizDeliveryRegister').then((m) => ({ default: m.BizDeliveryRegisterView })));
const BizCustomers = page(() => import('@/pages/admin/BizCustomers'));
const BizServices = page(() => import('@/pages/admin/BizServices'));
const BizExpenses = page(() => import('@/pages/admin/BizMoney').then((m) => ({ default: m.BizExpenses })));
const BizProfit = page(() => import('@/pages/admin/BizInsights').then((m) => ({ default: m.BizProfit })));
const BizReports = page(() => import('@/pages/admin/BizInsights').then((m) => ({ default: m.BizReports })));
const BizCounterDashboard = page(() => import('@/pages/admin/BizInsights').then((m) => ({ default: m.BizCounterDashboard })));
const BizParcels = page(() => import('@/pages/admin/BizShipments'));
const AdminAppointments = page(() => import('@/pages/admin/AdminAppointments'));
const AdminOrders = page(() => import('@/pages/admin/AdminOrders'));
const AdminOrderDetail = page(() => import('@/pages/admin/AdminOrderDetail'));
const AdminShipments = page(() => import('@/pages/admin/AdminShipments'));
const AdminWhatsAppOrders = page(() => import('@/pages/admin/AdminWhatsAppOrders'));
const AdminWhatsAppChats = page(() => import('@/pages/admin/AdminWhatsAppChats'));
const AdminShipmentDetail = page(() => import('@/pages/admin/AdminShipmentDetail'));
const AdminBanners = page(() => import('@/pages/admin/AdminBanners'));
const AdminHomeLooks = page(() => import('@/pages/admin/AdminHomeLooks'));
const VerifyTranslation = lazy(() => import('@/pages/VerifyTranslation'));   // opened only from a printed QR code
const Track = lazy(() => import('@/pages/Track'));   // public delivery tracking
const BizScan = page(() => import('@/pages/admin/BizScan'));
// After the first screen is up, fetch the other pages while the phone is idle (customer pages first).
const ADMIN_FROM = 30;   // admin screens are only fetched for admins
let preloaded = false;
function preloadPages(isAdmin) {
  if (preloaded) return;
  preloaded = true;
  const run = () => pageLoaders.forEach((load, i) => {
    if (!isAdmin && i >= ADMIN_FROM) return;
    setTimeout(() => load().catch(() => {}), 150 * i);
  });
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 2500);
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, user } = useAuth();
  // alerts switch on by themselves once someone is signed in (asks for permission once)
  useEffect(() => { if (user?.id) autoEnablePush(user.id); }, [user?.id]);
  const ready = !(isLoadingPublicSettings || isLoadingAuth);
  useEffect(() => { if (ready) hideSplash(); }, [ready]);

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

  preloadPages(user?.role === 'admin');
  return (
    <Suspense fallback={<PageFallback />}>
    <Routes>
      {/* Public */}
      <Route path="/home" element={<AdminHomeGate><Home /></AdminHomeGate>} />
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
      <Route path="/feedback" element={<Feedback />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/refund-policy" element={<Refund />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/delete-account" element={<DeleteAccount />} />
      <Route path="/verify/:code" element={<VerifyTranslation />} />
      <Route path="/track" element={<Track />} />
      <Route path="/track/:code" element={<Track />} />
      <Route path="/updates" element={<Updates />} />
      <Route path="/updates/:id" element={<UpdateDetail />} />

      {/* Auth */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Customer (protected) */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/dashboard" element={<Navigate to="/home" replace />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/documents" element={<MyDocuments />} />
        <Route path="/updates/for-you" element={<UpdatesForYou />} />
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
          <Route path="/admin-enquiries" element={<AdminEnquiries />} />
          <Route path="/admin-notifications" element={<AdminNotifications />} />
          <Route path="/admin-updates" element={<AdminUpdates />} />
          <Route path="/admin-print" element={<AdminPrintNetwork />} />
          <Route path="/admin-payments" element={<AdminPayments />} />
          <Route path="/admin-team" element={<AdminTeam />} />
          <Route path="/admin-bills" element={<BizBills />} />
          <Route path="/admin-bills/new" element={<BizBillNew />} />
          <Route path="/admin-bills/:id" element={<BizBillView />} />
          <Route path="/admin-bills/:id/edit" element={<BizBillNew />} />
          <Route path="/admin-deliveries" element={<BizDeliveryRegister />} />
          <Route path="/admin-scan" element={<BizScan />} />
          <Route path="/admin-print-templates" element={<BizPrintTemplates />} />
          <Route path="/admin-deliveries/:id" element={<BizDeliveryRegisterView />} />
          <Route path="/admin-customers" element={<BizCustomers />} />
          <Route path="/admin-counter-services" element={<BizServices />} />
          <Route path="/admin-expenses" element={<BizExpenses />} />
          <Route path="/admin-profit" element={<BizProfit />} />
          <Route path="/admin-reports" element={<BizReports />} />
          <Route path="/admin-counter" element={<BizCounterDashboard />} />
          <Route path="/admin-parcels" element={<BizParcels />} />
          <Route path="/admin-appointments" element={<AdminAppointments />} />
          <Route path="/admin-orders" element={<AdminOrders />} />
          <Route path="/admin-orders/:id" element={<AdminOrderDetail />} />
          <Route path="/admin-shipments" element={<AdminShipments />} />
          <Route path="/admin-whatsapp" element={<AdminWhatsAppOrders />} />
          <Route path="/admin-whatsapp-chats" element={<AdminWhatsAppChats />} />
          <Route path="/admin-whatsapp-prints" element={<Navigate to="/admin-whatsapp" replace />} />
          <Route path="/admin-shipments/:id" element={<AdminShipmentDetail />} />
          <Route path="/admin-banners" element={<AdminBanners />} />
          <Route path="/admin-home-looks" element={<AdminHomeLooks />} />
        </Route>
      </Route>

      {LoadingKit && <Route path="/dev/loading-kit" element={<Suspense fallback={null}><LoadingKit /></Suspense>} />}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <NativeBack />
          <HostGate>
            <AuthenticatedApp />
            <AdminViewBar />
          </HostGate>
        </Router>
        <Toaster />
        <OfflineBanner />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App