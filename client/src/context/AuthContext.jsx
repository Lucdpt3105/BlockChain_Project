"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { exchangeFirebase, loginLegacyEmail, logoutAccount, refreshWalletSession } from "../../app/actions/auth";
import { signOutFirebase } from "../utils/firebaseAuth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const access = useRef(null);
  const pendingRefresh = useRef(null);
  const version = useRef(0);

  const acceptSession = useCallback((result) => {
    version.current += 1;
    access.current = { token: result.token, expiresAt: Date.now() + 14 * 60_000 };
    setUser(result.user);
    setStatus("authenticated");
  }, []);

  const refresh = useCallback(async () => {
    const previousVersion = version.current;
    if (!pendingRefresh.current) {
      pendingRefresh.current = refreshWalletSession().finally(() => { pendingRefresh.current = null; });
    }
    const result = await pendingRefresh.current;
    if (version.current === previousVersion) {
      if (result.success) acceptSession(result);
      else { access.current = null; setUser(null); setStatus("guest"); }
    }
    return result;
  }, [acceptSession]);

  useEffect(() => { refresh(); }, [refresh]);

  const getAccessToken = useCallback(async () => {
    if (access.current?.expiresAt > Date.now()) return access.current.token;
    const result = await refresh();
    if (!result.success) throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
    return result.token;
  }, [refresh]);

  const signInFirebase = useCallback(async (user, intent, username, remember) => {
    const result = await exchangeFirebase({ idToken: await user.getIdToken(true), intent, username, remember });
    if (!result.success) {
      const error = new Error(result.error || "Không thể đăng nhập.");
      error.requiresRegistration = result.requiresRegistration;
      error.code = result.code;
      error.requiresEmailVerification = result.requiresEmailVerification;
      error.email = result.email;
      error.ticket = result.ticket;
      throw error;
    }
    acceptSession(result);
    return result.user;
  }, [acceptSession]);

  const signInLegacy = useCallback(async (input) => {
    const result = await loginLegacyEmail(input);
    if (!result.success) throw new Error(result.error || "Không thể đăng nhập.");
    acceptSession(result);
    return result.user;
  }, [acceptSession]);

  const signOut = useCallback(async () => {
    version.current += 1;
    await logoutAccount();
    try { await signOutFirebase(); } catch { /* Firebase may not be configured for wallet-only sessions. */ }
    access.current = null;
    setUser(null);
    setStatus("guest");
  }, []);

  const value = useMemo(() => ({ user, status, acceptSession, setUser, getAccessToken, signInFirebase, signInLegacy, signOut, refresh }),
    [user, status, acceptSession, getAccessToken, signInFirebase, signInLegacy, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth cần AuthProvider.");
  return context;
}
