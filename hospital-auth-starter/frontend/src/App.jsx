import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import DoctorDashboard from './pages/DoctorDashboard';
import PatientDashboard from './pages/PatientDashboard';
import ManagementDashboard from './pages/ManagementDashboard';
import Unauthorized from './pages/Unauthorized';
import OauthCallback from './pages/OauthCallback';
import './app.css';

export default function App() {
  return (
    <AuthProvider>
      <Router 
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true
        }}
      >
        <Routes>
          <Route path="/login" element={<Login/>}/>
          <Route path="/signup" element={<Signup/>}/>
          <Route path="/oauth-callback" element={<OauthCallback/>}/>
          <Route path="/doctor-dashboard" element={
            <ProtectedRoute allowedUserTypes={['doctor']}>
              <DoctorDashboard/>
            </ProtectedRoute>
          } />
          <Route path="/patient-dashboard" element={
            <ProtectedRoute allowedUserTypes={['patient']}>
              <PatientDashboard/>
            </ProtectedRoute>
          } />
          <Route path="/management-dashboard" element={
            <ProtectedRoute allowedUserTypes={['management']}>
              <ManagementDashboard/>
            </ProtectedRoute>
          } />
          <Route path="/unauthorized" element={<Unauthorized/>}/>
          <Route path="/" element={<Navigate to="/login" replace/>}/>
        </Routes>
      </Router>
    </AuthProvider>
  );
}
