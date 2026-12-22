import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import BottomNav from './components/BottomNav.jsx';
import { LoadingState } from './components/StateBanner.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';
import GuidePage from './pages/GuidePage.jsx';
import AdminCommissionPage from './pages/admin/AdminCommissionPage.jsx';
import AdminOrdersPage from './pages/admin/AdminOrdersPage.jsx';
import AdminShopsPage from './pages/admin/AdminShopsPage.jsx';
import AdminUsersPage from './pages/admin/AdminUsersPage.jsx';
import BagDetailsPage from './pages/customer/BagDetailsPage.jsx';
import HomePage from './pages/customer/HomePage.jsx';
import MyOrdersPage from './pages/customer/MyOrdersPage.jsx';
import ProfilePage from './pages/customer/ProfilePage.jsx';
import AddBagPage from './pages/vendor/AddBagPage.jsx';
import EarningsPage from './pages/vendor/EarningsPage.jsx';
import VendorTodayPage from './pages/vendor/VendorTodayPage.jsx';
import VerifyCodePage from './pages/vendor/VerifyCodePage.jsx';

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
      <main className="flex flex-1 flex-col">
        <Routes>
          {/* Public + Customer */}
          <Route path="/" element={<HomePage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/bags/:id" element={<BagDetailsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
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
