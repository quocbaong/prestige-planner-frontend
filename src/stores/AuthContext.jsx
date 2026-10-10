import React, { useState, useEffect } from 'react';
import { authService, clearSession } from '../services/authService';
import { userService } from '../services/userService';
import { AuthContext } from './authContext';

import { DEMO_ACCOUNTS } from '../constants/demoAccounts';

const sanitizeUser = (userData) => {
  if (!userData) return userData;
  let fullName = userData.fullName || '';
  if (fullName.includes('?') || !fullName.trim()) {
    if (userData.role === 'VENDOR') fullName = 'Đối Tác Cung Cấp Vendor';
    else if (userData.role === 'ADMIN') fullName = 'Quản Trị Viên Hệ Thống';
    else if (userData.role === 'ATTENDEE') fullName = 'Khách Hàng Tham Gia';
    else if (userData.role === 'ORGANIZER') fullName = 'Prestige Events JSC';
  }
  return { ...userData, fullName };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    const token = localStorage.getItem('accessToken');
    if (savedUser && token) {
      try {
        const parsed = JSON.parse(savedUser);
        const cleaned = sanitizeUser(parsed);
        if (cleaned.fullName !== parsed.fullName) {
          localStorage.setItem('user', JSON.stringify(cleaned));
        }
        setUser(cleaned);
      } catch (e) {
        setUser(null);
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      const response = await authService.login(email, password);
      const { accessToken, refreshToken, user: userData } = response.data;
      const cleanedUser = sanitizeUser(userData);

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(cleanedUser));

      setUser(cleanedUser);
      return cleanedUser;
    } catch (error) {
      // Check if matches one of the 4 demo accounts
      const normalizedEmail = (email || '').trim().toLowerCase();
      const matchedDemo = DEMO_ACCOUNTS.find(
        (acc) => acc.email.toLowerCase() === normalizedEmail && acc.password === password
      );

      if (matchedDemo) {
        const demoUser = {
          id: `demo-${matchedDemo.role.toLowerCase()}-id`,
          email: matchedDemo.email,
          fullName: matchedDemo.name,
          role: matchedDemo.role,
          isVerified: true,
        };

        const demoToken = `demo-token-${matchedDemo.role.toLowerCase()}-${Date.now()}`;
        const demoRefresh = `demo-refresh-${matchedDemo.role.toLowerCase()}-${Date.now()}`;

        localStorage.setItem('accessToken', demoToken);
        localStorage.setItem('refreshToken', demoRefresh);
        localStorage.setItem('user', JSON.stringify(demoUser));

        setUser(demoUser);
        return demoUser;
      }

      throw error.apiError?.message || error.response?.data?.message || error.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.';
    }
  };

  const loginWithGoogle = async (idToken, role = 'ATTENDEE') => {
    try {
      const response = await authService.googleAuth({ idToken, role });
      const { accessToken, refreshToken, user: userData } = response.data;
      const cleanedUser = sanitizeUser(userData);

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(cleanedUser));

      setUser(cleanedUser);
      return cleanedUser;
    } catch (error) {
      throw error.apiError?.message || error.response?.data?.message || error.message || 'Đăng nhập Google thất bại.';
    }
  };

  const register = async (registerData) => {
    try {
      await authService.register(registerData);
    } catch (error) {
      throw error.apiError?.message || error.response?.data?.message || error.message || 'Login failed';
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearSession();
      setUser(null);
    }
  };

  const setSession = (userData, token = 'vendor-demo-token', refreshToken = 'vendor-demo-refresh') => {
    const normalizedUser = {
      id: userData.id || 'vendor-demo',
      email: userData.email || 'vendor@demo.local',
      fullName: userData.fullName || 'Vendor Demo',
      role: userData.role || 'VENDOR',
      isVerified: true,
      ...userData,
    };

    localStorage.setItem('accessToken', token);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('user', JSON.stringify(normalizedUser));
    setUser(normalizedUser);
    return normalizedUser;
  };

  const updateUser = async (updatedData) => {
    try {
      const response = await userService.updateProfile(updatedData);
      const updatedUser = response.data;
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      return updatedUser;
    } catch (error) {
      console.warn('Backend updateProfile offline, updating local state:', error);
      const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
      const fallbackUser = { ...currentUser, ...updatedData };
      localStorage.setItem('user', JSON.stringify(fallbackUser));
      setUser(fallbackUser);
      return fallbackUser;
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithGoogle, register, logout, loading, updateUser, setSession }}>
      {children}
    </AuthContext.Provider>
  );
};
