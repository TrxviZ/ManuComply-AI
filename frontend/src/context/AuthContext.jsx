import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('manucomply_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('manucomply_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        localStorage.setItem('manucomply_user', JSON.stringify(u));
      })
      .catch(() => {
        localStorage.removeItem('manucomply_token');
        localStorage.removeItem('manucomply_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const data = await api.login(email, password);
    localStorage.setItem('manucomply_token', data.access_token);
    localStorage.setItem('manucomply_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('manucomply_token');
    localStorage.removeItem('manucomply_user');
    setUser(null);
  };

  const canApprove = user && (user.role === 'Quality Manager' || user.role === 'Administrator');
  const isAdmin = user && user.role === 'Administrator';

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, canApprove, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
