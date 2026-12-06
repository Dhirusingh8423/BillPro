import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { BillProLogo, Skeleton } from '@/components/ui';

function AuthBootLoader() {
  return (
    <div className="min-h-screen bg-bp-bg flex flex-col items-center justify-center gap-4 p-6">
      <BillProLogo />
      <div className="w-48 space-y-2">
        <Skeleton className="h-2.5 w-full" />
        <Skeleton className="h-2.5 w-3/4 mx-auto" />
      </div>
    </div>
  );
}

export function ProtectedRoute({
  children,
  requireBusiness = true,
}: {
  children: ReactNode;
  requireBusiness?: boolean;
}) {
  const { isBootstrapping, isAuthenticated, activeBusinessId } = useAuthStore();
  const location = useLocation();

  if (isBootstrapping) return <AuthBootLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireBusiness && !activeBusinessId) {
    return <Navigate to="/select-business" replace />;
  }

  return <>{children}</>;
}

export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { isBootstrapping, isAuthenticated, activeBusinessId } = useAuthStore();

  if (isBootstrapping) return <AuthBootLoader />;

  if (isAuthenticated) {
    return <Navigate to={activeBusinessId ? '/' : '/select-business'} replace />;
  }

  return <>{children}</>;
}
