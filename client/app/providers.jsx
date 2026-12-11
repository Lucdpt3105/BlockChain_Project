"use client";

import { TransactionsProvider } from "../src/context/TransactionContext";
import { AuthProvider } from "../src/context/AuthContext";

export default function Providers({ children }) {
  return <AuthProvider><TransactionsProvider>{children}</TransactionsProvider></AuthProvider>;
}
