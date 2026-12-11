"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  apiRequest,
  getAccessToken,
  refreshSession,
  setAccessToken,
} from "@/lib/api";
import type { LoginResponse, User } from "@/types/api";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    try {
      const current = getAccessToken();
      if (current) {
        const me = await apiRequest<User>("/api/auth/me", {
          skipAuthRedirect: true,
        });
        setToken(getAccessToken());
        setUser(me);
        return;
      }

      const refreshed = await refreshSession();
      if (refreshed) {
        setToken(refreshed.accessToken);
        setUser(refreshed.user);
      } else {
        setToken(null);
        setUser(null);
      }
    } catch {
      setAccessToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const hydrate = async () => {
      try {
        const refreshed = await refreshSession();
        if (!active) return;
        if (refreshed) {
          setToken(refreshed.accessToken);
          setUser(refreshed.user);
        } else {
          setToken(null);
          setUser(null);
        }
      } catch {
        if (active) {
          setAccessToken(null);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const response = await apiRequest<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { email, password },
        token: null,
        skipAuthRedirect: true,
        skipRefreshRetry: true,
      });

      setAccessToken(response.accessToken);
      setToken(response.accessToken);
      setUser(response.user);
      queryClient.clear();
      return response.user;
    },
    [queryClient]
  );

  const logout = useCallback(() => {
    void apiRequest("/api/auth/logout", {
      method: "POST",
      token: null,
      skipAuthRedirect: true,
      skipRefreshRetry: true,
    }).catch(() => undefined);

    setAccessToken(null);
    setToken(null);
    setUser(null);
    queryClient.clear();
    router.replace("/login");
  }, [queryClient, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      login,
      logout,
      refreshUser,
    }),
    [user, token, isLoading, login, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
