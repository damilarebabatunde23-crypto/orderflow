import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = async () => {
    const token = localStorage.getItem("orderflow_access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/auth/me/");
      setUser(data);
      if (data.businesses?.length && !localStorage.getItem("orderflow_business_id")) {
        localStorage.setItem("orderflow_business_id", data.businesses[0].id);
      }
    } catch {
      localStorage.removeItem("orderflow_access_token");
      localStorage.removeItem("orderflow_refresh_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login/", { email, password });
    localStorage.setItem("orderflow_access_token", data.access);
    localStorage.setItem("orderflow_refresh_token", data.refresh);
    if (data.user?.businesses?.length) {
      localStorage.setItem("orderflow_business_id", data.user.businesses[0].id);
    }
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post("/auth/register/", payload);
    localStorage.setItem("orderflow_access_token", data.access);
    localStorage.setItem("orderflow_refresh_token", data.refresh);
    if (data.user?.businesses?.length) {
      localStorage.setItem("orderflow_business_id", data.user.businesses[0].id);
    }
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("orderflow_access_token");
    localStorage.removeItem("orderflow_refresh_token");
    localStorage.removeItem("orderflow_business_id");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
