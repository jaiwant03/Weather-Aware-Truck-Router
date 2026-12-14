import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  fetchCurrentUser,
  getStoredToken,
  loginUser,
  logoutUser,
  setStoredToken,
  signupUser,
  updateUserProfile,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setInitializing(false));
  }, []);

  const login = async ({ email, password, rememberMe = true }) => {
    const res = await loginUser({ email, password, remember_me: rememberMe });
    setStoredToken(res.token, rememberMe);
    setUser(res.user);
    return res.user;
  };

  const signup = async (payload) => {
    const res = await signupUser(payload);
    setStoredToken(res.token, true);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await logoutUser();
      }
    } finally {
      setStoredToken(null);
      setUser(null);
    }
  };

  const updateProfile = async (payload) => {
    const updated = await updateUserProfile(payload);
    setUser(updated);
    return updated;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: Boolean(user),
        login,
        signup,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
