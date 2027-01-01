"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { authenticateOperator } from "./api";
import type { TokenAuthResponse } from "./schemas";

interface AuthContextValue {
  token: string | null;
  user: TokenAuthResponse["user"] | null;
  isAuthenticated: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * In-memory DRF token context. Tokens are intentionally never persisted to localStorage
 * or sessionStorage to minimize XSS token-exfiltration exposure.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<TokenAuthResponse["user"] | null>(null);

  const signIn = useCallback(async (username: string, password: string) => {
    const result = await authenticateOperator(username, password);
    setToken(result.token);
    setUser(result.user);
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
