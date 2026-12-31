import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { useStaffAccess } from '@/lib/staffAccess';
import { NAV } from '@/components/AdminLayout';

// UI-level guard only. The real protection is Row Level Security in the database.
// Owners (admins) and staff with a role get in; each page is shown only if their role may see its section.
export default function AdminRoute() {
  const { user } = useAuth();
  const { loading, isStaff, can } = useStaffAccess();
  const { pathname } = useLocation();
  if (user?.role === 'admin') return <Outlet />;
  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Checking your access…</div>;
  if (!isStaff) return <Navigate to="/home" replace />;
  const page = NAV.flatMap((g) => g.items).find((m) => m.to && (pathname === m.to || pathname.startsWith(m.to + '/')));
  if (page && !can(page.section || 'today', 'see')) return <Navigate to="/admin-dashboard" replace />;
  return <Outlet />;
}
