import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import UserDashboard from './pages/user/UserDashboard';
import Withdraw from './pages/user/Withdraw';
import Affiliate from './pages/user/Affiliate';
import TapGame from './pages/user/TapGame';
import Notifications from './pages/user/Notifications';
import HelpSupport from './pages/user/HelpSupport';
import AdminDashboard from './pages/admin/AdminDashboard';
import UserManagement from './pages/admin/UserManagement';
import WithdrawalManagement from './pages/admin/WithdrawalManagement';
import AdminNotifications from './pages/admin/AdminNotifications';
import AdminSupportChat from './pages/admin/SupportChat';
import AdminSettings from './pages/admin/AdminSettings';
import Settings from './pages/Settings';
import { UserRole } from './types';

// Protected Route Component
const ProtectedRoute = ({ children, allowedRoles }: { children?: React.ReactNode, allowedRoles?: UserRole[] }) => {
  const { user, loading } = useAuth();

  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === UserRole.ADMIN ? '/admin/dashboard' : '/dashboard'} />;
  }

  return <Layout>{children}</Layout>;
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      
      {/* User Routes */}
      <Route path="/dashboard" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><UserDashboard /></ProtectedRoute>} />
      <Route path="/game" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><TapGame /></ProtectedRoute>} />
      <Route path="/withdraw" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><Withdraw /></ProtectedRoute>} />
      <Route path="/affiliate" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><Affiliate /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><Notifications /></ProtectedRoute>} />
      <Route path="/support" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><HelpSupport /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><UserManagement /></ProtectedRoute>} />
      <Route path="/admin/withdrawals" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><WithdrawalManagement /></ProtectedRoute>} />
      <Route path="/admin/notifications" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><AdminNotifications /></ProtectedRoute>} />
      <Route path="/admin/chat" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><AdminSupportChat /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><AdminSettings /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/login" />} />
    </Routes>
  );
};

const App = () => {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  );
};

export default App;