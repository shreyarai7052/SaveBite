import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import BottomNav from './components/BottomNav.jsx';
import { LoadingState } from './components/StateBanner.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';

// Route-level code splitting for faster initial load on mobile networks
const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx'));
const AdminRegisterPage = lazy(() => import('./pages/auth/AdminRegisterPage.jsx'));
const GuidePage = lazy(() => import('./pages/GuidePage.jsx'));
const HomePage = lazy(() => import('./pages/customer/HomePage.jsx'));
const BagDetailsPage = lazy(() => import('./pages/customer/BagDetailsPage.jsx'));
const MyOrdersPage = lazy(() => import('./pages/customer/MyOrdersPage.jsx'));
const ProfilePage = lazy(() => import('./pages/customer/ProfilePage.jsx'));
const VendorTodayPage = lazy(() => import('./pages/vendor/VendorTodayPage.jsx'));
const AddBagPage = lazy(() => import('./pages/vendor/AddBagPage.jsx'));
const VerifyCodePage = lazy(() => import('./pages/vendor/VerifyCodePage.jsx'));
const EarningsPage = lazy(() => import('./pages/vendor/EarningsPage.jsx'));
const AdminShopsPage = lazy(() => import('./pages/admin/AdminShopsPage.jsx'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage.jsx'));
const AdminCommissionPage = lazy(() => import('./pages/admin/AdminCommissionPage.jsx'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage.jsx'));

function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState message="Checking session…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    const fallback =
      user.role === 'vendor'
        ? '/vendor'
        : user.role === 'admin'
        ? '/admin/shops'
        : '/';
    return <Navigate to={fallback} replace />;
  }
  return children;
}

function AppShell() {
  const { user, loading } = useAuth();
  const activeRole = user?.role || 'customer';

  if (loading) {
    return (
      <div className="app-shell">
        <LoadingState message="Opening SaveBite…" />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="flex flex-1 flex-col pb-20">
        <Suspense fallback={<LoadingState message="Loading…" />}>
          <Routes>
            {/* Public + Customer */}
            <Route path="/" element={<HomePage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/bags/:id" element={<BagDetailsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/admin-signup" element={<AdminRegisterPage />} />
            <Route
              path="/orders"
              element={
                <RequireAuth roles={['customer']}>
                  <MyOrdersPage />
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <ProfilePage />
                </RequireAuth>
              }
            />

            {/* Vendor */}
            <Route
              path="/vendor"
              element={
                <RequireAuth roles={['vendor']}>
                  <VendorTodayPage />
                </RequireAuth>
              }
            />
            <Route
              path="/vendor/add"
              element={
                <RequireAuth roles={['vendor']}>
                  <AddBagPage />
                </RequireAuth>
              }
            />
            <Route
              path="/vendor/verify"
              element={
                <RequireAuth roles={['vendor']}>
                  <VerifyCodePage />
                </RequireAuth>
              }
            />
            <Route
              path="/vendor/earnings"
              element={
                <RequireAuth roles={['vendor']}>
                  <EarningsPage />
                </RequireAuth>
              }
            />

            {/* Admin */}
            <Route
              path="/admin/shops"
              element={
                <RequireAuth roles={['admin']}>
                  <AdminShopsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin/orders"
              element={
                <RequireAuth roles={['admin']}>
                  <AdminOrdersPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin/commission"
              element={
                <RequireAuth roles={['admin']}>
                  <AdminCommissionPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin/users"
              element={
                <RequireAuth roles={['admin']}>
                  <AdminUsersPage />
                </RequireAuth>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <BottomNav role={activeRole} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
