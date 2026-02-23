import React, { useState, useEffect, useCallback } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import SignIn from "./pages/auth/SignIn";
import KananLanding from "./components/KananLanding";
import AdminDashboard from "./components/AdminDashboard";
import ManagerDashboard from "./components/ManagerDashboard";
import EmployeeDashboard from "./components/EmployeeDashboard";
import TaskManager from "./components/TaskManager"; // Add this import
import { setAuthToken, clearAuthData } from "./services/api";

const TOKEN_STORAGE_KEYS = ["pms_token", "token"];
const USER_STORAGE_KEYS = ["pms_user", "user"];

const readStoredValue = (keys) => {
  for (const key of keys) {
    const value = localStorage.getItem(key);
    if (value) {
      return { key, value };
    }
  }
  return { key: null, value: null };
};

const persistAuthSession = (token, userData) => {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEYS[0], token);
  }
  if (userData) {
    localStorage.setItem(USER_STORAGE_KEYS[0], JSON.stringify(userData));
  }
};

function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const bootstrapAuth = () => {
      const { value: storedToken } = readStoredValue(TOKEN_STORAGE_KEYS);
      const { value: storedUserRaw } = readStoredValue(USER_STORAGE_KEYS);

      if (storedToken && storedUserRaw) {
        try {
          const storedUser = JSON.parse(storedUserRaw);
          setAuthToken(storedToken);
          setUser(storedUser);
        } catch (error) {
          console.warn("Failed to parse stored user, clearing auth data", error);
          clearAuthData();
        }
      } else if (storedToken || storedUserRaw) {
        // Partial session data should be cleared to avoid inconsistent state
        clearAuthData();
      }
      setAuthReady(true);
    };

    bootstrapAuth();
  }, []);

  const handleSignInSuccess = useCallback((userData, token) => {
    if (token) {
      setAuthToken(token);
    }
    if (userData) {
      setUser(userData);
    }
    persistAuthSession(token, userData);
  }, []);

  const handleLogout = useCallback(() => {
    clearAuthData();
    setUser(null);
  }, []);

  useEffect(() => {
    if (!user) return;

    const IDLE_TIMEOUT = 5 * 60 * 1000; // 5 minutes
    let timerId;

    const resetTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        handleLogout();
        window.location.replace('/signin');
      }, IDLE_TIMEOUT);
    };

    const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, resetTimer));
    resetTimer();

    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [user, handleLogout]);

  const ProtectedRoute = ({ children }) => {
    if (!authReady) {
      return null;
    }
    if (!user) {
      return <Navigate to="/signin" replace />;
    }
    return children;
  };

  const DashboardRouter = () => {
    if (!user) return <Navigate to="/signin" replace />;
    const roleName = user.role || user?.roleId?.name || user?.roleId;

    switch (roleName) {
      case "Admin":
      case "HR":
      case "Human Resources":
      case "Vigilance":
        return <AdminDashboard user={user} onLogout={handleLogout} />;
      case "HOD":
      case "Manager":
        return <ManagerDashboard user={user} onLogout={handleLogout} />;
      case "Employee":
      default:
        return <EmployeeDashboard user={user} onLogout={handleLogout} />;
    }
  };

  if (!authReady) {
    return null;
  }

  return (
    <Router>
      <Routes>
        {/* Landing Page */}
        <Route
          path="/"
          element={
            user ? <Navigate to="/dashboard" replace /> : <KananLanding />
          }
        />

        {/* Sign In */}
        <Route
          path="/signin"
          element={<SignIn onSignInSuccess={handleSignInSuccess} />}
        />

        {/* Dashboard */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardRouter />
            </ProtectedRoute>
          }
        />

        {/* Task Management Route */}
        <Route
          path="/tasks"
          element={
            <ProtectedRoute>
              <TaskManager user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        {/* Redirect everything else */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
