"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { loginEmail, logoutAccount, refreshWalletSession } from "../../app/actions/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const access = useRef(null);
  const pendingRefresh = useRef(null);

  const acceptSession = useCallback((result) => {
    access.current = { token: result.token, expiresAt: Date.now() + 14 * 60_000 };
    setUser(result.user);
    setStatus("authenticated");
  }, []);

  const refresh = useCallback(async () => {
    if (!pendingRefresh.current) {
      pendingRefresh.current = refreshWalletSession().finally(() => { pendingRefresh.current = null; });
    }
    const result = await pendingRefresh.current;
    if (result.success) acceptSession(result);
    else { access.current = null; setUser(null); setStatus("guest"); }
    return result;
  }, [acceptSession]);

  useEffect(() => { refresh(); }, [refresh]);

  const getAccessToken = useCallback(async () => {
    if (access.current?.expiresAt > Date.now()) return access.current.token;
    const result = await refresh();
    if (!result.success) throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
    return result.token;
  }, [refresh]);

  const signInEmail = useCallback(async (input) => {
    const result = await loginEmail(input);
    if (!result.success) throw new Error(result.error || "Không thể đăng nhập.");
    acceptSession(result);
    return result.user;
  }, [acceptSession]);

  const signOut = useCallback(async () => {
    await logoutAccount();
    access.current = null;
    setUser(null);
    setStatus("guest");
  }, []);

  const value = useMemo(() => ({ user, status, acceptSession, setUser, getAccessToken, signInEmail, signOut, refresh }),
    [user, status, acceptSession, getAccessToken, signInEmail, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth cần AuthProvider.");
  return context;
}
