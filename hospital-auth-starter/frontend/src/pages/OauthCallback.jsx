import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const OauthCallback = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    // Extract token from URL hash (Google OAuth callback)
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get('token');
    
    if (token) {
      // You might want to decode the JWT to get user info
      // For now, we'll make an API call to get user details
      fetchUserProfile(token);
    } else {
      navigate('/login', { replace: true });
    }
  }, []);

  const fetchUserProfile = async (token) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/profile`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const userData = await response.json();
        login(token, userData);
        
        // Navigate based on user type
        switch (userData.userType) {
          case 'doctor':
            navigate('/doctor-dashboard', { replace: true });
            break;
          case 'patient':
            navigate('/patient-dashboard', { replace: true });
            break;
          case 'management':
            navigate('/management-dashboard', { replace: true });
            break;
          default:
            navigate('/patient-dashboard', { replace: true });
        }
      } else {
        navigate('/login', { replace: true });
      }
    } catch (error) {
      console.error('Failed to fetch user profile:', error);
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500 mx-auto"></div>
        <p className="mt-4 text-gray-600">Completing sign-in...</p>
      </div>
    </div>
  );
};

export default OauthCallback;
