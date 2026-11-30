// src/app/(dashboard)/layout.tsx
import DashboardShell from '@/components/layout/dashboard-shell';
import ProtectedRoute from '@/components/layout/protected-route';
import MenuAccessGuard from '@/components/layout/menu-access-guard';
import SessionWatcher from '@/components/layout/session-watcher';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <SessionWatcher /> 
      <DashboardShell>
        <MenuAccessGuard>{children}</MenuAccessGuard>
      </DashboardShell>
    </ProtectedRoute>
  );
}