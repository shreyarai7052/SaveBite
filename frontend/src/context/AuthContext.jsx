import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { api, getToken, setToken, USE_FIREBASE } from '../api/client.js';
import { firebaseAuth } from '../config/firebase.js';
import { fbLogin, fbLogout, fbRegister, fbRegisterAdmin } from '../services/firebaseClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (USE_FIREBASE && firebaseAuth) {
      const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
        if (!fbUser) {
          setUser(null);
          setLoading(false);
          return;
        }
        try {
          const data = await api.get('/api/auth/me');
          setUser(data.user);
        } catch {
          setUser(null);
        } finally {
          setLoading(false);
        }
      });
      return unsubscribe;
    }

    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    if (USE_FIREBASE) {
      const data = await fbLogin(email, password);
      setUser(data.user);
      return data.user;
    }
    const data = await api.post('/api/auth/login', { email, password });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function register(payload) {
    if (USE_FIREBASE) {
      const data = await fbRegister(payload);
      setUser(data.user);
      return data.user;
    }
    const data = await api.post('/api/auth/register', payload);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function registerAdmin(payload) {
    const data = await fbRegisterAdmin(payload);
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    if (USE_FIREBASE) {
      await fbLogout();
      setUser(null);
      return;
    }
    setToken(null);
    setUser(null);
  }

  async function refreshUser() {
    const data = await api.get('/api/auth/me');
    setUser(data.user);
    return data.user;
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, registerAdmin, logout, refreshUser, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
