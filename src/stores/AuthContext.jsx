import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService, clearSession } from '@/services/core/authService';
import { userService } from '@/services/core/userService';
import { refreshAccessToken, setAccessToken } from '@/lib/axios';

export const AuthContext = createContext(null);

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

// What the shell needs to render and to route by role -- id, email, role, fullName -- is already in
// the access token the refresh returns, because those are the same fields the login response puts in
// `user`. Read only when the cached profile is gone, so a browser that drops site data when it closes
// (or a user who clears it) is not locked out of a session whose refresh cookie is still in the jar.
const profileFromAccessToken = (token) => {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    if (!claims?.userId) return null;
    return { id: claims.userId, email: claims.sub, role: claims.role, fullName: claims.fullName };
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      // The refresh cookie -- not this cache -- is what decides whether a session survives. The cached
      // profile is only what the shell renders from, and a browser that drops site data when it closes
      // takes it away along with every other key. Treating its absence as "signed out" meant never
      // asking the server, so a valid seven-day cookie went unused and the app showed the login form
      // anyway: with "Ghi nhớ" ticked, that is a forced login the server had already prevented.
      let cached = null;
      try {
        cached = JSON.parse(localStorage.getItem('user'));
      } catch {
        // Corrupt cache. Worth removing, but not worth signing anyone out over: the refresh below is
        // the only thing that knows whether the session is real.
        localStorage.removeItem('user');
      }

      // The access token only ever lives in memory now, so a reload has to mint a fresh one from the
      // HttpOnly refresh cookie the server set. The refresh deliberately returns no profile -- that is
      // what keeps it off user-service -- so the cached user supplies the display fields, and the
      // token's own claims stand in when the cache is gone.
      try {
        // Through the shared single-flight helper, never a second request of our own: this call and
        // any 401 the interceptor is retrying right now are then one and the same. As two, the loser
        // presented a token the winner had just rotated away, and its 401 was read below as a dead
        // cookie -- which is how a reload logged out a session that was perfectly good.
        const response = await refreshAccessToken();
        if (cancelled) return;

        const profile = sanitizeUser(cached || profileFromAccessToken(response.data.accessToken));
        if (!profile) {
          setUser(null);
          return;
        }
        // Written on every boot rather than only when sanitizing changed something: this is also what
        // puts the cache back after a browser, a cleaner or a person removed it.
        localStorage.setItem('user', JSON.stringify(profile));
        setUser(profile);
      } catch (e) {
        // Only a definitive 401 says the cookie is unusable, and then the cached profile goes with it:
        // keeping it would render a signed-in shell that every single request 401s out of. A request
        // that never reached Auth -- a gateway still starting, a timeout -- says nothing about the
        // cookie, and dropping the profile on one of those turns a healthy session into a forced
        // login. The state still ends signed out either way; only what survives on disk differs.
        if (e.apiError?.status === 401) clearSession();
        if (!cancelled) setUser(null);
      }
    };

    restore().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, []);

  const login = async (email, password, rememberMe = false) => {
    try {
      const response = await authService.login(email, password, rememberMe);
      const { accessToken, user: userData } = response.data;
      const cleanedUser = sanitizeUser(userData);

      // Only display fields are persisted. The refresh token is an HttpOnly cookie the server just
      // set and the access token stays in memory -- that pairing is the whole of the change.
      setAccessToken(accessToken);
      localStorage.setItem('user', JSON.stringify(cleanedUser));

      setUser(cleanedUser);
      return cleanedUser;
    } catch (error) {
      throw error.apiError?.message || error.response?.data?.message || error.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.';
    }
  };

  // `rememberMe` means what it does on password login: the server sets the refresh cookie either way
  // (that cookie is what survives a reload), and only keeps it past the browser session when asked.
  const loginWithGoogle = async (idToken, role = 'ATTENDEE', rememberMe = false) => {
    try {
      const response = await authService.googleAuth({ idToken, role, rememberMe });
      const { accessToken, user: userData } = response.data;
      const cleanedUser = sanitizeUser(userData);

      // Same pairing as `login` just above: the access token goes into the axios module and dies with
      // the tab, the refresh token is whatever HttpOnly cookie the server chose to set, and only
      // display fields reach localStorage. Writing the tokens to storage here would leave a
      // seven-day credential readable to any script -- and lib/axios.js deletes both keys the moment
      // it is imported, so the very token this function needs in memory would be gone.
      setAccessToken(accessToken);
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

  // A failed save must reach the caller: each form shows its own error toast, and
  // keeping the edit only in this browser would read as saved until the next reload.
  const updateUser = async (updatedData) => {
    const response = await userService.updateProfile(updatedData);
    const updatedUser = response.data;
    localStorage.setItem('user', JSON.stringify(updatedUser));
    setUser(updatedUser);
    return updatedUser;
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithGoogle, register, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  return context;
};
