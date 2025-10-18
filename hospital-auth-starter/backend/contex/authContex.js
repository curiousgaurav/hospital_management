// frontend/src/context/AuthContext.jsx
import React, { createContext, useContext, useReducer, useEffect } from 'react';

const AuthContext = createContext();

const initialState = {
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: !!localStorage.getItem('token'),
  loading: false
};

function authReducer(state, action) {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      localStorage.setItem('token', action.payload.token);
      return { 
        ...state, 
        token: action.payload.token, 
        user: action.payload.user, 
        isAuthenticated: true,
        loading: false 
      };
    case 'LOGOUT':
      localStorage.removeItem('token');
      return { 
        ...state, 
        token: null, 
        user: null, 
        isAuthenticated: false 
      };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    default:
      return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);
  
  const login = (token, user) => {
    console.log('AuthContext: Logging in with user:', user); // Debug log
    dispatch({ type: 'LOGIN_SUCCESS', payload: { token, user } });
  };
  
  const logout = () => {
    dispatch({ type: 'LOGOUT' });
  };

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
