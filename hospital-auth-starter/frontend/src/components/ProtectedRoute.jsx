import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedUserTypes = [] }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  console.log('ProtectedRoute - Auth state:', { isAuthenticated, user, loading }); // Debug

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  if (!isAuthenticated) {
    console.log('Not authenticated, redirecting to login');
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedUserTypes.length && !allowedUserTypes.includes(user?.userType)) {
    console.log('User type not allowed:', user?.userType, 'Required:', allowedUserTypes);
    return <Navigate to="/unauthorized" replace />;
  }

  console.log('Access granted, rendering children');
  return children;
}
