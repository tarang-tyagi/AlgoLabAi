import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/** Client-side gate only. The backend must reject unauthenticated API calls itself. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return <div role="status" className="flex min-h-screen items-center justify-center text-sm text-ink-2"><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />Checking session</div>;
  }
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}
