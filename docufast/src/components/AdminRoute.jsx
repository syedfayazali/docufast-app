import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';

// UI-level guard only. The real protection is Row Level Security in the database.
export default function AdminRoute() {
  const { user } = useAuth();
  if (user?.role !== 'admin') return <Navigate to="/home" replace />;
  return <Outlet />;
}
